import { describe, expect, it } from 'vitest';
import { getEventCategoryGroup } from '../../src/core/constants';
import {
  buildMonthCalendarGrid,
  buildWeekCalendarCells,
  compareDatePoints,
  computeCountdownMetrics,
  computeEventStatus,
  createUnknownDatePoint,
  formatDatePoint,
  formatElapsedDaysText,
  formatEventCountdownText,
  formatEventDateRange,
  getCountdownUrgency,
  hasUnknownEventDate,
  isEventActiveOnDate,
  isEventEndingSoon,
  isEventOverlappingDateRange,
  normalizeEventDatePoint,
  parseDateString,
  shiftDateString,
  toEpochMs,
  validateEventDateRange,
} from '../../src/core/dateUtils';
import type { EventDatePoint } from '../../src/core/types';

describe('dateUtils - 日期解析與時區無偏移轉換', () => {
  it('能正確驗證合法日期並拒絕不存在的曆法日期', () => {
    expect(parseDateString('2026-02-28')).toEqual({
      year: 2026,
      month: 2,
      day: 28,
    });
    expect(parseDateString('2026-02-29')).toBeNull();
    expect(parseDateString('2024-02-29')).toEqual({
      year: 2024,
      month: 2,
      day: 29,
    });
    expect(parseDateString('2026-13-01')).toBeNull();
    expect(parseDateString(null)).toBeNull();
  });

  it('不同時區相同本地時間應正確反映真實 UTC 時間差（東京 UTC+9 早於台北 UTC+8 一小時）', () => {
    const tokyoPoint: EventDatePoint = {
      date: '2026-06-01',
      time: '12:00',
      timezone: 'Asia/Tokyo',
      precision: 'datetime',
    };
    const taipeiPoint: EventDatePoint = {
      date: '2026-06-01',
      time: '12:00',
      timezone: 'Asia/Taipei',
      precision: 'datetime',
    };

    const diff = compareDatePoints(tokyoPoint, 'start', taipeiPoint, 'start');
    expect(diff).toBe(-60 * 60 * 1000);
  });

  it('同一瞬時在東京 13:00 與台北 12:00 應比較為完全相等', () => {
    const tokyoPoint: EventDatePoint = {
      date: '2026-06-01',
      time: '13:00',
      timezone: 'Asia/Tokyo',
      precision: 'datetime',
    };
    const taipeiPoint: EventDatePoint = {
      date: '2026-06-01',
      time: '12:00',
      timezone: 'Asia/Taipei',
      precision: 'datetime',
    };

    expect(compareDatePoints(tokyoPoint, 'start', taipeiPoint, 'start')).toBe(
      0
    );
  });

  it('未知精度（unknown）轉換 Epoch 必為 null，絕不產生 NaN 或假日期', () => {
    const unknown = createUnknownDatePoint('Asia/Taipei');
    expect(toEpochMs(unknown, 'start')).toBeNull();
    expect(toEpochMs(unknown, 'end')).toBeNull();
  });

  it('正規化 unknown 精度時應自動清空殘留的 date 與 time', () => {
    const normalized = normalizeEventDatePoint({
      date: '2026-05-01',
      time: '11:59',
      timezone: 'Asia/Taipei',
      precision: 'unknown',
    });
    expect(normalized).toEqual({
      date: null,
      time: null,
      timezone: 'Asia/Taipei',
      precision: 'unknown',
    });
  });
});

describe('dateUtils - 起訖區間驗證', () => {
  it('允許開始與結束皆為尚未公布', () => {
    const result = validateEventDateRange(
      createUnknownDatePoint('Asia/Taipei'),
      createUnknownDatePoint('Asia/Taipei')
    );
    expect(result.valid).toBe(true);
    expect(result.error).toBeNull();
  });

  it('結束時間早於開始時間時應回傳錯誤', () => {
    const startAt: EventDatePoint = {
      date: '2026-07-10',
      time: '12:00',
      timezone: 'Asia/Taipei',
      precision: 'datetime',
    };
    const endAt: EventDatePoint = {
      date: '2026-07-10',
      time: '11:59',
      timezone: 'Asia/Taipei',
      precision: 'datetime',
    };

    const result = validateEventDateRange(startAt, endAt);
    expect(result.valid).toBe(false);
    expect(result.error).toBe('結束時間不可早於開始時間');
  });

  it('僅日期精度下，同一天開始與結束應視為合法（00:00:00 至 23:59:59）', () => {
    const startAt: EventDatePoint = {
      date: '2026-07-10',
      time: null,
      timezone: 'Asia/Taipei',
      precision: 'date',
    };
    const endAt: EventDatePoint = {
      date: '2026-07-10',
      time: null,
      timezone: 'Asia/Taipei',
      precision: 'date',
    };

    expect(validateEventDateRange(startAt, endAt).valid).toBe(true);
  });

  it('跨時區驗證：東京 12:30 實際上早於台北 12:00，應判為無效區間', () => {
    const startAt: EventDatePoint = {
      date: '2026-07-10',
      time: '12:00',
      timezone: 'Asia/Taipei',
      precision: 'datetime',
    };
    const endAt: EventDatePoint = {
      date: '2026-07-10',
      time: '12:30',
      timezone: 'Asia/Tokyo',
      precision: 'datetime',
    };

    const result = validateEventDateRange(startAt, endAt);
    expect(result.valid).toBe(false);
  });
});

describe('dateUtils - 狀態判定、精準倒數指標與緊急度分級', () => {
  const startAt: EventDatePoint = {
    date: '2026-08-01',
    time: '11:00',
    timezone: 'Asia/Taipei',
    precision: 'datetime',
  };
  const endAt: EventDatePoint = {
    date: '2026-08-20',
    time: '03:59',
    timezone: 'Asia/Taipei',
    precision: 'datetime',
  };

  it('日期完整時，應依目前時間自動判定即將開始／進行中／已結束', () => {
    const beforeStart = new Date('2026-08-01T02:59:00Z');
    const duringEvent = new Date('2026-08-10T04:00:00Z');
    const afterEnd = new Date('2026-08-19T20:00:00Z');

    expect(computeEventStatus(startAt, endAt, 'tba', beforeStart)).toBe(
      'upcoming'
    );
    expect(computeEventStatus(startAt, endAt, 'confirmed', duringEvent)).toBe(
      'ongoing'
    );
    expect(computeEventStatus(startAt, endAt, 'ongoing', afterEnd)).toBe(
      'ended'
    );
  });

  it('日期未知時，應維持待公布或待確認，不誤判為進行中或已結束', () => {
    const unknownStart = createUnknownDatePoint('Asia/Taipei');
    const unknownEnd = createUnknownDatePoint('Asia/Taipei');
    const now = new Date('2026-08-10T04:00:00Z');

    expect(computeEventStatus(unknownStart, unknownEnd, 'tba', now)).toBe('tba');
    expect(
      computeEventStatus(unknownStart, unknownEnd, 'unconfirmed', now)
    ).toBe('unconfirmed');
    expect(hasUnknownEventDate(unknownStart, unknownEnd)).toBe(true);
  });

  it('能正確判斷進行中活動是否在 72 小時內即將結束', () => {
    const twoDaysBeforeEnd = new Date('2026-08-18T19:59:00Z');
    const fiveDaysBeforeEnd = new Date('2026-08-14T19:59:00Z');

    expect(
      isEventEndingSoon(startAt, endAt, 'ongoing', twoDaysBeforeEnd, 72)
    ).toBe(true);
    expect(
      isEventEndingSoon(startAt, endAt, 'ongoing', fiveDaysBeforeEnd, 72)
    ).toBe(false);
  });

  it('倒數顏色緊急度：24 小時內為 critical，7 天內為 warning，超過 7 天為 normal', () => {
    const twelveHoursBeforeEnd = new Date('2026-08-19T07:59:00Z');
    const fiveDaysBeforeEnd = new Date('2026-08-14T19:59:00Z');
    const tenDaysBeforeEnd = new Date('2026-08-09T19:59:00Z');

    expect(
      getCountdownUrgency(startAt, endAt, 'ongoing', twelveHoursBeforeEnd)
    ).toBe('critical');
    expect(
      getCountdownUrgency(startAt, endAt, 'ongoing', fiveDaysBeforeEnd)
    ).toBe('warning');
    expect(
      getCountdownUrgency(startAt, endAt, 'ongoing', tenDaysBeforeEnd)
    ).toBe('normal');
  });

  it('computeCountdownMetrics：datetime 精度可精確計算小時與分鐘，並計算已進行天數', () => {
    // 台北時間 2026-08-19 22:29（距離 08-20 03:59 剩餘 5 小時 30 分；距離 08-01 已進行 18 天）
    const now = new Date('2026-08-19T14:29:00Z');
    const metrics = computeCountdownMetrics(startAt, endAt, 'ongoing', now);

    expect(metrics.status).toBe('ongoing');
    expect(metrics.urgency).toBe('critical');
    expect(metrics.isEndingSoon).toBe(true);
    expect(metrics.isStartingSoon).toBe(false);
    expect(metrics.elapsedDays).toBe(18);
    expect(formatElapsedDaysText(metrics.elapsedDays)).toBe('已進行 18 天');
    expect(metrics.timeUntilEndText).toBe('剩餘 5 小時 30 分結束');
    expect(metrics.timeUntilStartText).toBeNull();
  });

  it('computeCountdownMetrics：尚未開始時計算距開始剩餘時間並標記即將開始', () => {
    // 台北時間 2026-07-30 11:00（距離 08-01 11:00 剩餘 2 天）
    const now = new Date('2026-07-30T03:00:00Z');
    const metrics = computeCountdownMetrics(startAt, endAt, 'confirmed', now);

    expect(metrics.status).toBe('upcoming');
    expect(metrics.isStartingSoon).toBe(true);
    expect(metrics.elapsedDays).toBeNull();
    expect(metrics.timeUntilStartText).toBe('剩餘 2 天開始');
    expect(metrics.primaryText).toBe('剩餘 2 天開始');
  });

  it('computeCountdownMetrics：date 精度以該時區當天邊界計算，unknown 絕不產生假倒數', () => {
    const dateStart: EventDatePoint = {
      date: '2026-08-10',
      time: null,
      timezone: 'Asia/Taipei',
      precision: 'date',
    };
    const dateEnd: EventDatePoint = {
      date: '2026-08-15',
      time: null,
      timezone: 'Asia/Taipei',
      precision: 'date',
    };
    const now = new Date('2026-08-12T04:00:00Z'); // 台北 08-12 12:00
    const dateMetrics = computeCountdownMetrics(
      dateStart,
      dateEnd,
      'ongoing',
      now
    );

    expect(dateMetrics.status).toBe('ongoing');
    expect(dateMetrics.elapsedDays).toBe(2);
    expect(dateMetrics.primaryText).toBe('3 天後結束');

    const unknown = createUnknownDatePoint('Asia/Taipei');
    const unknownMetrics = computeCountdownMetrics(unknown, unknown, 'tba', now);
    expect(unknownMetrics.status).toBe('tba');
    expect(unknownMetrics.primaryText).toBe('尚未公布');
    expect(unknownMetrics.elapsedDays).toBeNull();
    expect(unknownMetrics.remainingStartMs).toBeNull();
    expect(unknownMetrics.remainingEndMs).toBeNull();
  });
});

describe('dateUtils - 格式化、月曆與週曆工具及三大分類分組', () => {
  it('未知時間格式化必為「尚未公布」且倒數文字不含 NaN', () => {
    const unknown = createUnknownDatePoint('Asia/Taipei');

    expect(formatDatePoint(unknown)).toBe('尚未公布');
    expect(formatEventDateRange(unknown, unknown)).toBe('尚未公布');

    const countdown = formatEventCountdownText(unknown, unknown, 'tba');
    expect(countdown).toBe('尚未公布');
    expect(countdown).not.toContain('NaN');
  });

  it('能正確格式化日期與時分並附加時區代號', () => {
    const point: EventDatePoint = {
      date: '2026-11-25',
      time: '03:59',
      timezone: 'Asia/Taipei',
      precision: 'datetime',
    };

    expect(formatDatePoint(point)).toBe('2026/11/25 03:59');
    expect(formatDatePoint(point, { includeTimezone: true })).toBe(
      '2026/11/25 03:59 (UTC+8)'
    );
  });

  it('僅部分日期未知時，範圍字串應明確標示尚未公布且不出現 NaN', () => {
    const startAt: EventDatePoint = {
      date: '2026-12-01',
      time: null,
      timezone: 'Asia/Taipei',
      precision: 'date',
    };
    const endAt = createUnknownDatePoint('Asia/Taipei');

    const range = formatEventDateRange(startAt, endAt);
    expect(range).toBe('2026/12/01 ～ 尚未公布');
    expect(range).not.toContain('NaN');
  });

  it('能產生月曆與週曆格線，且單邊日期只標示該日不偽造跨日', () => {
    const grid = buildMonthCalendarGrid(2026, 10);
    expect(grid.length === 35 || grid.length === 42).toBe(true);
    expect(grid.filter((c) => c.inCurrentMonth)).toHaveLength(30);

    // 2026-11-21 是週六，該週應從週日 2026-11-15 到週六 2026-11-21
    const weekCells = buildWeekCalendarCells('2026-11-21');
    expect(weekCells).toHaveLength(7);
    expect(weekCells[0].dateStr).toBe('2026-11-15');
    expect(weekCells[6].dateStr).toBe('2026-11-21');
    expect(shiftDateString('2026-11-28', 5)).toBe('2026-12-03');

    const startOnly: EventDatePoint = {
      date: '2026-11-15',
      time: null,
      timezone: 'Asia/Taipei',
      precision: 'date',
    };
    const unknownEnd = createUnknownDatePoint('Asia/Taipei');
    expect(isEventActiveOnDate(startOnly, unknownEnd, '2026-11-15')).toBe(true);
    expect(isEventActiveOnDate(startOnly, unknownEnd, '2026-11-16')).toBe(false);

    expect(
      isEventOverlappingDateRange(
        { date: '2026-11-10', time: null, timezone: 'Asia/Taipei', precision: 'date' },
        { date: '2026-11-20', time: null, timezone: 'Asia/Taipei', precision: 'date' },
        '2026-11-01',
        '2026-11-30'
      )
    ).toBe(true);
  });

  it('能正確將細分活動類型歸類為「卡池／活動／高難挑戰」三大分組', () => {
    expect(getEventCategoryGroup('character_banner')).toBe('banner');
    expect(getEventCategoryGroup('weapon_banner')).toBe('banner');
    expect(getEventCategoryGroup('rerun_banner')).toBe('banner');
    expect(getEventCategoryGroup('high_difficulty_challenge')).toBe('challenge');
    expect(getEventCategoryGroup('limited_event')).toBe('event');
    expect(getEventCategoryGroup('limited_quest')).toBe('event');
    expect(getEventCategoryGroup('version_update')).toBe('event');
  });
});