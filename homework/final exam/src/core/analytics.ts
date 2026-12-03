import { DEFAULT_TIMEZONE } from './constants';
import {
  getTodayDateString,
  isEventActiveOnDate,
  isEventOverlappingDateRange,
  shiftDateString,
} from './dateUtils';
import type {
  AnalyticsFilterOptions,
  AnalyticsOverview,
  DailyOverlapPoint,
  EnrichedGameEvent,
  Game,
  GameActivityComparison,
  GameCountdownGroup,
} from './types';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * 依據目前真實的遊戲與活動清單，即時計算「倒數與肝度重疊分析」所有指標。
 * - 不含假數據，完全由傳入資料純運算得出
 * - 雙邊日期未知（unknown）的活動不會計入每日重疊或同日截止高峰
 * - 不同遊戲即使活動名稱相同，也完全視為獨立活動計算
 * - 第 3.5 階段擴充：支援透過 options 排除卡池與已清完／已跳過活動（預設不排除以保持既有 API 向後相容）
 */
export function computeAnalyticsOverview(
  games: Game[],
  enrichedEvents: EnrichedGameEvent[],
  now: Date = new Date(),
  timeZone: string = DEFAULT_TIMEZONE,
  options: AnalyticsFilterOptions = {}
): AnalyticsOverview {
  const excludeBanners = Boolean(options.excludeBanners);
  const excludeCompletedOrSkipped = Boolean(options.excludeCompletedOrSkipped);

  let excludedBannerCount = 0;
  let excludedCompletedCount = 0;

  const targetEvents = enrichedEvents.filter((item) => {
    if (excludeBanners && item.categoryGroup === 'banner') {
      excludedBannerCount += 1;
      return false;
    }
    if (excludeCompletedOrSkipped && item.isCompletedOrSkipped) {
      excludedCompletedCount += 1;
      return false;
    }
    return true;
  });

  const todayStr = getTodayDateString(now, timeZone);
  const end30DateStr = shiftDateString(todayStr, 29);

  // 1. 目前同時進行中的活動總數
  const currentConcurrentOngoing = targetEvents.filter(
    (item) => item.effectiveStatus === 'ongoing'
  ).length;

  // 2. 未來 30 天（含今日，共 30 天）每日同時進行與截止分布
  const daily30Days: DailyOverlapPoint[] = [];
  let peakOverlapMaxCount = 0;

  for (let offset = 0; offset < 30; offset += 1) {
    const dateStr = shiftDateString(todayStr, offset);
    const shortLabel = `${dateStr.slice(5, 7)}/${dateStr.slice(8, 10)}`;

    const activeEvents: EnrichedGameEvent[] = [];
    const endingEvents: EnrichedGameEvent[] = [];
    let startingCount = 0;

    for (const item of targetEvents) {
      const { startAt, endAt } = item.event;

      if (isEventActiveOnDate(startAt, endAt, dateStr)) {
        activeEvents.push(item);
      }

      if (endAt.precision !== 'unknown' && endAt.date === dateStr) {
        endingEvents.push(item);
      }

      if (startAt.precision !== 'unknown' && startAt.date === dateStr) {
        startingCount += 1;
      }
    }

    if (activeEvents.length > peakOverlapMaxCount) {
      peakOverlapMaxCount = activeEvents.length;
    }

    daily30Days.push({
      dateStr,
      shortLabel,
      activeCount: activeEvents.length,
      endingCount: endingEvents.length,
      startingCount,
      endingEvents,
      activeEvents,
    });
  }

  // 3. 標出「同時進行活動最多」的日期（可能有多天並列）
  const peakOverlapDays =
    peakOverlapMaxCount > 0
      ? daily30Days.filter((d) => d.activeCount === peakOverlapMaxCount)
      : [];

  // 4. 標出「多個活動同一天結束（>= 2 筆）」的高峰截止日
  const multiDeadlineDays = daily30Days.filter((d) => d.endingCount >= 2);

  // 5. 各遊戲活動數量比較
  const gameComparisons: GameActivityComparison[] = games
    .map((game) => {
      const gameEvents = targetEvents.filter(
        (item) => item.event.gameId === game.id
      );

      let ongoingCount = 0;
      let upcomingCount = 0;
      let unknownCount = 0;
      let endedCount = 0;

      for (const item of gameEvents) {
        if (item.effectiveStatus === 'ongoing') ongoingCount += 1;
        else if (
          item.effectiveStatus === 'upcoming' ||
          item.effectiveStatus === 'confirmed'
        ) {
          upcomingCount += 1;
        } else if (item.effectiveStatus === 'ended') {
          endedCount += 1;
        }

        if (item.hasUnknownDate) {
          unknownCount += 1;
        }
      }

      return {
        gameId: game.id,
        gameName: game.name,
        color: game.color,
        totalCount: gameEvents.length,
        ongoingCount,
        upcomingCount,
        unknownCount,
        endedCount,
      };
    })
    .sort((a, b) => {
      if (b.totalCount !== a.totalCount) return b.totalCount - a.totalCount;
      return b.ongoingCount - a.ongoingCount;
    });

  // 6. 未來 30 天內有交集的活動（供時間軸檢視使用）
  const timeline30DaysEvents = targetEvents
    .filter((item) =>
      isEventOverlappingDateRange(
        item.event.startAt,
        item.event.endAt,
        todayStr,
        end30DateStr
      )
    )
    .sort((a, b) => {
      const aKey = a.event.startAt.date ?? a.event.endAt.date ?? '9999-99-99';
      const bKey = b.event.startAt.date ?? b.event.endAt.date ?? '9999-99-99';
      if (aKey !== bKey) return aKey.localeCompare(bKey);
      return (a.endTimestamp ?? Infinity) - (b.endTimestamp ?? Infinity);
    });

  // 7. 依遊戲分組的活動倒數一覽（進行中與急迫項目排在前面，已完成／已結束排最後）
  const countdownByGame: GameCountdownGroup[] = games
    .map((game) => {
      const items = targetEvents
        .filter((item) => item.event.gameId === game.id)
        .sort((a, b) => {
          const rank = (ev: EnrichedGameEvent): number => {
            if (ev.isCompletedOrSkipped) return 5;
            if (ev.countdownUrgency === 'critical') return 0;
            if (ev.isEndingSoon) return 1;
            if (ev.effectiveStatus === 'ongoing') return 2;
            if (
              ev.effectiveStatus === 'upcoming' ||
              ev.effectiveStatus === 'confirmed'
            ) {
              return 3;
            }
            if (ev.hasUnknownDate) return 4;
            return 6;
          };

          const rDiff = rank(a) - rank(b);
          if (rDiff !== 0) return rDiff;

          if (a.endTimestamp !== null && b.endTimestamp !== null) {
            return a.endTimestamp - b.endTimestamp;
          }
          if (a.startTimestamp !== null && b.startTimestamp !== null) {
            return a.startTimestamp - b.startTimestamp;
          }
          return b.event.updatedAt.localeCompare(a.event.updatedAt);
        });

      return {
        game,
        items,
        ongoingCount: items.filter((i) => i.effectiveStatus === 'ongoing')
          .length,
        endingSoonCount: items.filter((i) => i.isEndingSoon).length,
      };
    })
    .sort((a, b) => {
      if (b.endingSoonCount !== a.endingSoonCount) {
        return b.endingSoonCount - a.endingSoonCount;
      }
      if (b.ongoingCount !== a.ongoingCount) {
        return b.ongoingCount - a.ongoingCount;
      }
      return b.items.length - a.items.length;
    });

  // 8. 未來 7 天即將開始的活動
  const upcoming7Days = targetEvents
    .filter(
      (item) =>
        (item.effectiveStatus === 'upcoming' ||
          item.effectiveStatus === 'confirmed') &&
        item.countdown.remainingStartMs !== null &&
        item.countdown.remainingStartMs > 0 &&
        item.countdown.remainingStartMs <= SEVEN_DAYS_MS
    )
    .sort(
      (a, b) =>
        (a.countdown.remainingStartMs ?? Infinity) -
        (b.countdown.remainingStartMs ?? Infinity)
    );

  // 9. 未來 7 天即將結束的進行中活動
  const ending7Days = targetEvents
    .filter(
      (item) =>
        item.effectiveStatus === 'ongoing' &&
        item.countdown.remainingEndMs !== null &&
        item.countdown.remainingEndMs >= 0 &&
        item.countdown.remainingEndMs <= SEVEN_DAYS_MS
    )
    .sort(
      (a, b) =>
        (a.countdown.remainingEndMs ?? Infinity) -
        (b.countdown.remainingEndMs ?? Infinity)
    );

  return {
    currentConcurrentOngoing,
    daily30Days,
    peakOverlapDays,
    peakOverlapMaxCount,
    multiDeadlineDays,
    gameComparisons,
    timeline30DaysEvents,
    countdownByGame,
    upcoming7Days,
    ending7Days,
    activeOrStartingIn30DaysCount: timeline30DaysEvents.length,
    excludedBannerCount,
    excludedCompletedCount,
  };
}