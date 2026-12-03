import {
  differenceInCalendarDays,
  differenceInHours,
  differenceInMinutes,
  format,
} from 'date-fns';
import { TZDate, tz } from '@date-fns/tz';
import {
  CRITICAL_COUNTDOWN_HOURS,
  DEFAULT_TIMEZONE,
  ENDING_SOON_HOURS,
  WARNING_COUNTDOWN_HOURS,
} from './constants';
import type {
  CountdownUrgency,
  DateRangeValidationResult,
  EventCountdownMetrics,
  EventDatePoint,
  GameEvent,
  GameEventInput,
  GameEventStatus,
  LocalizedDatePointDisplay,
  LocalizedDateRangeDisplay,
} from './types';

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_PATTERN = /^(\d{2}):(\d{2})$/;

/** 即將開始門檻：未來 7 天（168 小時） */
export const STARTING_SOON_HOURS = 24 * 7;

/**
 * 建立一個標準的「日期未知」時間節點（嚴禁填入假日期）
 */
export function createUnknownDatePoint(
  timezone: string = DEFAULT_TIMEZONE
): EventDatePoint {
  return {
    date: null,
    time: null,
    timezone: timezone || DEFAULT_TIMEZONE,
    precision: 'unknown',
  };
}

/**
 * 檢查是否為合法的 IANA 時區字串
 */
export function isValidTimeZone(timeZone: string): boolean {
  if (!timeZone || typeof timeZone !== 'string') return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone });
    return true;
  } catch {
    return false;
  }
}

/**
 * 取得安全的時區字串，不合法時退回預設時區
 */
export function normalizeTimeZone(timeZone?: string | null): string {
  if (timeZone && isValidTimeZone(timeZone)) {
    return timeZone;
  }
  return DEFAULT_TIMEZONE;
}

/**
 * 取得目前執行環境（瀏覽器／作業系統）的本地 IANA 時區
 */
export function getLocalTimeZone(): string {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return normalizeTimeZone(resolved);
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

/**
 * 取得玩家易讀的時區名稱（用於本地時間換算提示）
 */
export function getTimeZoneDisplayName(timeZone: string): string {
  const safeTz = normalizeTimeZone(timeZone);
  const map: Record<string, string> = {
    'Asia/Taipei': '台灣時間',
    'Asia/Hong_Kong': '香港時間',
    'Asia/Singapore': '新加坡時間',
    'Asia/Shanghai': '陸服時間',
    'Asia/Tokyo': '日本時間',
    'Asia/Seoul': '韓國時間',
    UTC: 'UTC 時間',
    'America/New_York': '美東時間',
    'America/Los_Angeles': '美西時間',
    'Europe/Berlin': '中歐時間',
  };
  return map[safeTz] ?? getShortTimezoneLabel(safeTz);
}

/**
 * 解析並驗證 YYYY-MM-DD 日期字串（會檢查平閏年與各月天數）
 */
export function parseDateString(
  dateStr: string | null | undefined
): { year: number; month: number; day: number } | null {
  if (!dateStr) return null;
  const match = DATE_PATTERN.exec(dateStr.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

/**
 * 解析並驗證 HH:mm 時間字串（00:00 ~ 23:59）
 */
export function parseTimeString(
  timeStr: string | null | undefined
): { hours: number; minutes: number } | null {
  if (!timeStr) return null;
  const match = TIME_PATTERN.exec(timeStr.trim());
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);

  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }

  return { hours, minutes };
}

/**
 * 正規化 EventDatePoint，確保不同精度下不會殘留多餘或假資料
 */
export function normalizeEventDatePoint(
  point: EventDatePoint,
  fallbackTimezone: string = DEFAULT_TIMEZONE
): EventDatePoint {
  const safeTz = normalizeTimeZone(point.timezone || fallbackTimezone);

  if (point.precision === 'unknown') {
    return {
      date: null,
      time: null,
      timezone: safeTz,
      precision: 'unknown',
    };
  }

  const trimmedDate = point.date ? point.date.trim() : null;

  if (point.precision === 'date') {
    return {
      date: trimmedDate || null,
      time: null,
      timezone: safeTz,
      precision: 'date',
    };
  }

  const trimmedTime = point.time ? point.time.trim() : null;
  return {
    date: trimmedDate || null,
    time: trimmedTime || null,
    timezone: safeTz,
    precision: 'datetime',
  };
}

/**
 * 檢查單一 EventDatePoint 是否完整有效（unknown 視為合法的未知狀態）
 */
export function validateDatePoint(
  point: EventDatePoint,
  fieldLabel: string
): DateRangeValidationResult {
  if (!isValidTimeZone(point.timezone)) {
    return { valid: false, error: `${fieldLabel}的時區設定無效` };
  }

  if (point.precision === 'unknown') {
    if (point.date !== null || point.time !== null) {
      return {
        valid: false,
        error: `${fieldLabel}為尚未公布狀態時，不可包含日期或時間`,
      };
    }
    return { valid: true, error: null };
  }

  const parsedDate = parseDateString(point.date);
  if (!parsedDate) {
    return { valid: false, error: `請填入正確的${fieldLabel}（YYYY-MM-DD）` };
  }

  if (point.precision === 'datetime') {
    const parsedTime = parseTimeString(point.time);
    if (!parsedTime) {
      return { valid: false, error: `請填入正確的${fieldLabel}時分（HH:mm）` };
    }
  }

  return { valid: true, error: null };
}

/**
 * 將 EventDatePoint 轉換為帶時區的 TZDate（無本機時區偏移）
 */
export function toTZDate(
  point: EventDatePoint,
  boundary: 'start' | 'end'
): TZDate | null {
  if (point.precision === 'unknown') {
    return null;
  }

  const parsedDate = parseDateString(point.date);
  if (!parsedDate) {
    return null;
  }

  const safeTz = normalizeTimeZone(point.timezone);

  if (point.precision === 'date') {
    if (boundary === 'start') {
      return new TZDate(
        parsedDate.year,
        parsedDate.month - 1,
        parsedDate.day,
        0,
        0,
        0,
        0,
        safeTz
      );
    }
    return new TZDate(
      parsedDate.year,
      parsedDate.month - 1,
      parsedDate.day,
      23,
      59,
      59,
      999,
      safeTz
    );
  }

  const parsedTime = parseTimeString(point.time);
  if (!parsedTime) {
    return null;
  }

  return new TZDate(
    parsedDate.year,
    parsedDate.month - 1,
    parsedDate.day,
    parsedTime.hours,
    parsedTime.minutes,
    0,
    0,
    safeTz
  );
}

/**
 * 將 EventDatePoint 轉換為 UTC Epoch 毫秒數，便於跨時區精確比較
 */
export function toEpochMs(
  point: EventDatePoint,
  boundary: 'start' | 'end'
): number | null {
  const zoned = toTZDate(point, boundary);
  if (!zoned) return null;
  const ms = zoned.getTime();
  return Number.isNaN(ms) ? null : ms;
}

/**
 * 比較兩個 EventDatePoint
 */
export function compareDatePoints(
  a: EventDatePoint,
  aBoundary: 'start' | 'end',
  b: EventDatePoint,
  bBoundary: 'start' | 'end'
): number | null {
  const aMs = toEpochMs(a, aBoundary);
  const bMs = toEpochMs(b, bBoundary);
  if (aMs === null || bMs === null) {
    return null;
  }
  return aMs - bMs;
}

/**
 * 驗證開始時間與結束時間是否合法，並檢查結束時間不可早於開始時間
 */
export function validateEventDateRange(
  startAt: EventDatePoint,
  endAt: EventDatePoint
): DateRangeValidationResult {
  const startCheck = validateDatePoint(startAt, '開始時間');
  if (!startCheck.valid) {
    return startCheck;
  }

  const endCheck = validateDatePoint(endAt, '結束時間');
  if (!endCheck.valid) {
    return endCheck;
  }

  const diff = compareDatePoints(startAt, 'start', endAt, 'end');
  if (diff !== null && diff > 0) {
    return {
      valid: false,
      error: '結束時間不可早於開始時間',
    };
  }

  return { valid: true, error: null };
}

/**
 * 依據時間與目前時間自動判定活動狀態
 */
export function computeEventStatus(
  startAt: EventDatePoint,
  endAt: EventDatePoint,
  storedStatus: GameEventStatus,
  now: Date = new Date()
): GameEventStatus {
  const nowMs = now.getTime();
  const startMs = toEpochMs(startAt, 'start');
  const endMs = toEpochMs(endAt, 'end');

  if (startMs !== null && endMs !== null) {
    if (nowMs < startMs) return 'upcoming';
    if (nowMs <= endMs) return 'ongoing';
    return 'ended';
  }

  if (startMs === null && endMs === null) {
    return storedStatus === 'unconfirmed' ? 'unconfirmed' : 'tba';
  }

  if (startMs === null && endMs !== null) {
    if (nowMs > endMs) return 'ended';
    if (storedStatus === 'unconfirmed' || storedStatus === 'confirmed') {
      return storedStatus;
    }
    return 'ongoing';
  }

  if (storedStatus === 'unconfirmed' || storedStatus === 'confirmed') {
    return storedStatus;
  }
  return nowMs < (startMs as number) ? 'upcoming' : 'ongoing';
}

/**
 * 判斷活動是否包含尚未公布的日期
 */
export function hasUnknownEventDate(
  startAt: EventDatePoint,
  endAt: EventDatePoint
): boolean {
  return startAt.precision === 'unknown' || endAt.precision === 'unknown';
}

/**
 * 判斷活動是否「即將結束」（進行中、結束日期已知，且剩餘時間小於等於指定小時數）
 */
export function isEventEndingSoon(
  startAt: EventDatePoint,
  endAt: EventDatePoint,
  storedStatus: GameEventStatus,
  now: Date = new Date(),
  thresholdHours: number = ENDING_SOON_HOURS
): boolean {
  const status = computeEventStatus(startAt, endAt, storedStatus, now);
  if (status !== 'ongoing') return false;

  const endMs = toEpochMs(endAt, 'end');
  if (endMs === null) return false;

  const remainingMs = endMs - now.getTime();
  return remainingMs >= 0 && remainingMs <= thresholdHours * 60 * 60 * 1000;
}

/**
 * 判斷活動是否「即將開始」（尚未開始、開始日期已知，且距離開始小於等於指定小時數）
 */
export function isEventStartingSoon(
  startAt: EventDatePoint,
  endAt: EventDatePoint,
  storedStatus: GameEventStatus,
  now: Date = new Date(),
  thresholdHours: number = STARTING_SOON_HOURS
): boolean {
  const status = computeEventStatus(startAt, endAt, storedStatus, now);
  if (status !== 'upcoming' && status !== 'confirmed') return false;

  const startMs = toEpochMs(startAt, 'start');
  if (startMs === null) return false;

  const remainingMs = startMs - now.getTime();
  return remainingMs > 0 && remainingMs <= thresholdHours * 60 * 60 * 1000;
}

/**
 * 計算倒數視覺緊急度：
 * - 進行中且剩餘 <= 24 小時 -> 'critical'（醒目紅 #E47B88）
 * - 進行中且剩餘 <= 7 天（一週）-> 'warning'（橘黃色 #E4B65F）
 * - 超過 7 天或即將開始 -> 'normal'（一般文字色）
 * - 日期未知 -> 'unknown'
 * - 已結束 -> 'ended'
 */
export function getCountdownUrgency(
  startAt: EventDatePoint,
  endAt: EventDatePoint,
  storedStatus: GameEventStatus,
  now: Date = new Date()
): CountdownUrgency {
  const status = computeEventStatus(startAt, endAt, storedStatus, now);

  if (status === 'ended') return 'ended';
  if (status === 'tba' || status === 'unconfirmed') return 'unknown';

  if (status === 'ongoing') {
    const endMs = toEpochMs(endAt, 'end');
    if (endMs === null) return 'unknown';

    const remainingMs = endMs - now.getTime();
    if (remainingMs <= CRITICAL_COUNTDOWN_HOURS * 60 * 60 * 1000) {
      return 'critical';
    }
    if (remainingMs <= WARNING_COUNTDOWN_HOURS * 60 * 60 * 1000) {
      return 'warning';
    }
    return 'normal';
  }

  const startMs = toEpochMs(startAt, 'start');
  if (startMs === null) return 'unknown';
  return 'normal';
}

/**
 * 第二階段核心：計算完整活動倒數指標
 * 包含：距離開始剩餘時間、距離結束剩餘時間、已進行天數、即將開始／結束旗標
 * 精度為 unknown 時絕不產生假倒數或 NaN
 */
export function computeCountdownMetrics(
  startAt: EventDatePoint,
  endAt: EventDatePoint,
  storedStatus: GameEventStatus,
  now: Date = new Date()
): EventCountdownMetrics {
  const status = computeEventStatus(startAt, endAt, storedStatus, now);
  const urgency = getCountdownUrgency(startAt, endAt, storedStatus, now);
  const primaryText = formatEventCountdownText(
    startAt,
    endAt,
    storedStatus,
    now
  );

  const startZoned = toTZDate(startAt, 'start');
  const endZoned = toTZDate(endAt, 'end');
  const nowMs = now.getTime();

  const remainingStartMs =
    startZoned !== null ? startZoned.getTime() - nowMs : null;
  const remainingEndMs = endZoned !== null ? endZoned.getTime() - nowMs : null;

  let timeUntilStartText: string | null = null;
  if (startZoned !== null && remainingStartMs !== null && remainingStartMs > 0) {
    timeUntilStartText = formatRemainingDuration(
      now,
      startZoned,
      '開始',
      startAt.precision
    );
  }

  let timeUntilEndText: string | null = null;
  if (endZoned !== null && remainingEndMs !== null && remainingEndMs > 0) {
    timeUntilEndText = formatRemainingDuration(
      now,
      endZoned,
      '結束',
      endAt.precision
    );
  }

  let elapsedDays: number | null = null;
  if (
    status === 'ongoing' &&
    startZoned !== null &&
    remainingStartMs !== null &&
    remainingStartMs <= 0
  ) {
    const safeTz = normalizeTimeZone(startZoned.timeZone);
    const zonedNow = new TZDate(nowMs, safeTz);
    elapsedDays = Math.max(0, differenceInCalendarDays(zonedNow, startZoned));
  }

  return {
    status,
    urgency,
    primaryText,
    timeUntilStartText,
    timeUntilEndText,
    elapsedDays,
    isStartingSoon: isEventStartingSoon(startAt, endAt, storedStatus, now),
    isEndingSoon: isEventEndingSoon(startAt, endAt, storedStatus, now),
    remainingStartMs,
    remainingEndMs,
  };
}

/**
 * 格式化「已進行天數」人類易讀標籤
 */
export function formatElapsedDaysText(elapsedDays: number | null): string | null {
  if (elapsedDays === null) return null;
  if (elapsedDays <= 0) return '今日剛開始';
  return `已進行 ${elapsedDays} 天`;
}

/**
 * 取得簡短的時區顯示代號
 */
export function getShortTimezoneLabel(timeZone: string): string {
  const safeTz = normalizeTimeZone(timeZone);
  const map: Record<string, string> = {
    'Asia/Taipei': 'UTC+8',
    'Asia/Tokyo': 'UTC+9',
    UTC: 'UTC+0',
    'America/New_York': '美東',
    'America/Los_Angeles': '美西',
    'Europe/Berlin': '中歐',
  };
  return map[safeTz] ?? safeTz;
}

/**
 * 格式化單一 EventDatePoint，未知時一律顯示「尚未公布」（絕不回傳 NaN）
 */
export function formatDatePoint(
  point: EventDatePoint,
  options?: { includeTimezone?: boolean }
): string {
  if (point.precision === 'unknown') {
    return '尚未公布';
  }

  const zoned = toTZDate(point, 'start');
  if (!zoned) {
    return '尚未公布';
  }

  const safeTz = normalizeTimeZone(point.timezone);
  const pattern =
    point.precision === 'datetime' ? 'yyyy/MM/dd HH:mm' : 'yyyy/MM/dd';

  const formatted = format(zoned, pattern, { in: tz(safeTz) });
  if (options?.includeTimezone) {
    return `${formatted} (${getShortTimezoneLabel(safeTz)})`;
  }
  return formatted;
}

/**
 * 第 3.5 階段新增：單一時間節點跨時區自動換算為玩家本地時間
 * - 當 precision === 'datetime' 且活動時區與本地時區產生時差時，主要顯示本地換算時間，並提供原始伺服器時間
 * - 當 precision === 'date' 或 'unknown'，或與本地無時差時，維持原本呈現不干擾閱讀
 */
export function formatDatePointWithLocal(
  point: EventDatePoint,
  localTimeZone: string = getLocalTimeZone()
): LocalizedDatePointDisplay {
  const safeSourceTz = normalizeTimeZone(point.timezone);
  const safeLocalTz = normalizeTimeZone(localTimeZone);

  if (point.precision === 'unknown') {
    return {
      primaryText: '尚未公布',
      localLabel: null,
      originalText: null,
      isConverted: false,
      sourceTimezone: safeSourceTz,
      localTimezone: safeLocalTz,
    };
  }

  const zoned = toTZDate(point, 'start');
  if (!zoned) {
    return {
      primaryText: '尚未公布',
      localLabel: null,
      originalText: null,
      isConverted: false,
      sourceTimezone: safeSourceTz,
      localTimezone: safeLocalTz,
    };
  }

  if (point.precision === 'date') {
    return {
      primaryText: format(zoned, 'yyyy/MM/dd', { in: tz(safeSourceTz) }),
      localLabel: null,
      originalText: null,
      isConverted: false,
      sourceTimezone: safeSourceTz,
      localTimezone: safeLocalTz,
    };
  }

  const originalFull = format(zoned, 'yyyy/MM/dd HH:mm', {
    in: tz(safeSourceTz),
  });
  const localFull = format(zoned, 'yyyy/MM/dd HH:mm', { in: tz(safeLocalTz) });

  if (safeSourceTz !== safeLocalTz && localFull !== originalFull) {
    const localTzName = getTimeZoneDisplayName(safeLocalTz);
    const sameDay = localFull.slice(0, 10) === originalFull.slice(0, 10);
    const localShortTime = sameDay
      ? format(zoned, 'HH:mm', { in: tz(safeLocalTz) })
      : format(zoned, 'MM/dd HH:mm', { in: tz(safeLocalTz) });

    return {
      primaryText: `${localFull} (${localTzName})`,
      localLabel: `${localTzName} ${localShortTime}`,
      originalText: `${originalFull} (${getShortTimezoneLabel(safeSourceTz)})`,
      isConverted: true,
      sourceTimezone: safeSourceTz,
      localTimezone: safeLocalTz,
    };
  }

  return {
    primaryText: `${originalFull} (${getShortTimezoneLabel(safeSourceTz)})`,
    localLabel: null,
    originalText: null,
    isConverted: false,
    sourceTimezone: safeSourceTz,
    localTimezone: safeLocalTz,
  };
}

/**
 * 第 3.5 階段新增：活動起訖時間區間跨時區自動換算（列表與卡片使用）
 */
export function formatEventDateRangeWithLocal(
  startAt: EventDatePoint,
  endAt: EventDatePoint,
  localTimeZone: string = getLocalTimeZone()
): LocalizedDateRangeDisplay {
  const safeLocalTz = normalizeTimeZone(localTimeZone);
  const localTzName = getTimeZoneDisplayName(safeLocalTz);

  if (startAt.precision === 'unknown' && endAt.precision === 'unknown') {
    return {
      primaryText: '尚未公布',
      originalText: null,
      isConverted: false,
      localTimezoneLabel: localTzName,
    };
  }

  const startInfo = formatDatePointWithLocal(startAt, safeLocalTz);
  const endInfo = formatDatePointWithLocal(endAt, safeLocalTz);
  const isConverted = startInfo.isConverted || endInfo.isConverted;

  if (!isConverted) {
    return {
      primaryText: formatEventDateRange(startAt, endAt, {
        includeTimezone: true,
      }),
      originalText: null,
      isConverted: false,
      localTimezoneLabel: localTzName,
    };
  }

  const formatSingleLocal = (point: EventDatePoint): string => {
    if (point.precision === 'unknown') return '尚未公布';
    const zoned = toTZDate(point, 'start');
    if (!zoned) return '尚未公布';
    if (point.precision === 'date') {
      return format(zoned, 'yyyy/MM/dd', {
        in: tz(normalizeTimeZone(point.timezone)),
      });
    }
    return format(zoned, 'yyyy/MM/dd HH:mm', { in: tz(safeLocalTz) });
  };

  return {
    primaryText: `${formatSingleLocal(startAt)} ～ ${formatSingleLocal(endAt)} (${localTzName})`,
    originalText: formatEventDateRange(startAt, endAt, {
      includeTimezone: true,
    }),
    isConverted: true,
    localTimezoneLabel: localTzName,
  };
}

/**
 * 格式化活動的起訖時間範圍
 */
export function formatEventDateRange(
  startAt: EventDatePoint,
  endAt: EventDatePoint,
  options?: { includeTimezone?: boolean }
): string {
  if (startAt.precision === 'unknown' && endAt.precision === 'unknown') {
    return '尚未公布';
  }

  const startText = formatDatePoint(startAt, { includeTimezone: false });
  const endText = formatDatePoint(endAt, { includeTimezone: false });
  const rangeText = `${startText} ～ ${endText}`;

  if (options?.includeTimezone) {
    const tzSource =
      startAt.precision !== 'unknown' ? startAt.timezone : endAt.timezone;
    return `${rangeText} (${getShortTimezoneLabel(tzSource)})`;
  }

  return rangeText;
}

/**
 * 產生人類易讀的相對倒數文字（絕不產生 NaN 或假倒數）
 */
export function formatEventCountdownText(
  startAt: EventDatePoint,
  endAt: EventDatePoint,
  storedStatus: GameEventStatus,
  now: Date = new Date()
): string {
  const status = computeEventStatus(startAt, endAt, storedStatus, now);

  if (status === 'tba') {
    return '尚未公布';
  }
  if (status === 'unconfirmed') {
    return '時間待確認';
  }
  if (status === 'ended') {
    return '活動已結束';
  }

  if (status === 'upcoming' || status === 'confirmed') {
    const startZoned = toTZDate(startAt, 'start');
    if (!startZoned) {
      return '尚未公布';
    }
    return formatRemainingDuration(now, startZoned, '開始', startAt.precision);
  }

  const endZoned = toTZDate(endAt, 'end');
  if (!endZoned) {
    return '進行中（結束日未定）';
  }
  return formatRemainingDuration(now, endZoned, '結束', endAt.precision);
}

function formatRemainingDuration(
  now: Date,
  target: TZDate,
  actionWord: '開始' | '結束',
  precision: EventDatePoint['precision']
): string {
  const diffMs = target.getTime() - now.getTime();
  if (Number.isNaN(diffMs)) {
    return '尚未公布';
  }

  if (diffMs <= 0) {
    return actionWord === '結束' ? '即將結束' : '即將開始';
  }

  const safeTz = normalizeTimeZone(target.timeZone);
  const zonedNow = new TZDate(now.getTime(), safeTz);

  if (precision === 'date') {
    const days = differenceInCalendarDays(target, zonedNow);
    if (days <= 0) {
      return `今日${actionWord}`;
    }
    return `${days} 天後${actionWord}`;
  }

  const totalHours = differenceInHours(target, now);
  if (totalHours >= 24) {
    const days = Math.floor(totalHours / 24);
    const hours = totalHours % 24;
    return hours > 0
      ? `剩餘 ${days} 天 ${hours} 小時${actionWord}`
      : `剩餘 ${days} 天${actionWord}`;
  }

  if (totalHours >= 1) {
    const minutes = differenceInMinutes(target, now) % 60;
    return minutes > 0
      ? `剩餘 ${totalHours} 小時 ${minutes} 分${actionWord}`
      : `剩餘 ${totalHours} 小時${actionWord}`;
  }

  const minutes = Math.max(1, differenceInMinutes(target, now));
  return `剩餘 ${minutes} 分鐘${actionWord}`;
}

/**
 * 格式化 ISO 更新時間為在地可讀時間
 */
export function formatIsoTimestamp(
  isoString: string,
  timeZone: string = DEFAULT_TIMEZONE
): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  const safeTz = normalizeTimeZone(timeZone);
  return format(date, 'yyyy/MM/dd HH:mm', { in: tz(safeTz) });
}

/**
 * 以指定時區取得今日的 YYYY-MM-DD 字串
 */
export function getTodayDateString(
  now: Date = new Date(),
  timeZone: string = DEFAULT_TIMEZONE
): string {
  const safeTz = normalizeTimeZone(timeZone);
  return format(now, 'yyyy-MM-dd', { in: tz(safeTz) });
}

/**
 * 以指定時區取得相對於基準日偏移 N 天的 YYYY-MM-DD 字串
 */
export function getOffsetDateString(
  offsetDays: number,
  now: Date = new Date(),
  timeZone: string = DEFAULT_TIMEZONE
): string {
  const shifted = new Date(now.getTime() + offsetDays * 24 * 60 * 60 * 1000);
  return getTodayDateString(shifted, timeZone);
}

/**
 * 對任意 YYYY-MM-DD 字串做安全加減天數（純曆法運算，無時區偏移）
 */
export function shiftDateString(dateStr: string, offsetDays: number): string {
  const parsed = parseDateString(dateStr);
  if (!parsed) return dateStr;
  const dt = new Date(
    Date.UTC(parsed.year, parsed.month - 1, parsed.day + offsetDays)
  );
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * 第 3.5 階段新增：平移單一 EventDatePoint 的日期（未知時維持 unknown，不偽造日期）
 */
export function shiftEventDatePoint(
  point: EventDatePoint,
  offsetDays: number
): EventDatePoint {
  if (point.precision === 'unknown' || !point.date) {
    return createUnknownDatePoint(point.timezone);
  }
  return {
    ...point,
    date: shiftDateString(point.date, offsetDays),
  };
}

/**
 * 第 3.5 階段新增：依據既有週期活動產生「下期」預填資料（起訖日期平移、進度重設為 todo）
 */
export function buildNextCycleEventInput(
  event: GameEvent,
  offsetDays: number,
  now: Date = new Date()
): GameEventInput {
  const nextStart = shiftEventDatePoint(event.startAt, offsetDays);
  const nextEnd = shiftEventDatePoint(event.endAt, offsetDays);
  const hasAnyDate =
    nextStart.precision !== 'unknown' || nextEnd.precision !== 'unknown';
  const nextStatus = hasAnyDate
    ? computeEventStatus(nextStart, nextEnd, 'confirmed', now)
    : 'tba';

  return {
    gameId: event.gameId,
    versionId: event.versionId,
    name: event.name,
    type: event.type,
    startAt: nextStart,
    endAt: nextEnd,
    status: nextStatus,
    officialUrl: event.officialUrl,
    sourceType: 'manual',
    sourceLogId: null,
    isManuallyEdited: false,
    userProgress: 'todo',
    notes: event.notes,
  };
}

/**
 * 產生指定年月的完整月曆格線（週日為首，每列 7 天，共 35 或 42 天）
 */
export interface CalendarGridCell {
  dateStr: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

export function buildMonthCalendarGrid(
  year: number,
  monthIndex: number // 0 ~ 11
): CalendarGridCell[] {
  const firstDayUtc = new Date(Date.UTC(year, monthIndex, 1));
  const firstWeekday = firstDayUtc.getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();

  const totalCells = firstWeekday + daysInMonth > 35 ? 42 : 35;
  const cells: CalendarGridCell[] = [];

  for (let i = 0; i < totalCells; i += 1) {
    const cellDate = new Date(Date.UTC(year, monthIndex, 1 - firstWeekday + i));
    const y = cellDate.getUTCFullYear();
    const m = String(cellDate.getUTCMonth() + 1).padStart(2, '0');
    const d = String(cellDate.getUTCDate()).padStart(2, '0');
    cells.push({
      dateStr: `${y}-${m}-${d}`,
      dayNumber: cellDate.getUTCDate(),
      inCurrentMonth: cellDate.getUTCMonth() === monthIndex,
    });
  }

  return cells;
}

/**
 * 第二階段新增：依據任意基準日期產生該週 7 天格線（週日 ～ 週六），供週曆檢視使用
 */
export function buildWeekCalendarCells(
  anchorDateStr: string
): CalendarGridCell[] {
  const parsed = parseDateString(anchorDateStr);
  if (!parsed) return [];

  const anchorUtc = new Date(
    Date.UTC(parsed.year, parsed.month - 1, parsed.day)
  );
  const weekday = anchorUtc.getUTCDay(); // 0 (Sun) ~ 6 (Sat)
  const cells: CalendarGridCell[] = [];

  for (let i = 0; i < 7; i += 1) {
    const dt = new Date(
      Date.UTC(parsed.year, parsed.month - 1, parsed.day - weekday + i)
    );
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    cells.push({
      dateStr: `${y}-${m}-${d}`,
      dayNumber: dt.getUTCDate(),
      inCurrentMonth: true,
    });
  }

  return cells;
}

/**
 * 取得指定月份內所有日期字串（YYYY-MM-DD），用於分類時間軸橫軸
 */
export function getMonthDateStrings(year: number, monthIndex: number): string[] {
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const result: string[] = [];
  const m = String(monthIndex + 1).padStart(2, '0');
  for (let day = 1; day <= daysInMonth; day += 1) {
    result.push(`${year}-${m}-${String(day).padStart(2, '0')}`);
  }
  return result;
}

/**
 * 判斷活動在指定日期（YYYY-MM-DD）是否處於活躍區間內（供日曆與分析使用）
 */
export function isEventActiveOnDate(
  startAt: EventDatePoint,
  endAt: EventDatePoint,
  dateStr: string
): boolean {
  const startDate = startAt.precision !== 'unknown' ? startAt.date : null;
  const endDate = endAt.precision !== 'unknown' ? endAt.date : null;

  if (!startDate && !endDate) {
    return false;
  }
  if (startDate && endDate) {
    return startDate <= dateStr && dateStr <= endDate;
  }
  if (startDate) {
    return startDate === dateStr;
  }
  return endDate === dateStr;
}

/**
 * 判斷活動是否與指定日期區間 [rangeStartDate, rangeEndDate] 有交集
 */
export function isEventOverlappingDateRange(
  startAt: EventDatePoint,
  endAt: EventDatePoint,
  rangeStartDate: string,
  rangeEndDate: string
): boolean {
  const startDate = startAt.precision !== 'unknown' ? startAt.date : null;
  const endDate = endAt.precision !== 'unknown' ? endAt.date : null;

  if (!startDate && !endDate) {
    return false;
  }
  const effectiveStart = startDate ?? endDate!;
  const effectiveEnd = endDate ?? startDate!;

  return effectiveStart <= rangeEndDate && effectiveEnd >= rangeStartDate;
}