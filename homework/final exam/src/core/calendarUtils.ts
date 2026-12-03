import type { CalendarGridCell } from './dateUtils';
import type { EnrichedGameEvent } from './types';

/**
 * 單日或跨日區間的邊界型態：
 * - range: 開始與結束皆已知（完整區間）
 * - start_only: 僅有開始日（結束日未知，不偽造跨日）
 * - end_only: 僅有結束日（開始日未知，不偽造跨日）
 */
export type EventDateBoundaryType = 'range' | 'start_only' | 'end_only';

/**
 * 單一週列中，一段連續橫跨 1~7 天的活動長條
 */
export interface WeekEventSegment {
  item: EnrichedGameEvent;
  /** 本週起始欄（0 = 週日 ~ 6 = 週六） */
  startCol: number;
  /** 橫跨天數（1 ~ 7） */
  span: number;
  /** 垂直軌道層級（0 為最上層） */
  lane: number;
  /** 是否從上一週延續而來 */
  continuesBefore: boolean;
  /** 是否延續到下一週 */
  continuesAfter: boolean;
  /** 本活動是否就結束在這一週內 */
  endsInThisWeek: boolean;
  /** 區間或單邊日期標記 */
  boundaryType: EventDateBoundaryType;
}

/**
 * 單一週列的完整排版結果
 */
export interface WeekRowLayout {
  weekIndex: number;
  cells: CalendarGridCell[];
  visibleSegments: WeekEventSegment[];
  /** 每一天超出上限而被隱藏的活動數量（長度固定為 7） */
  hiddenCountByDay: number[];
  /** 每一天的總活動數量（長度固定為 7） */
  totalCountByDay: number[];
  /** 實際顯示的軌道層數 */
  visibleLaneCount: number;
}

/**
 * 將整月 35 或 42 格切成以「週（7 天）」為單位的跨日連續長條排版
 */
export function buildMonthWeekLayouts(
  calendarCells: CalendarGridCell[],
  datedEvents: EnrichedGameEvent[],
  maxVisibleLanes: number = 4
): WeekRowLayout[] {
  const weeks: WeekRowLayout[] = [];

  for (let offset = 0; offset < calendarCells.length; offset += 7) {
    const cells = calendarCells.slice(offset, offset + 7);
    if (cells.length < 7) break;

    weeks.push(
      buildSingleWeekLayout(
        offset / 7,
        cells,
        datedEvents,
        maxVisibleLanes
      )
    );
  }

  return weeks;
}

/**
 * 針對單一週（7 天）計算跨日連續長條排版（週曆與月曆共用）
 */
export function buildSingleWeekLayout(
  weekIndex: number,
  cells: CalendarGridCell[],
  datedEvents: EnrichedGameEvent[],
  maxVisibleLanes: number = 12
): WeekRowLayout {
  const weekStart = cells[0].dateStr;
  const weekEnd = cells[6].dateStr;

  interface RawSegment {
    item: EnrichedGameEvent;
    rawStart: string;
    rawEnd: string;
    startCol: number;
    span: number;
    continuesBefore: boolean;
    continuesAfter: boolean;
    endsInThisWeek: boolean;
    boundaryType: EventDateBoundaryType;
  }

  const rawSegments: RawSegment[] = [];

  for (const item of datedEvents) {
    const startDate =
      item.event.startAt.precision !== 'unknown'
        ? item.event.startAt.date
        : null;
    const endDate =
      item.event.endAt.precision !== 'unknown' ? item.event.endAt.date : null;

    if (!startDate && !endDate) continue;

    // 單邊日期絕不偽造另一端，僅標示於實際已知的該日
    const boundaryType: EventDateBoundaryType =
      startDate && endDate
        ? 'range'
        : startDate
          ? 'start_only'
          : 'end_only';

    const rawStart = startDate ?? endDate!;
    const rawEnd = endDate ?? startDate!;

    if (rawEnd < weekStart || rawStart > weekEnd) continue;

    const clampedStart = rawStart < weekStart ? weekStart : rawStart;
    const clampedEnd = rawEnd > weekEnd ? weekEnd : rawEnd;

    const startCol = cells.findIndex((c) => c.dateStr === clampedStart);
    const endCol = cells.findIndex((c) => c.dateStr === clampedEnd);
    if (startCol < 0 || endCol < 0 || endCol < startCol) continue;

    rawSegments.push({
      item,
      rawStart,
      rawEnd,
      startCol,
      span: endCol - startCol + 1,
      continuesBefore: rawStart < weekStart,
      continuesAfter: rawEnd > weekEnd,
      endsInThisWeek:
        endDate !== null && endDate >= weekStart && endDate <= weekEnd,
      boundaryType,
    });
  }

  // 排序規則：越早開始優先、跨距越長放越上層，並用原始起訖日穩定跨週順序
  rawSegments.sort((a, b) => {
    if (a.startCol !== b.startCol) return a.startCol - b.startCol;
    if (a.rawStart !== b.rawStart) return a.rawStart.localeCompare(b.rawStart);
    if (a.span !== b.span) return b.span - a.span;
    if (a.rawEnd !== b.rawEnd) return b.rawEnd.localeCompare(a.rawEnd);
    return a.item.event.name.localeCompare(b.item.event.name, 'zh-Hant');
  });

  // 貪婪軌道配置（Greedy Lane Packing）
  const occupiedLanes: boolean[][] = [];
  const placedSegments: WeekEventSegment[] = [];
  const totalCountByDay = [0, 0, 0, 0, 0, 0, 0];
  const hiddenCountByDay = [0, 0, 0, 0, 0, 0, 0];

  for (const seg of rawSegments) {
    let assignedLane = -1;

    for (let laneIdx = 0; laneIdx < occupiedLanes.length; laneIdx += 1) {
      let conflict = false;
      for (let col = seg.startCol; col < seg.startCol + seg.span; col += 1) {
        if (occupiedLanes[laneIdx][col]) {
          conflict = true;
          break;
        }
      }
      if (!conflict) {
        assignedLane = laneIdx;
        break;
      }
    }

    if (assignedLane === -1) {
      assignedLane = occupiedLanes.length;
      occupiedLanes.push([false, false, false, false, false, false, false]);
    }

    for (let col = seg.startCol; col < seg.startCol + seg.span; col += 1) {
      occupiedLanes[assignedLane][col] = true;
      totalCountByDay[col] += 1;
      if (assignedLane >= maxVisibleLanes) {
        hiddenCountByDay[col] += 1;
      }
    }

    placedSegments.push({
      item: seg.item,
      startCol: seg.startCol,
      span: seg.span,
      lane: assignedLane,
      continuesBefore: seg.continuesBefore,
      continuesAfter: seg.continuesAfter,
      endsInThisWeek: seg.endsInThisWeek,
      boundaryType: seg.boundaryType,
    });
  }

  const visibleSegments = placedSegments.filter(
    (s) => s.lane < maxVisibleLanes
  );
  const visibleLaneCount =
    visibleSegments.length === 0
      ? 0
      : Math.max(...visibleSegments.map((s) => s.lane)) + 1;

  return {
    weekIndex,
    cells,
    visibleSegments,
    hiddenCountByDay,
    totalCountByDay,
    visibleLaneCount,
  };
}