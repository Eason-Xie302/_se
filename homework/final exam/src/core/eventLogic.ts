import { DEFAULT_TIMEZONE, getEventCategoryGroup } from './constants';
import {
  computeCountdownMetrics,
  getTodayDateString,
  hasUnknownEventDate,
  isEventActiveOnDate,
  isEventOverlappingDateRange,
  shiftDateString,
  toEpochMs,
} from './dateUtils';
import type {
  DashboardStats,
  EnrichedGameEvent,
  Game,
  GameEvent,
  GameVersion,
  SharedFilterState,
  UserEventProgress,
} from './types';

/**
 * 預設共用篩選條件（供 FilterContext 初始化與重設使用）
 */
export const DEFAULT_SHARED_FILTER: SharedFilterState = {
  searchQuery: '',
  selectedGameIds: null,
  categoryGroup: 'all',
  selectedTypes: [],
  selectedStatuses: [],
  datePreset: 'all',
  customStartDate: null,
  customEndDate: null,
  hideCompletedOrSkipped: false,
  sortBy: 'end_asc',
};

/**
 * 取得正規化後的玩家個人進度（向下相容未含此欄位的既有 IndexedDB 資料）
 */
export function getNormalizedUserProgress(
  event: Pick<GameEvent, 'userProgress'>
): UserEventProgress {
  if (event.userProgress === 'done' || event.userProgress === 'skipped') {
    return event.userProgress;
  }
  return 'todo';
}

/**
 * 將原始活動清單結合遊戲資訊、版本資訊、三大分組、玩家進度與精準倒數指標
 * - 已標記 done / skipped 的活動不再亮紅字或黃字倒數警告，urgency 降為 'ended' 且 isEndingSoon 設為 false
 */
export function enrichEvents(
  events: GameEvent[],
  games: Game[],
  versions: GameVersion[] = [],
  now: Date = new Date()
): EnrichedGameEvent[] {
  const gameMap = new Map<string, Game>();
  for (const game of games) {
    gameMap.set(game.id, game);
  }

  const versionMap = new Map<string, GameVersion>();
  for (const version of versions) {
    versionMap.set(version.id, version);
  }

  return events.map((event) => {
    const userProgress = getNormalizedUserProgress(event);
    const isCompletedOrSkipped = userProgress !== 'todo';
    const rawCountdown = computeCountdownMetrics(
      event.startAt,
      event.endAt,
      event.status,
      now
    );

    const countdown = isCompletedOrSkipped
      ? {
          ...rawCountdown,
          urgency: 'ended' as const,
          isEndingSoon: false,
        }
      : rawCountdown;

    return {
      event,
      game: gameMap.get(event.gameId),
      version: event.versionId ? versionMap.get(event.versionId) : undefined,
      categoryGroup: getEventCategoryGroup(event.type),
      effectiveStatus: countdown.status,
      countdownUrgency: countdown.urgency,
      countdown,
      userProgress,
      isCompletedOrSkipped,
      startTimestamp: toEpochMs(event.startAt, 'start'),
      endTimestamp: toEpochMs(event.endAt, 'end'),
      hasUnknownDate: hasUnknownEventDate(event.startAt, event.endAt),
      isEndingSoon: countdown.isEndingSoon,
      isStartingSoon: countdown.isStartingSoon,
    };
  });
}

/**
 * 檢查單一活動是否符合「非日期類」篩選條件（遊戲、分類、類型、狀態、個人進度、關鍵字）
 */
export function matchesCoreFilters(
  item: EnrichedGameEvent,
  filter: SharedFilterState
): boolean {
  // 1. 遊戲篩選（null 代表預設顯示所有啟用中遊戲）
  if (filter.selectedGameIds !== null) {
    if (!filter.selectedGameIds.includes(item.event.gameId)) {
      return false;
    }
  } else if (item.game && !item.game.isActive) {
    return false;
  }

  // 2. 隱藏已清完／已跳過
  if (filter.hideCompletedOrSkipped && item.isCompletedOrSkipped) {
    return false;
  }

  // 3. 三大分組（卡池 / 活動 / 高難挑戰）
  if (
    filter.categoryGroup !== 'all' &&
    item.categoryGroup !== filter.categoryGroup
  ) {
    return false;
  }

  // 4. 活動類型多選
  if (
    filter.selectedTypes.length > 0 &&
    !filter.selectedTypes.includes(item.event.type)
  ) {
    return false;
  }

  // 5. 活動狀態多選
  if (
    filter.selectedStatuses.length > 0 &&
    !filter.selectedStatuses.includes(item.effectiveStatus)
  ) {
    return false;
  }

  // 6. 關鍵字搜尋（活動名稱、備註、遊戲名稱、所屬版本名稱）
  const query = filter.searchQuery.trim().toLowerCase();
  if (query.length > 0) {
    const nameMatch = item.event.name.toLowerCase().includes(query);
    const notesMatch = item.event.notes.toLowerCase().includes(query);
    const gameNameMatch =
      item.game?.name.toLowerCase().includes(query) ?? false;
    const versionMatch =
      item.version?.name.toLowerCase().includes(query) ?? false;
    if (!nameMatch && !notesMatch && !gameNameMatch && !versionMatch) {
      return false;
    }
  }

  return true;
}

/**
 * 檢查單一活動是否符合篩選欄的「日期篩選」條件
 */
export function matchesDatePresetFilter(
  item: EnrichedGameEvent,
  filter: SharedFilterState,
  now: Date = new Date(),
  timeZone: string = DEFAULT_TIMEZONE
): boolean {
  const { startAt, endAt } = item.event;

  if (filter.datePreset === 'all') {
    return true;
  }

  if (filter.datePreset === 'unknown') {
    return item.hasUnknownDate;
  }

  const todayStr = getTodayDateString(now, timeZone);

  if (filter.datePreset === 'today') {
    return isEventActiveOnDate(startAt, endAt, todayStr);
  }

  if (filter.datePreset === 'next_7_days') {
    const end7 = shiftDateString(todayStr, 7);
    return isEventOverlappingDateRange(startAt, endAt, todayStr, end7);
  }

  if (filter.datePreset === 'next_30_days') {
    const end30 = shiftDateString(todayStr, 30);
    return isEventOverlappingDateRange(startAt, endAt, todayStr, end30);
  }

  // 自訂日期區間
  if (filter.datePreset === 'custom') {
    const start = filter.customStartDate?.trim() || null;
    const end = filter.customEndDate?.trim() || null;

    if (!start && !end) {
      return true;
    }

    const evStart = startAt.precision !== 'unknown' ? startAt.date : null;
    const evEnd = endAt.precision !== 'unknown' ? endAt.date : null;
    if (!evStart && !evEnd) {
      return false;
    }

    const effectiveStart = evStart ?? evEnd!;
    const effectiveEnd = evEnd ?? evStart!;

    if (start && end) {
      const rangeStart = start <= end ? start : end;
      const rangeEnd = start <= end ? end : start;
      return effectiveStart <= rangeEnd && effectiveEnd >= rangeStart;
    }
    if (start) {
      return effectiveEnd >= start;
    }
    return effectiveStart <= end!;
  }

  return true;
}

/**
 * 複合套用所有篩選條件與排序規則（供「活動列表」與「活動日曆」共用）
 */
export function filterAndSortEvents(
  enrichedEvents: EnrichedGameEvent[],
  filter: SharedFilterState,
  now: Date = new Date(),
  timeZone: string = DEFAULT_TIMEZONE
): EnrichedGameEvent[] {
  const filtered = enrichedEvents.filter(
    (item) =>
      matchesCoreFilters(item, filter) &&
      matchesDatePresetFilter(item, filter, now, timeZone)
  );

  return [...filtered].sort((a, b) =>
    compareEnrichedEvents(a, b, filter.sortBy)
  );
}

/**
 * 判斷目前是否有啟用任何篩選條件（用於決定是否顯示「重設篩選」鈕）
 */
export function hasActiveSharedFilter(filter: SharedFilterState): boolean {
  return (
    filter.searchQuery.trim() !== '' ||
    filter.selectedGameIds !== null ||
    filter.categoryGroup !== 'all' ||
    filter.selectedTypes.length > 0 ||
    filter.selectedStatuses.length > 0 ||
    filter.datePreset !== 'all' ||
    filter.customStartDate !== null ||
    filter.customEndDate !== null ||
    filter.hideCompletedOrSkipped
  );
}

function compareEnrichedEvents(
  a: EnrichedGameEvent,
  b: EnrichedGameEvent,
  sortBy: SharedFilterState['sortBy']
): number {
  switch (sortBy) {
    case 'end_asc': {
      const aInactive =
        a.effectiveStatus === 'ended' || a.isCompletedOrSkipped ? 1 : 0;
      const bInactive =
        b.effectiveStatus === 'ended' || b.isCompletedOrSkipped ? 1 : 0;
      if (aInactive !== bInactive) return aInactive - bInactive;

      if (a.endTimestamp !== null && b.endTimestamp !== null) {
        return a.endTimestamp - b.endTimestamp;
      }
      if (a.endTimestamp !== null) return -1;
      if (b.endTimestamp !== null) return 1;
      return b.event.updatedAt.localeCompare(a.event.updatedAt);
    }

    case 'start_asc': {
      if (a.startTimestamp !== null && b.startTimestamp !== null) {
        return a.startTimestamp - b.startTimestamp;
      }
      if (a.startTimestamp !== null) return -1;
      if (b.startTimestamp !== null) return 1;
      return b.event.updatedAt.localeCompare(a.event.updatedAt);
    }

    case 'start_desc': {
      if (a.startTimestamp !== null && b.startTimestamp !== null) {
        return b.startTimestamp - a.startTimestamp;
      }
      if (a.startTimestamp !== null) return -1;
      if (b.startTimestamp !== null) return 1;
      return b.event.updatedAt.localeCompare(a.event.updatedAt);
    }

    case 'updated_desc':
      return b.event.updatedAt.localeCompare(a.event.updatedAt);

    case 'name_asc':
      return a.event.name.localeCompare(b.event.name, 'zh-Hant');

    default:
      return 0;
  }
}

/**
 * 即時計算首頁總覽所有統計指標
 * - 已標記「已清完 / 已跳過」的活動不再計入進行中與 72 小時內結束警示，另以 completedOrSkippedCount 呈現
 */
export function computeDashboardStats(
  games: Game[],
  enrichedEvents: EnrichedGameEvent[]
): DashboardStats {
  let ongoingCount = 0;
  let upcomingCount = 0;
  let endingSoonCount = 0;
  let unknownDateCount = 0;
  let endedCount = 0;
  let completedOrSkippedCount = 0;

  for (const item of enrichedEvents) {
    if (item.isCompletedOrSkipped) {
      completedOrSkippedCount += 1;
    }

    if (item.effectiveStatus === 'ongoing' && !item.isCompletedOrSkipped) {
      ongoingCount += 1;
    } else if (
      item.effectiveStatus === 'upcoming' ||
      item.effectiveStatus === 'confirmed'
    ) {
      upcomingCount += 1;
    } else if (item.effectiveStatus === 'ended') {
      endedCount += 1;
    }

    if (item.isEndingSoon && !item.isCompletedOrSkipped) {
      endingSoonCount += 1;
    }

    if (item.hasUnknownDate) {
      unknownDateCount += 1;
    }
  }

  return {
    totalGames: games.length,
    activeGames: games.filter((g) => g.isActive).length,
    totalEvents: enrichedEvents.length,
    ongoingCount,
    upcomingCount,
    endingSoonCount,
    unknownDateCount,
    endedCount,
    completedOrSkippedCount,
  };
}

/**
 * 篩選遊戲清單（依名稱、伺服器地區、目前版本）
 */
export function filterGames(games: Game[], searchQuery: string): Game[] {
  const query = searchQuery.trim().toLowerCase();
  if (!query) {
    return [...games].sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }

  return games
    .filter((game) => {
      return (
        game.name.toLowerCase().includes(query) ||
        game.region.toLowerCase().includes(query) ||
        game.currentVersion.toLowerCase().includes(query)
      );
    })
    .sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
}