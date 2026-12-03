import { describe, expect, it } from 'vitest';
import { computeAnalyticsOverview } from '../../src/core/analytics';
import { createUnknownDatePoint } from '../../src/core/dateUtils';
import {
  DEFAULT_SHARED_FILTER,
  enrichEvents,
  filterAndSortEvents,
} from '../../src/core/eventLogic';
import type { Game, GameEvent } from '../../src/core/types';

function makeGame(id: string, name: string, color: string): Game {
  return {
    id,
    name,
    iconOrCover: '🎮',
    color,
    region: '亞服',
    timezone: 'Asia/Taipei',
    currentVersion: '1.0',
    versionReleaseDate: '2026-11-01',
    isActive: true,
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
  };
}

function makeEvent(partial: Partial<GameEvent> & Pick<GameEvent, 'id' | 'gameId' | 'name' | 'type' | 'startAt' | 'endAt'>): GameEvent {
  return {
    versionId: null,
    status: 'ongoing',
    officialUrl: null,
    sourceType: 'manual',
    sourceLogId: null,
    isManuallyEdited: false,
    notes: '',
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
    ...partial,
  };
}

describe('analytics - 重疊分析、高峰日與同日截止計算', () => {
  // 基準時間：台北 2026-11-20 12:00 (04:00 UTC)
  const now = new Date('2026-11-20T04:00:00Z');
  const gameA = makeGame('g1', '星鐵', '#8294F5');
  const gameB = makeGame('g2', '鳴潮', '#55B9CC');

  const events: GameEvent[] = [
    // e1：11/15 ~ 11/25（進行中，將在 11/25 結束）
    makeEvent({
      id: 'e1',
      gameId: 'g1',
      name: '雙倍素材掉落',
      type: 'limited_event',
      startAt: { date: '2026-11-15', time: '04:00', timezone: 'Asia/Taipei', precision: 'datetime' },
      endAt: { date: '2026-11-25', time: '03:59', timezone: 'Asia/Taipei', precision: 'datetime' },
    }),
    // e2：11/18 ~ 11/25（不同遊戲但同名活動，獨立計算；同樣在 11/25 結束）
    makeEvent({
      id: 'e2',
      gameId: 'g2',
      name: '雙倍素材掉落',
      type: 'limited_event',
      startAt: { date: '2026-11-18', time: '04:00', timezone: 'Asia/Taipei', precision: 'datetime' },
      endAt: { date: '2026-11-25', time: '03:59', timezone: 'Asia/Taipei', precision: 'datetime' },
    }),
    // e3：11/22 ~ 11/24（未來 7 天即將開始，並在 11/22~24 造成 3 活動同時重疊高峰）
    makeEvent({
      id: 'e3',
      gameId: 'g1',
      name: '限定角色卡池',
      type: 'character_banner',
      startAt: { date: '2026-11-22', time: '11:00', timezone: 'Asia/Taipei', precision: 'datetime' },
      endAt: { date: '2026-11-24', time: '11:59', timezone: 'Asia/Taipei', precision: 'datetime' },
    }),
    // e4：日期未知（絕不可計入每日併發或同日截止高峰）
    makeEvent({
      id: 'e4',
      gameId: 'g2',
      name: '下版本前瞻活動',
      type: 'version_update',
      startAt: createUnknownDatePoint('Asia/Taipei'),
      endAt: createUnknownDatePoint('Asia/Taipei'),
      status: 'tba',
    }),
    // e5：已結束活動
    makeEvent({
      id: 'e5',
      gameId: 'g1',
      name: '上期高難挑戰',
      type: 'high_difficulty_challenge',
      startAt: { date: '2026-11-01', time: null, timezone: 'Asia/Taipei', precision: 'date' },
      endAt: { date: '2026-11-10', time: null, timezone: 'Asia/Taipei', precision: 'date' },
      status: 'ended',
    }),
  ];

  const enriched = enrichEvents(events, [gameA, gameB], [], now);
  const overview = computeAnalyticsOverview([gameA, gameB], enriched, now, 'Asia/Taipei');

  it('正確計算目前同時進行中活動數與未來 30 天每日分布長度', () => {
    expect(overview.currentConcurrentOngoing).toBe(2); // e1, e2
    expect(overview.daily30Days).toHaveLength(30);
    expect(overview.daily30Days[0].dateStr).toBe('2026-11-20');
    expect(overview.daily30Days[29].dateStr).toBe('2026-12-19');
  });

  it('正確標出未來 30 天同時進行活動最多的高峰日（11/22 ~ 11/24 共 3 筆）', () => {
    expect(overview.peakOverlapMaxCount).toBe(3);
    expect(overview.peakOverlapDays.map((d) => d.dateStr)).toEqual([
      '2026-11-22',
      '2026-11-23',
      '2026-11-24',
    ]);
  });

  it('正確找出多個活動同一天結束的高峰截止日（11/25 同日 2 筆截止）', () => {
    expect(overview.multiDeadlineDays).toHaveLength(1);
    expect(overview.multiDeadlineDays[0].dateStr).toBe('2026-11-25');
    expect(overview.multiDeadlineDays[0].endingCount).toBe(2);
  });

  it('正確計算未來 7 天即將開始、未來 7 天即將結束與各遊戲統計比較', () => {
    expect(overview.upcoming7Days.map((i) => i.event.id)).toEqual(['e3']);
    expect(overview.ending7Days.map((i) => i.event.id)).toEqual(['e1', 'e2']);

    const g1Stat = overview.gameComparisons.find((g) => g.gameId === 'g1');
    const g2Stat = overview.gameComparisons.find((g) => g.gameId === 'g2');
    expect(g1Stat?.totalCount).toBe(3);
    expect(g1Stat?.endedCount).toBe(1);
    expect(g2Stat?.totalCount).toBe(2);
    expect(g2Stat?.unknownCount).toBe(1);
  });

  it('日期未知活動不汙染未來 30 天時間軸與日期篩選', () => {
    expect(overview.timeline30DaysEvents.map((i) => i.event.id)).not.toContain('e4');

    const unknownOnly = filterAndSortEvents(
      enriched,
      { ...DEFAULT_SHARED_FILTER, datePreset: 'unknown' },
      now,
      'Asia/Taipei'
    );
    expect(unknownOnly.map((i) => i.event.id)).toEqual(['e4']);

    const todayOnly = filterAndSortEvents(
      enriched,
      { ...DEFAULT_SHARED_FILTER, datePreset: 'today' },
      now,
      'Asia/Taipei'
    );
    expect(todayOnly.map((i) => i.event.id).sort()).toEqual(['e1', 'e2']);
  });
});