import { describe, expect, it } from 'vitest';
import { computeAnalyticsOverview } from '../../src/core/analytics';
import { getGameShortLabel } from '../../src/core/constants';
import {
  buildNextCycleEventInput,
  formatDatePointWithLocal,
  formatEventDateRangeWithLocal,
  shiftEventDatePoint,
} from '../../src/core/dateUtils';
import {
  computeDashboardStats,
  DEFAULT_SHARED_FILTER,
  enrichEvents,
  filterAndSortEvents,
} from '../../src/core/eventLogic';
import type { EventDatePoint, Game, GameEvent } from '../../src/core/types';

function createGameFixture(overrides: Partial<Game> = {}): Game {
  return {
    id: 'game_1',
    name: '崩壞：星穹鐵道',
    iconOrCover: '🚂',
    color: '#8294F5',
    region: '亞服',
    timezone: 'Asia/Taipei',
    currentVersion: '3.2',
    versionReleaseDate: '2026-11-20',
    isActive: true,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    ...overrides,
  };
}

function createEventFixture(overrides: Partial<GameEvent> = {}): GameEvent {
  return {
    id: 'ev_1',
    gameId: 'game_1',
    versionId: null,
    name: '混沌回憶：星穹試煉',
    type: 'high_difficulty_challenge',
    startAt: {
      date: '2026-11-20',
      time: '04:00',
      timezone: 'Asia/Taipei',
      precision: 'datetime',
    },
    endAt: {
      date: '2026-11-27',
      time: '03:59',
      timezone: 'Asia/Taipei',
      precision: 'datetime',
    },
    status: 'ongoing',
    officialUrl: null,
    sourceType: 'manual',
    sourceLogId: null,
    isManuallyEdited: false,
    notes: '',
    createdAt: '2026-11-20T00:00:00.000Z',
    updatedAt: '2026-11-20T00:00:00.000Z',
    ...overrides,
  };
}

describe('第 3.5 階段核心邏輯驗證', () => {
  const now = new Date('2026-11-26T10:00:00+08:00');

  describe('跨時區自動換算玩家本地時間', () => {
    it('日服時間 (Asia/Tokyo 03:59) 換算為台灣本地時間 (Asia/Taipei) 應顯示 02:59 並保留原時區提示', () => {
      const jpEnd: EventDatePoint = {
        date: '2026-12-01',
        time: '03:59',
        timezone: 'Asia/Tokyo',
        precision: 'datetime',
      };

      const display = formatDatePointWithLocal(jpEnd, 'Asia/Taipei');

      expect(display.isConverted).toBe(true);
      expect(display.primaryText).toBe('2026/12/01 02:59 (台灣時間)');
      expect(display.localLabel).toBe('台灣時間 02:59');
      expect(display.originalText).toBe('2026/12/01 03:59 (UTC+9)');
    });

    it('跨午夜時差換算應正確退回前一日日期', () => {
      const jpMidnight: EventDatePoint = {
        date: '2026-12-01',
        time: '00:30',
        timezone: 'Asia/Tokyo',
        precision: 'datetime',
      };

      const display = formatDatePointWithLocal(jpMidnight, 'Asia/Taipei');

      expect(display.isConverted).toBe(true);
      expect(display.primaryText).toBe('2026/11/30 23:30 (台灣時間)');
      expect(display.localLabel).toBe('台灣時間 11/30 23:30');
    });

    it('相同時區或僅日期／未知精度不應觸發重複換算', () => {
      const sameTzPoint: EventDatePoint = {
        date: '2026-12-01',
        time: '12:00',
        timezone: 'Asia/Taipei',
        precision: 'datetime',
      };
      const dateOnlyPoint: EventDatePoint = {
        date: '2026-12-01',
        time: null,
        timezone: 'Asia/Tokyo',
        precision: 'date',
      };

      expect(
        formatDatePointWithLocal(sameTzPoint, 'Asia/Taipei').isConverted
      ).toBe(false);
      expect(
        formatDatePointWithLocal(dateOnlyPoint, 'Asia/Taipei').isConverted
      ).toBe(false);
    });

    it('活動起訖區間跨時區應一次換算起訖時間並附上原伺服器區間', () => {
      const startAt: EventDatePoint = {
        date: '2026-12-01',
        time: '12:00',
        timezone: 'Asia/Tokyo',
        precision: 'datetime',
      };
      const endAt: EventDatePoint = {
        date: '2026-12-15',
        time: '03:59',
        timezone: 'Asia/Tokyo',
        precision: 'datetime',
      };

      const range = formatEventDateRangeWithLocal(startAt, endAt, 'Asia/Taipei');
      expect(range.isConverted).toBe(true);
      expect(range.primaryText).toBe(
        '2026/12/01 11:00 ～ 2026/12/15 02:59 (台灣時間)'
      );
      expect(range.originalText).toBe(
        '2026/12/01 12:00 ～ 2026/12/15 03:59 (UTC+9)'
      );
    });
  });

  describe('遊戲簡稱標籤與週期活動平移', () => {
    it('getGameShortLabel 能產出精簡醒目的遊戲簡稱', () => {
      expect(getGameShortLabel('鳴潮')).toBe('鳴潮');
      expect(getGameShortLabel('崩壞：星穹鐵道')).toBe('星鐵');
      expect(getGameShortLabel('明日方舟')).toBe('方舟');
      expect(getGameShortLabel('塵白禁域')).toBe('塵白');
    });

    it('buildNextCycleEventInput 能正確平移起訖日期並將個人進度重設為 todo', () => {
      const doneEvent = createEventFixture({
        userProgress: 'done',
      });

      const nextCycle = buildNextCycleEventInput(doneEvent, 14, now);
      expect(nextCycle.startAt.date).toBe('2026-12-04');
      expect(nextCycle.startAt.time).toBe('04:00');
      expect(nextCycle.endAt.date).toBe('2026-12-11');
      expect(nextCycle.endAt.time).toBe('03:59');
      expect(nextCycle.userProgress).toBe('todo');
      expect(nextCycle.isManuallyEdited).toBe(false);
    });

    it('shiftEventDatePoint 面對未知日期應維持 unknown 不產生假日期', () => {
      const unknownPoint: EventDatePoint = {
        date: null,
        time: null,
        timezone: 'Asia/Taipei',
        precision: 'unknown',
      };
      expect(shiftEventDatePoint(unknownPoint, 28)).toEqual(unknownPoint);
    });
  });

  describe('個人進度狀態（已清完／已跳過）降噪與篩選', () => {
    it('未填寫 userProgress 的舊資料應預設為 todo，標記 done／skipped 後應解除紅黃警示', () => {
      const game = createGameFixture();
      // 距離 2026-11-26 10:00 僅剩約 18 小時 -> 原為 critical 紅色警示
      const todoEv = createEventFixture({ id: 'ev_todo' });
      const doneEv = createEventFixture({ id: 'ev_done', userProgress: 'done' });
      const skippedEv = createEventFixture({
        id: 'ev_skipped',
        userProgress: 'skipped',
      });

      const enriched = enrichEvents([todoEv, doneEv, skippedEv], [game], [], now);
      const todoItem = enriched.find((i) => i.event.id === 'ev_todo')!;
      const doneItem = enriched.find((i) => i.event.id === 'ev_done')!;
      const skippedItem = enriched.find((i) => i.event.id === 'ev_skipped')!;

      expect(todoItem.userProgress).toBe('todo');
      expect(todoItem.countdownUrgency).toBe('critical');
      expect(todoItem.isEndingSoon).toBe(true);

      expect(doneItem.userProgress).toBe('done');
      expect(doneItem.isCompletedOrSkipped).toBe(true);
      expect(doneItem.countdownUrgency).toBe('ended');
      expect(doneItem.countdown.urgency).toBe('ended');
      expect(doneItem.isEndingSoon).toBe(false);

      expect(skippedItem.userProgress).toBe('skipped');
      expect(skippedItem.isCompletedOrSkipped).toBe(true);
      expect(skippedItem.countdownUrgency).toBe('ended');
      expect(skippedItem.isEndingSoon).toBe(false);

      const stats = computeDashboardStats([game], enriched);
      expect(stats.ongoingCount).toBe(1);
      expect(stats.endingSoonCount).toBe(1);
      expect(stats.completedOrSkippedCount).toBe(2);
    });

    it('開啟 hideCompletedOrSkipped 時應濾除已清完與已跳過活動', () => {
      const game = createGameFixture();
      const events = [
        createEventFixture({ id: 'ev_todo', userProgress: 'todo' }),
        createEventFixture({ id: 'ev_done', userProgress: 'done' }),
        createEventFixture({ id: 'ev_skip', userProgress: 'skipped' }),
      ];
      const enriched = enrichEvents(events, [game], [], now);

      const visible = filterAndSortEvents(
        enriched,
        { ...DEFAULT_SHARED_FILTER, hideCompletedOrSkipped: true },
        now
      );

      expect(visible.map((i) => i.event.id)).toEqual(['ev_todo']);
    });
  });

  describe('真實肝度分析（排除卡池與已完成項目）', () => {
    it('啟用 excludeBanners 與 excludeCompletedOrSkipped 時只統計尚未清完的非卡池活動', () => {
      const game = createGameFixture();
      const events: GameEvent[] = [
        // 1. 進行中未清完的高難挑戰（應計入）
        createEventFixture({
          id: 'ev_challenge_todo',
          name: '混沌回憶',
          type: 'high_difficulty_challenge',
          userProgress: 'todo',
        }),
        // 2. 進行中但已清完的限時活動（應被排除）
        createEventFixture({
          id: 'ev_limited_done',
          name: '冬日活動',
          type: 'limited_event',
          userProgress: 'done',
        }),
        // 3. 進行中的角色卡池（應被排除）
        createEventFixture({
          id: 'ev_banner',
          name: '限定角色卡池',
          type: 'character_banner',
          userProgress: 'todo',
        }),
      ];

      const enriched = enrichEvents(events, [game], [], now);

      // 不排除（向後相容）
      const allOverview = computeAnalyticsOverview(
        [game],
        enriched,
        now,
        'Asia/Taipei'
      );
      expect(allOverview.currentConcurrentOngoing).toBe(3);
      expect(allOverview.multiDeadlineDays).toHaveLength(1);
      expect(allOverview.excludedBannerCount).toBe(0);
      expect(allOverview.excludedCompletedCount).toBe(0);

      // 同時排除卡池 + 已清完／跳過
      const grindOverview = computeAnalyticsOverview(
        [game],
        enriched,
        now,
        'Asia/Taipei',
        { excludeBanners: true, excludeCompletedOrSkipped: true }
      );
      expect(grindOverview.currentConcurrentOngoing).toBe(1);
      expect(grindOverview.peakOverlapMaxCount).toBe(1);
      expect(grindOverview.multiDeadlineDays).toHaveLength(0);
      expect(grindOverview.excludedBannerCount).toBe(1);
      expect(grindOverview.excludedCompletedCount).toBe(1);
      expect(grindOverview.timeline30DaysEvents.map((i) => i.event.id)).toEqual([
        'ev_challenge_todo',
      ]);
    });
  });
});