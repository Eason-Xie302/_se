import { DEFAULT_TIMEZONE } from './constants';
import { normalizeTimeZone } from './dateUtils';
import type {
  EventDatePoint,
  GameEventStatus,
  GameEventType,
  ImportConfidence,
  ParsedEventDraft,
} from './types';

export interface ParseAnnouncementOptions {
  /** 預設時區（承襲目標遊戲），未提供時使用 DEFAULT_TIMEZONE */
  defaultTimezone?: string;
  /** 用於推算無年份公告日期的基準日期，未提供時為當下 */
  referenceDate?: Date;
}

interface RawDateToken {
  year: number | null;
  month: number;
  day: number;
  hour: number | null;
  minute: number | null;
  index: number;
  endIndex: number;
  rawText: string;
  normalizedFrom24h: boolean;
}

interface ResolvedDateExtraction {
  startAt: EventDatePoint;
  endAt: EventDatePoint;
  hasInferredYear: boolean;
  warnings: string[];
  matchedSpans: Array<{ start: number; end: number }>;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * 公告明細行前綴（屬於上一行標題的補充內容，不應切為獨立活動）
 */
const DETAIL_LINE_PREFIX_REGEX =
  /^(?:活動時間|活动时间|開放時間|开放时间|開啟時間|开启时间|卡池時間|卡池时间|躍遷時間|跃迁时间|祈願時間|祈愿时间|維護時間|维护时间|更新時間|更新时间|舉辦時間|举办时间|結束時間|结束时间|截止時間|截止时间|挑戰時間|挑战时间|開催期間|開催日時|実施期間|期間|時間|时间|日程|日期|參與條件|参与条件|開放條件|开放条件|活動說明|活动说明|說明|说明|備註|备注|獎勵|奖励|內容|内容|詳細|详情|※|＊|\*)/i;

/**
 * 明確的新活動條目起始標記
 */
const NEW_ENTRY_PREFIX_REGEX =
  /^(?:[■◆▼●★☆▶▷▪▫・•]|【|\[|\d+[.、)）]|[（(]\d+[）)]|[一二三四五六七八九十]+[、.．]|-\s+)/;

/**
 * 明顯為無日期待定／前瞻關鍵字
 */
const TBA_KEYWORD_REGEX =
  /(?:待定|未定|尚未公布|尚未公佈|敬請期待|敬请期待|即將公開|即将公开|另行通知|日後公布|日后公布|預計近期|预计近期|時間未定|时间未定|詳細待公布|未確定|後日公開|\bTBA\b|\bTBD\b)/i;

/**
 * 公告常見非活動雜訊（問候語、結尾致謝、純分隔標題）
 */
const NOISE_LINE_REGEX =
  /^(?:親愛的|亲爱的|各位|感謝|感谢|祝您|祝大家|敬請|敬请|以上|詳情請|详情请|詳細內容請|详细内容请|如有變動|如有变动|官方保留|本公告|維護補償|维护补偿|補償內容|补偿内容|===+|---+|\*\*\*+)/i;

const END_ONLY_AFTER_REGEX =
  /^\s*(?:前結束|前结束|結束|结束|截止|為止|为止|止|まで|終了|關閉|关闭)/i;

const END_ONLY_BEFORE_REGEX =
  /(?:結束時間|结束时间|截止時間|截止时间|截至|截止至|截止|結束於|结束于|結束|结束|至|到|～|~|—|–)\s*[:：]?\s*$/i;

const START_ONLY_AFTER_REGEX =
  /^\s*(?:起|開始|开始|開放|开放|開啟|开启|上線|上线|後開放|后开放|後開啟|后开启|から|より|以降|～|~|—|–|至|到)/i;

const RANGE_SEPARATOR_REGEX = /^\s*(?:～|~|至|到|—|–|-)\s*$/;

const SAME_DAY_TIME_END_REGEX =
  /^\s*(?:～|~|至|到|—|–|-)\s*(\d{1,2})\s*[:時]\s*(\d{2})(?:\s*分)?(?::\d{2})?/;

/**
 * 統一日期時間 Token 正規表達式（支援繁中／簡中／日文與常見 OCR 空白）
 */
const DATE_TIME_TOKEN_REGEX =
  /(?:(?<y1>\d{4})\s*[/\-年.]\s*(?<m1>\d{1,2})\s*[/\-月.]\s*(?<d1>\d{1,2})(?:\s*日)?|(?<![\d.])(?<m2>\d{1,2})\s*[/月]\s*(?<d2>\d{1,2})(?:\s*日)?|(?<![\d.-])(?<m3>\d{1,2})-(?<d3>\d{1,2})(?![\d.-]))(?:\s*[（(][^）)\n]{1,6}[）)])?(?:\s*(?<hh>\d{1,2})\s*[:時]\s*(?<mm>\d{2})(?:\s*分)?(?::\d{2})?)?/g;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function isValidMonthDay(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12) return false;
  if (day < 1) return false;
  return day <= getDaysInMonth(year, month);
}

function makeUnknownPoint(timezone: string): EventDatePoint {
  return {
    date: null,
    time: null,
    timezone,
    precision: 'unknown',
  };
}

/**
 * 將全形數字與常見日期符號轉為半形，方便統一解析（保留原文長度對齊）
 */
function normalizeForDateScan(input: string): string {
  return input
    .replace(/[０-９]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) - 0xfee0)
    )
    .replace(/：/g, ':')
    .replace(/／/g, '/')
    .replace(/－/g, '-')
    .replace(/～/g, '~');
}

function extractRawDateTokens(text: string): RawDateToken[] {
  const normalized = normalizeForDateScan(text);
  const tokens: RawDateToken[] = [];
  DATE_TIME_TOKEN_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null = DATE_TIME_TOKEN_REGEX.exec(normalized);
  while (match !== null) {
    const groups = match.groups;
    if (groups) {
      const year = groups.y1 ? Number(groups.y1) : null;
      const monthStr = groups.m1 ?? groups.m2 ?? groups.m3;
      const dayStr = groups.d1 ?? groups.d2 ?? groups.d3;
      const month = Number(monthStr);
      const day = Number(dayStr);

      const checkYear = year ?? 2024;
      if (
        (year === null || (year >= 2000 && year <= 2100)) &&
        isValidMonthDay(checkYear, month, day)
      ) {
        let hour: number | null = null;
        let minute: number | null = null;
        let normalizedFrom24h = false;

        if (groups.hh !== undefined && groups.mm !== undefined) {
          const parsedHour = Number(groups.hh);
          const parsedMinute = Number(groups.mm);
          if (parsedHour === 24 && parsedMinute === 0) {
            hour = 23;
            minute = 59;
            normalizedFrom24h = true;
          } else if (
            parsedHour >= 0 &&
            parsedHour <= 23 &&
            parsedMinute >= 0 &&
            parsedMinute <= 59
          ) {
            hour = parsedHour;
            minute = parsedMinute;
          }
        }

        const startIdx = match.index;
        const endIdx = match.index + match[0].length;
        const baseToken: RawDateToken = {
          year,
          month,
          day,
          hour,
          minute,
          index: startIdx,
          endIndex: endIdx,
          rawText: match[0],
          normalizedFrom24h,
        };
        tokens.push(baseToken);

        // 偵測同日時間區間（例如 2026/12/01 06:00 ~ 11:00）
        if (hour !== null && minute !== null) {
          const tail = normalized.slice(endIdx);
          const sameDayMatch = SAME_DAY_TIME_END_REGEX.exec(tail);
          if (sameDayMatch) {
            let endHour = Number(sameDayMatch[1]);
            let endMinute = Number(sameDayMatch[2]);
            let endFrom24h = false;
            if (endHour === 24 && endMinute === 0) {
              endHour = 23;
              endMinute = 59;
              endFrom24h = true;
            }
            if (
              endHour >= 0 &&
              endHour <= 23 &&
              endMinute >= 0 &&
              endMinute <= 59
            ) {
              const sameDayEndIdx = endIdx + sameDayMatch[0].length;
              tokens.push({
                year,
                month,
                day,
                hour: endHour,
                minute: endMinute,
                index: endIdx,
                endIndex: sameDayEndIdx,
                rawText: sameDayMatch[0],
                normalizedFrom24h: endFrom24h,
              });
              DATE_TIME_TOKEN_REGEX.lastIndex = sameDayEndIdx;
            }
          }
        }
      }
    }

    match = DATE_TIME_TOKEN_REGEX.exec(normalized);
  }

  return tokens;
}

/**
 * 依據基準日期推算未標示年份的起始年
 */
function inferStartYear(month: number, day: number, referenceDate: Date): number {
  const refYear = referenceDate.getFullYear();
  const refUtc = Date.UTC(
    refYear,
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const safeDay = Math.min(day, getDaysInMonth(refYear, month));
  const candidateUtc = Date.UTC(refYear, month - 1, safeDay);
  const diffDays = (candidateUtc - refUtc) / MS_PER_DAY;

  if (diffDays < -180) {
    return refYear + 1;
  }
  if (diffDays > 270) {
    return refYear - 1;
  }
  return refYear;
}

function tokenToDatePoint(
  token: RawDateToken,
  resolvedYear: number,
  timezone: string
): EventDatePoint {
  const clampedDay = Math.min(
    token.day,
    getDaysInMonth(resolvedYear, token.month)
  );
  const dateStr = `${resolvedYear}-${pad2(token.month)}-${pad2(clampedDay)}`;

  if (token.hour !== null && token.minute !== null) {
    return {
      date: dateStr,
      time: `${pad2(token.hour)}:${pad2(token.minute)}`,
      timezone,
      precision: 'datetime',
    };
  }

  return {
    date: dateStr,
    time: null,
    timezone,
    precision: 'date',
  };
}

function extractDatesFromSegment(
  segment: string,
  timezone: string,
  referenceDate: Date
): ResolvedDateExtraction {
  const normalized = normalizeForDateScan(segment);
  const tokens = extractRawDateTokens(segment);
  const warnings: string[] = [];

  if (tokens.length === 0) {
    warnings.push('尚未偵測到明確日期，已保留為「尚未公布」待補齊');
    return {
      startAt: makeUnknownPoint(timezone),
      endAt: makeUnknownPoint(timezone),
      hasInferredYear: false,
      warnings,
      matchedSpans: [],
    };
  }

  if (tokens.length >= 2) {
    const first = tokens[0];
    const second = tokens[1];
    let hasInferredYear = false;

    const startYear =
      first.year !== null
        ? first.year
        : inferStartYear(first.month, first.day, referenceDate);

    if (first.year === null) {
      hasInferredYear = true;
    }

    let endYear: number;
    if (second.year !== null) {
      endYear = second.year;
    } else {
      endYear = startYear;
      const isCrossYear =
        second.month < first.month ||
        (second.month === first.month && second.day < first.day);
      if (isCrossYear) {
        endYear = startYear + 1;
      }
      if (first.year === null) {
        hasInferredYear = true;
      }
    }

    if (hasInferredYear) {
      warnings.push('公告未標示年份，已自動推算年份，請確認是否正確');
    }

    if (first.normalizedFrom24h || second.normalizedFrom24h) {
      warnings.push('已將公告中的 24:00 自動正規化為 23:59');
    }

    const between = normalized.slice(first.endIndex, second.index);
    const spanEnd = RANGE_SEPARATOR_REGEX.test(between)
      ? second.endIndex
      : second.endIndex;

    return {
      startAt: tokenToDatePoint(first, startYear, timezone),
      endAt: tokenToDatePoint(second, endYear, timezone),
      hasInferredYear,
      warnings,
      matchedSpans: [{ start: first.index, end: spanEnd }],
    };
  }

  // 僅偵測到單一日期：判斷屬於「僅開始」或「僅結束」
  const only = tokens[0];
  const hasInferredYear = only.year === null;
  const resolvedYear =
    only.year !== null
      ? only.year
      : inferStartYear(only.month, only.day, referenceDate);

  if (hasInferredYear) {
    warnings.push('公告未標示年份，已自動推算年份，請確認是否正確');
  }
  if (only.normalizedFrom24h) {
    warnings.push('已將公告中的 24:00 自動正規化為 23:59');
  }

  const beforeText = normalized.slice(Math.max(0, only.index - 24), only.index);
  const afterText = normalized.slice(
    only.endIndex,
    Math.min(normalized.length, only.endIndex + 24)
  );

  const isExplicitStart = START_ONLY_AFTER_REGEX.test(afterText);
  const isEndOnly =
    !isExplicitStart &&
    (END_ONLY_AFTER_REGEX.test(afterText) ||
      END_ONLY_BEFORE_REGEX.test(beforeText));

  const point = tokenToDatePoint(only, resolvedYear, timezone);

  if (isEndOnly) {
    warnings.push('僅偵測到結束時間，開始時間維持「尚未公布」');
    return {
      startAt: makeUnknownPoint(timezone),
      endAt: point,
      hasInferredYear,
      warnings,
      matchedSpans: [{ start: only.index, end: only.endIndex }],
    };
  }

  warnings.push('僅偵測到開始時間，結束時間維持「尚未公布」');
  return {
    startAt: point,
    endAt: makeUnknownPoint(timezone),
    hasInferredYear,
    warnings,
    matchedSpans: [{ start: only.index, end: only.endIndex }],
  };
}

/**
 * 依據公告關鍵字自動推斷活動細分類型
 */
export function inferEventType(text: string): GameEventType {
  const lower = text.toLowerCase();

  if (
    /(?:復刻|复刻|返場|返场|再臨|再登場|再ピックアップ|rerun)/i.test(lower)
  ) {
    return 'rerun_banner';
  }

  if (
    /(?:武器池|武器卡池|武器祈願|武器祈愿|武器躍遷|武器跃迁|武器喚取|武器唤取|光錐|光锥|音擎|神鑄賦形|流光定影|專武|武器限定|weapon\s*banner)/i.test(
      lower
    )
  ) {
    return 'weapon_banner';
  }

  if (
    /(?:角色卡池|角色祈願|角色祈愿|角色活動祈願|角色活动祈愿|角色躍遷|角色跃迁|角色喚取|角色唤取|限定卡池|限定招募|限定尋訪|限定寻访|卡池|祈願|祈愿|躍遷|跃迁|喚取|唤取|尋訪|寻访|抽卡|up池|機率提升|概率提升|ピックアップ|ガチャ|banner)/i.test(
      lower
    )
  ) {
    return 'character_banner';
  }

  if (
    /(?:高難|高难|深淵|深渊|混沌回憶|混沌回忆|虛構敘事|虚构叙事|末日幻影|危局強襲|危局强袭|防衛戰|防卫战|危機合約|危机合约|極限挑戰|极限挑战|逆境深塔|全息戰略|全息战略|高難挑戰|高难挑战|高難度|高难度|挑戰賽|挑战赛|討伐|讨伐|強敵|强敌|boss|challenge)/i.test(
      lower
    )
  ) {
    return 'high_difficulty_challenge';
  }

  if (
    /(?:版本更新|停服維護|停服维护|停機維護|停机维护|更新維護|更新维护|維護公告|维护公告|前瞻直播|前瞻特別節目|特別節目|特别节目|版本上線|版本上线|版本開啟|版本开启|メンテナンス|アップデート|version\s*update)/i.test(
      lower
    )
  ) {
    return 'version_update';
  }

  if (
    /(?:限時任務|限时任务|簽到|签到|登入送|登录送|登錄送|登錄活動|每日任務|每日任务|紀行任務|纪行任务|週常|周常|任務活動|任务活动|ミッション|quest|login)/i.test(
      lower
    )
  ) {
    return 'limited_quest';
  }

  if (
    /(?:限時活動|限时活动|主題活動|主题活动|活動|活动|慶典|庆典|雙倍掉落|双倍掉落|雙倍|双倍|副本|イベント|event)/i.test(
      lower
    )
  ) {
    return 'limited_event';
  }

  return 'other';
}

function hasEventIntentKeyword(text: string): boolean {
  return inferEventType(text) !== 'other' || TBA_KEYWORD_REGEX.test(text);
}

/**
 * 清理並擷取活動名稱與補充備註
 */
function extractNameAndNotes(
  segment: string,
  matchedSpans: Array<{ start: number; end: number }>
): { name: string; notes: string; usedFallbackName: boolean } {
  const lines = segment
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) {
    return { name: '未命名活動', notes: '', usedFallbackName: true };
  }

  // 挑選第一行非純時間/說明的行作為主標題行
  let titleLineIndex = lines.findIndex(
    (line) => !DETAIL_LINE_PREFIX_REGEX.test(line)
  );
  if (titleLineIndex === -1) {
    titleLineIndex = 0;
  }

  let candidateTitle = lines[titleLineIndex];

  // 移除條列編號與項目符號
  candidateTitle = candidateTitle
    .replace(/^(?:[■◆▼●★☆▶▷▪▫・•]+\s*)/, '')
    .replace(
      /^(?:[（(]\d+[）)]|\d+[.、)）]|[一二三四五六七八九十]+[、.．])\s*/,
      ''
    )
    .replace(/^-\s+/, '');

  // 若標題行內直接混有日期區間，將日期與常見時間前綴剝除
  const titleTokens = extractRawDateTokens(candidateTitle);
  if (titleTokens.length > 0) {
    const firstIdx = titleTokens[0].index;
    const lastEnd = titleTokens[titleTokens.length - 1].endIndex;
    const before = candidateTitle.slice(0, firstIdx);
    const after = candidateTitle.slice(lastEnd);

    const cleanedBefore = before
      .replace(
        /(?:活動時間|活动时间|開放時間|开放时间|卡池時間|卡池时间|維護時間|维护时间|開催期間|期間|時間|时间|日期|版本更新後|維護結束後|更新後)\s*[:：]?\s*(?:～|~|至|到|-)?\s*$/i,
        ''
      )
      .replace(/[\s|:：\-–—~～]+$/, '');

    const cleanedAfter = after
      .replace(
        /^\s*(?:前結束|前结束|結束|结束|截止|為止|为止|止|起|開始|开始|開放|开放|開啟|开启|まで|終了|から|より)/i,
        ''
      )
      .replace(/^[\s|:：\-–—~～]+/, '');

    const merged = [cleanedBefore, cleanedAfter]
      .map((part) => part.trim())
      .filter((part) => part.length > 0)
      .join(' ');

    if (merged.length > 0) {
      candidateTitle = merged;
    }
  }

  // 移除殘留的待定尾註括號與空括號（涵蓋複合敘述如「（日期尚未公布，敬請期待）」）
  candidateTitle = candidateTitle
    .replace(
      /[（(][^）)\n]*(?:時間待定|时间待定|日期未定|尚未公布|尚未公佈|時間未定|时间未定|敬請期待|敬请期待|即將公開|即将公开|另行通知|待定|未定|TBA|TBD)[^）)\n]*[）)]/gi,
      ''
    )
    .replace(/[（(]\s*[）)]/g, '')
    .replace(
      /[:：]\s*(?:時間待定|时间待定|日期未定|尚未公布|尚未公佈|預計近期開放.*)?$/i,
      ''
    )
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s\-–—|:：]+|[\s\-–—|:：]+$/g, '')
    .trim();

  let usedFallbackName = false;
  if (!candidateTitle) {
    const fallbackLine = lines.find(
      (_, idx) =>
        idx !== titleLineIndex && !DETAIL_LINE_PREFIX_REGEX.test(lines[idx])
    );
    if (fallbackLine) {
      candidateTitle = fallbackLine.slice(0, 80);
    } else if (matchedSpans.length > 0) {
      candidateTitle = '未命名匯入活動';
      usedFallbackName = true;
    } else {
      candidateTitle = lines[0].slice(0, 80);
    }
  }

  if (candidateTitle.length > 80) {
    candidateTitle = `${candidateTitle.slice(0, 77)}...`;
  }

  // 收集其他非純日期的補充說明作為備註
  const noteLines = lines
    .filter((_, idx) => idx !== titleLineIndex)
    .filter((line) => {
      const stripped = line
        .replace(DETAIL_LINE_PREFIX_REGEX, '')
        .replace(/^[:：\s]+/, '');
      const tokens = extractRawDateTokens(line);
      if (tokens.length > 0) {
        const coveredChars =
          tokens[tokens.length - 1].endIndex - tokens[0].index;
        if (coveredChars >= stripped.length * 0.65) {
          return false;
        }
      }
      return line.length > 0;
    });

  return {
    name: candidateTitle,
    notes: noteLines.join('\n').trim(),
    usedFallbackName,
  };
}

/**
 * 將整篇版本前瞻或活動彙整公告智慧切分為多筆獨立事件段落
 */
function splitAnnouncementIntoSegments(rawText: string): string[] {
  const lines = rawText.replace(/\r\n?/g, '\n').split('\n');
  const blocks: string[] = [];
  let currentLines: string[] = [];
  let currentHasDate = false;

  const flushCurrent = () => {
    if (currentLines.length === 0) return;
    const joined = currentLines.join('\n').trim();
    if (joined) {
      blocks.push(joined);
    }
    currentLines = [];
    currentHasDate = false;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (!line) {
      flushCurrent();
      continue;
    }

    const lineTokens = extractRawDateTokens(line);
    const lineHasDate = lineTokens.length > 0;
    const isDetailLine = DETAIL_LINE_PREFIX_REGEX.test(line);
    const isNewEntry = NEW_ENTRY_PREFIX_REGEX.test(line);

    if (currentLines.length === 0) {
      currentLines.push(line);
      currentHasDate = lineHasDate;
      continue;
    }

    const shouldSplit =
      (isNewEntry && !isDetailLine) ||
      (currentHasDate && !isDetailLine) ||
      (lineHasDate && !isDetailLine && lineTokens[0].index > 2);

    if (shouldSplit) {
      flushCurrent();
      currentLines.push(line);
      currentHasDate = lineHasDate;
    } else {
      currentLines.push(line);
      if (lineHasDate) {
        currentHasDate = true;
      }
    }
  }

  flushCurrent();

  if (blocks.length <= 1) {
    return blocks;
  }

  const filtered = blocks.filter((block) => {
    const hasDate = extractRawDateTokens(block).length > 0;
    if (hasDate) return true;
    if (TBA_KEYWORD_REGEX.test(block)) return true;

    const firstLine = block.split('\n')[0]?.trim() ?? '';
    if (NOISE_LINE_REGEX.test(firstLine)) return false;

    return NEW_ENTRY_PREFIX_REGEX.test(firstLine) && hasEventIntentKeyword(block);
  });

  return filtered.length > 0 ? filtered : blocks;
}

/**
 * 解析遊戲官方公告純文字，回傳結構化活動草稿陣列
 */
export function parseAnnouncementText(
  rawText: string,
  options: ParseAnnouncementOptions = {}
): ParsedEventDraft[] {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return [];
  }

  const timezone = normalizeTimeZone(
    options.defaultTimezone ?? DEFAULT_TIMEZONE
  );
  const referenceDate = options.referenceDate ?? new Date();
  const segments = splitAnnouncementIntoSegments(trimmed);

  return segments.map((segment, index) => {
    const extracted = extractDatesFromSegment(segment, timezone, referenceDate);
    const { name, notes, usedFallbackName } = extractNameAndNotes(
      segment,
      extracted.matchedSpans
    );
    const type = inferEventType(segment);

    const hasStart = extracted.startAt.precision !== 'unknown';
    const hasEnd = extracted.endAt.precision !== 'unknown';

    let status: GameEventStatus;
    let confidence: ImportConfidence;

    if (!hasStart && !hasEnd) {
      status = 'tba';
      confidence = 'low';
    } else if (extracted.hasInferredYear || !hasStart || !hasEnd) {
      status = 'unconfirmed';
      confidence = usedFallbackName ? 'low' : 'medium';
    } else {
      status = 'confirmed';
      confidence = usedFallbackName ? 'medium' : 'high';
    }

    return {
      draftId: `draft_${index + 1}`,
      name,
      type,
      startAt: extracted.startAt,
      endAt: extracted.endAt,
      status,
      notes,
      rawSegment: segment,
      confidence,
      warnings: extracted.warnings,
    };
  });
}