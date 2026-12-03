import { useMemo, useState } from 'react';
import {
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  EyeOff,
  GanttChart,
  Globe,
  HelpCircle,
  History,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SkipForward,
  Sparkles,
  Swords,
  Ticket,
  X,
} from 'lucide-react';
import { useSharedFilter } from '../context/FilterContext';
import {
  buildMonthWeekLayouts,
  buildSingleWeekLayout,
  type EventDateBoundaryType,
} from '../core/calendarUtils';
import {
  DEFAULT_TIMEZONE,
  EVENT_CATEGORY_GROUP_LABELS,
  EVENT_CATEGORY_GROUP_OPTIONS,
  USER_PROGRESS_LABELS,
  getGameShortLabel,
} from '../core/constants';
import {
  buildMonthCalendarGrid,
  buildWeekCalendarCells,
  formatElapsedDaysText,
  formatEventDateRange,
  formatEventDateRangeWithLocal,
  getMonthDateStrings,
  getTodayDateString,
  isEventActiveOnDate,
  isEventOverlappingDateRange,
  shiftDateString,
} from '../core/dateUtils';
import { filterAndSortEvents } from '../core/eventLogic';
import type {
  EnrichedGameEvent,
  EventCategoryGroup,
  Game,
  GameEvent,
  UserEventProgress,
} from '../core/types';
import { EventDetailModal } from '../components/EventDetailModal';
import {
  FilterSidebar,
  FilterTriggerButton,
} from '../components/FilterSidebar';
import {
  CountdownBadge,
  EventTypeBadge,
  GameBadge,
  getCountdownTextClass,
  StatusBadge,
} from '../components/StatusBadge';

interface CalendarPageProps {
  games: Game[];
  enrichedEvents: EnrichedGameEvent[];
  now: Date;
  onOpenNewEvent: () => void;
  onEditEvent: (event: GameEvent) => void;
  onChangeProgress: (
    eventId: string,
    progress: UserEventProgress
  ) => Promise<void>;
  onDuplicateNextCycle: (event: GameEvent, offsetDays: number) => void;
}

type CalendarViewMode = 'month' | 'week' | 'timeline';

const WEEKDAY_HEADERS = ['日', '一', '二', '三', '四', '五', '六'] as const;

const GROUP_META: Record<
  EventCategoryGroup,
  {
    label: string;
    accentColor: string;
    icon: typeof Ticket;
  }
> = {
  banner: {
    label: '卡池',
    accentColor: '#8294F5',
    icon: Ticket,
  },
  event: {
    label: '活動',
    accentColor: '#55B9CC',
    icon: Sparkles,
  },
  challenge: {
    label: '高難挑戰',
    accentColor: '#E47B88',
    icon: Swords,
  },
};

function getBoundaryTag(boundaryType: EventDateBoundaryType): string | null {
  if (boundaryType === 'start_only') return '始';
  if (boundaryType === 'end_only') return '止';
  return null;
}

export function CalendarPage({
  games,
  enrichedEvents,
  now,
  onOpenNewEvent,
  onEditEvent,
  onChangeProgress,
  onDuplicateNextCycle,
}: CalendarPageProps) {
  const {
    filter,
    hasActiveFilter,
    setSearchQuery,
    setSelectedGameIds,
    toggleGameId,
    setCategoryGroup,
    toggleHideCompletedOrSkipped,
    resetFilters,
  } = useSharedFilter();

  const todayStr = useMemo(
    () => getTodayDateString(now, DEFAULT_TIMEZONE),
    [now]
  );

  const [cursorYear, setCursorYear] = useState<number>(() =>
    Number(todayStr.slice(0, 4))
  );
  const [cursorMonth, setCursorMonth] = useState<number>(
    () => Number(todayStr.slice(5, 7)) - 1
  );
  const [weekAnchorDate, setWeekAnchorDate] = useState<string>(todayStr);
  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [selectedDateStr, setSelectedDateStr] = useState<string>(todayStr);
  const [dayDrawerOpen, setDayDrawerOpen] = useState(false);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [unknownPanelOpen, setUnknownPanelOpen] = useState(false);
  const [detailEventId, setDetailEventId] = useState<string | null>(null);

  const activeGames = useMemo(() => games.filter((g) => g.isActive), [games]);
  const activeGameIds = useMemo(
    () => activeGames.map((g) => g.id),
    [activeGames]
  );
  const effectiveSelectedGameIds = filter.selectedGameIds ?? activeGameIds;

  // 透過共用 FilterContext 套用全部複合篩選條件
  const filteredEvents = useMemo(
    () => filterAndSortEvents(enrichedEvents, filter, now, DEFAULT_TIMEZONE),
    [enrichedEvents, filter, now]
  );

  const activeDetailItem = useMemo(() => {
    if (!detailEventId) return null;
    return (
      enrichedEvents.find((item) => item.event.id === detailEventId) ?? null
    );
  }, [enrichedEvents, detailEventId]);

  const fullyUnknownEvents = useMemo(() => {
    return filteredEvents.filter(
      (item) =>
        item.event.startAt.precision === 'unknown' &&
        item.event.endAt.precision === 'unknown'
    );
  }, [filteredEvents]);

  const datedEvents = useMemo(() => {
    return filteredEvents.filter(
      (item) =>
        item.event.startAt.precision !== 'unknown' ||
        item.event.endAt.precision !== 'unknown'
    );
  }, [filteredEvents]);

  const handleOpenDayDrawer = (dateStr: string) => {
    setSelectedDateStr(dateStr);
    setDayDrawerOpen(true);
  };

  const handlePrevPeriod = () => {
    if (viewMode === 'week') {
      const prevAnchor = shiftDateString(weekAnchorDate, -7);
      setWeekAnchorDate(prevAnchor);
      setCursorYear(Number(prevAnchor.slice(0, 4)));
      setCursorMonth(Number(prevAnchor.slice(5, 7)) - 1);
      return;
    }

    if (cursorMonth === 0) {
      setCursorYear((y) => y - 1);
      setCursorMonth(11);
    } else {
      setCursorMonth((m) => m - 1);
    }
  };

  const handleNextPeriod = () => {
    if (viewMode === 'week') {
      const nextAnchor = shiftDateString(weekAnchorDate, 7);
      setWeekAnchorDate(nextAnchor);
      setCursorYear(Number(nextAnchor.slice(0, 4)));
      setCursorMonth(Number(nextAnchor.slice(5, 7)) - 1);
      return;
    }

    if (cursorMonth === 11) {
      setCursorYear((y) => y + 1);
      setCursorMonth(0);
    } else {
      setCursorMonth((m) => m + 1);
    }
  };

  const handleGoToday = () => {
    setCursorYear(Number(todayStr.slice(0, 4)));
    setCursorMonth(Number(todayStr.slice(5, 7)) - 1);
    setWeekAnchorDate(todayStr);
    setSelectedDateStr(todayStr);
  };

  // 釋放寬度後月曆單週可容納更多長條（提升至 5 層）
  const monthDays = useMemo(
    () => getMonthDateStrings(cursorYear, cursorMonth),
    [cursorYear, cursorMonth]
  );
  const monthStartStr = monthDays[0];
  const monthEndStr = monthDays[monthDays.length - 1];
  const calendarCells = useMemo(
    () => buildMonthCalendarGrid(cursorYear, cursorMonth),
    [cursorYear, cursorMonth]
  );
  const monthWeekLayouts = useMemo(
    () => buildMonthWeekLayouts(calendarCells, datedEvents, 5),
    [calendarCells, datedEvents]
  );

  const weekCells = useMemo(
    () => buildWeekCalendarCells(weekAnchorDate),
    [weekAnchorDate]
  );
  const singleWeekLayout = useMemo(
    () =>
      weekCells.length === 7
        ? buildSingleWeekLayout(0, weekCells, datedEvents, 12)
        : null,
    [weekCells, datedEvents]
  );

  const periodTitle = useMemo(() => {
    if (viewMode === 'week' && weekCells.length === 7) {
      const start = weekCells[0].dateStr.replace(/-/g, '/');
      const end = weekCells[6].dateStr.replace(/-/g, '/');
      return `${start} ～ ${end}`;
    }
    return `${cursorYear} 年 ${cursorMonth + 1} 月`;
  }, [viewMode, weekCells, cursorYear, cursorMonth]);

  const monthOverlappingEvents = useMemo(() => {
    return datedEvents
      .filter((item) =>
        isEventOverlappingDateRange(
          item.event.startAt,
          item.event.endAt,
          monthStartStr,
          monthEndStr
        )
      )
      .sort((a, b) => {
        const aKey = a.event.startAt.date ?? a.event.endAt.date ?? '9999-99-99';
        const bKey = b.event.startAt.date ?? b.event.endAt.date ?? '9999-99-99';
        if (aKey !== bKey) return aKey.localeCompare(bKey);
        return (a.endTimestamp ?? Infinity) - (b.endTimestamp ?? Infinity);
      });
  }, [datedEvents, monthStartStr, monthEndStr]);

  const groupedTimelineEvents = useMemo(() => {
    const groups: Record<EventCategoryGroup, EnrichedGameEvent[]> = {
      banner: [],
      event: [],
      challenge: [],
    };
    for (const item of monthOverlappingEvents) {
      groups[item.categoryGroup].push(item);
    }
    return groups;
  }, [monthOverlappingEvents]);

  const selectedDateEvents = useMemo(() => {
    return datedEvents.filter((item) =>
      isEventActiveOnDate(item.event.startAt, item.event.endAt, selectedDateStr)
    );
  }, [datedEvents, selectedDateStr]);

  const categoriesToRender: EventCategoryGroup[] =
    filter.categoryGroup === 'all'
      ? ['banner', 'event', 'challenge']
      : [filter.categoryGroup];

  const todayIndexInMonth = monthDays.indexOf(todayStr);

  const handleQuickProgress = (
    eventId: string,
    current: UserEventProgress,
    target: 'done' | 'skipped'
  ) => {
    const next: UserEventProgress = current === target ? 'todo' : target;
    void onChangeProgress(eventId, next);
  };

  return (
    <div className="space-y-4">
      {/* 頂部標題與快捷操作 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#EDF3FC]">
            活動日曆
          </h1>
          <p className="mt-1 text-sm text-[#9AABC2]">
            全寬度檢視月曆、週曆與分區時間軸；點擊日期格可由右側滑出當日明細，不須向下捲動。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FilterTriggerButton
            onClick={() => setFilterDrawerOpen(true)}
            hasActiveFilter={hasActiveFilter}
            matchedCount={filteredEvents.length}
            totalCount={enrichedEvents.length}
          />
          <button
            type="button"
            onClick={() => handleOpenDayDrawer(selectedDateStr)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B3D57] bg-[#1A2940] px-3 py-2 text-xs font-medium text-[#EDF3FC] hover:border-[#55B9CC]/60 transition-colors"
          >
            <CalendarDays className="h-3.5 w-3.5 text-[#55B9CC]" />
            {selectedDateStr.slice(5).replace('-', '/')} 明細（
            {selectedDateEvents.length}）
          </button>
          <button
            type="button"
            onClick={onOpenNewEvent}
            disabled={games.length === 0}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#8294F5] px-4 py-2 text-xs font-semibold text-[#0E1625] shadow-md shadow-[#8294F5]/20 hover:bg-[#93A3F8] transition-colors disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            新增活動
          </button>
        </div>
      </div>

      {/* 緊湊頂部控制列＋快捷篩選（取代常駐寬側邊欄，把全部寬度還給月曆） */}
      <div className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-4 space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* 月／週導覽 */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrevPeriod}
              className="rounded-lg border border-[#2B3D57] bg-[#131F32] p-2 text-[#EDF3FC] hover:border-[#8294F5]/60 transition-colors"
              aria-label={viewMode === 'week' ? '上一週' : '上一個月'}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="min-w-[148px] text-center text-sm sm:text-base font-bold text-[#EDF3FC]">
              {periodTitle}
            </div>
            <button
              type="button"
              onClick={handleNextPeriod}
              className="rounded-lg border border-[#2B3D57] bg-[#131F32] p-2 text-[#EDF3FC] hover:border-[#8294F5]/60 transition-colors"
              aria-label={viewMode === 'week' ? '下一週' : '下一個月'}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleGoToday}
              className="ml-1 rounded-lg border border-[#2B3D57] bg-[#131F32] px-3 py-1.5 text-xs font-medium text-[#55B9CC] hover:border-[#55B9CC]/60 transition-colors"
            >
              返回今天
            </button>
          </div>

          {/* 檢視模式切換 */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[#2B3D57] bg-[#0E1625] p-1">
              <button
                type="button"
                onClick={() => setViewMode('month')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  viewMode === 'month'
                    ? 'bg-[#8294F5] text-[#0E1625] font-semibold'
                    : 'text-[#9AABC2] hover:text-[#EDF3FC]'
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5" />
                月曆
              </button>
              <button
                type="button"
                onClick={() => {
                  setWeekAnchorDate(selectedDateStr || todayStr);
                  setViewMode('week');
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  viewMode === 'week'
                    ? 'bg-[#8294F5] text-[#0E1625] font-semibold'
                    : 'text-[#9AABC2] hover:text-[#EDF3FC]'
                }`}
              >
                <CalendarRange className="h-3.5 w-3.5" />
                週曆
              </button>
              <button
                type="button"
                onClick={() => setViewMode('timeline')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  viewMode === 'timeline'
                    ? 'bg-[#8294F5] text-[#0E1625] font-semibold'
                    : 'text-[#9AABC2] hover:text-[#EDF3FC]'
                }`}
              >
                <GanttChart className="h-3.5 w-3.5" />
                分區時間軸
              </button>
            </div>
          </div>
        </div>

        {/* 快捷篩選列：遊戲膠囊 + 分類膠囊 + 隱藏已完成 + 搜尋 */}
        <div className="flex flex-col gap-2.5 border-t border-[#2B3D57]/80 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {/* 遊戲快捷膠囊 */}
              {activeGames.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => setSelectedGameIds(null)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      filter.selectedGameIds === null
                        ? 'border-[#55B9CC] bg-[#55B9CC]/15 text-[#EDF3FC]'
                        : 'border-[#2B3D57] bg-[#131F32] text-[#9AABC2] hover:text-[#EDF3FC]'
                    }`}
                  >
                    全部遊戲
                  </button>
                  {activeGames.map((g) => {
                    const checked = effectiveSelectedGameIds.includes(g.id);
                    const isExplicit = filter.selectedGameIds !== null;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => toggleGameId(g.id, activeGameIds)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                          checked && isExplicit
                            ? 'border-[#8294F5] bg-[#8294F5]/20 text-[#EDF3FC]'
                            : checked
                              ? 'border-[#2B3D57] bg-[#131F32] text-[#EDF3FC] hover:border-[#8294F5]/60'
                              : 'border-[#2B3D57]/50 bg-[#0E1625]/60 text-[#8492A6] line-through'
                        }`}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: g.color }}
                        />
                        {getGameShortLabel(g.name)}
                      </button>
                    );
                  })}
                  <span className="mx-1 hidden h-4 w-px bg-[#2B3D57] sm:inline-block" />
                </>
              )}

              {/* 三大分組快捷 */}
              <button
                type="button"
                onClick={() => setCategoryGroup('all')}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  filter.categoryGroup === 'all'
                    ? 'border-[#8294F5] bg-[#8294F5]/20 text-[#EDF3FC]'
                    : 'border-[#2B3D57] bg-[#131F32] text-[#9AABC2] hover:text-[#EDF3FC]'
                }`}
              >
                全部分類
              </button>
              {EVENT_CATEGORY_GROUP_OPTIONS.map((opt) => {
                const active = filter.categoryGroup === opt.value;
                const meta = GROUP_META[opt.value];
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setCategoryGroup(opt.value)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#8294F5] bg-[#8294F5]/20 text-[#EDF3FC]'
                        : 'border-[#2B3D57] bg-[#131F32] text-[#9AABC2] hover:text-[#EDF3FC]'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: meta.accentColor }}
                    />
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleHideCompletedOrSkipped}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  filter.hideCompletedOrSkipped
                    ? 'border-[#55BBA7]/60 bg-[#55BBA7]/15 text-[#55BBA7]'
                    : 'border-[#2B3D57] bg-[#131F32] text-[#9AABC2] hover:text-[#EDF3FC]'
                }`}
              >
                <EyeOff className="h-3.5 w-3.5" />
                {filter.hideCompletedOrSkipped
                  ? '已隱藏清完／跳過'
                  : '隱藏已清完／跳過'}
              </button>

              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#2B3D57] bg-[#131F32] px-2.5 py-1.5 text-xs text-[#55B9CC] hover:border-[#55B9CC]"
                >
                  <RotateCcw className="h-3 w-3" />
                  重設
                </button>
              )}

              <div className="relative w-full sm:w-52">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9AABC2]/70" />
                <input
                  type="text"
                  value={filter.searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜尋活動或版本..."
                  className="w-full rounded-lg border border-[#2B3D57] bg-[#131F32] py-1.5 pl-8 pr-2.5 text-xs text-[#EDF3FC] placeholder-[#9AABC2]/60 focus:border-[#8294F5] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9AABC2]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#E47B88]" />
                24小時內
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#E4B65F]" />
                一週內
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#EDF3FC]" />
                超過7天
              </span>
            </div>
            <div className="text-[#9AABC2]/80">
              點擊任一日期數字或格子可開啟右側當日明細面板
            </div>
          </div>
        </div>
      </div>

      {/* =========================================
          全寬度主視圖區：月曆連續條 / 週曆 / 分區時間軸
         ========================================= */}
      {viewMode === 'month' && (
        <div className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] overflow-hidden">
          <div className="overflow-x-auto">
            <div className="min-w-[760px]">
              <div className="grid grid-cols-7 border-b border-[#2B3D57] bg-[#131F32]">
                {WEEKDAY_HEADERS.map((dayLabel) => (
                  <div
                    key={dayLabel}
                    className="py-2.5 text-center text-xs font-semibold text-[#9AABC2]"
                  >
                    週{dayLabel}
                  </div>
                ))}
              </div>

              <div className="divide-y divide-[#2B3D57]/60">
                {monthWeekLayouts.map((week) => (
                  <div key={week.weekIndex} className="relative min-h-[132px]">
                    {/* 底層：7 格日期點擊背景 */}
                    <div className="absolute inset-0 grid grid-cols-7">
                      {week.cells.map((cell) => {
                        const isSelected = cell.dateStr === selectedDateStr;
                        return (
                          <button
                            key={cell.dateStr}
                            type="button"
                            onClick={() => handleOpenDayDrawer(cell.dateStr)}
                            aria-label={`檢視 ${cell.dateStr} 活動`}
                            className={`border-r border-[#2B3D57]/55 last:border-r-0 transition-colors ${
                              isSelected
                                ? 'bg-[#8294F5]/16 ring-1 ring-inset ring-[#8294F5]'
                                : cell.inCurrentMonth
                                  ? 'bg-[#1A2940] hover:bg-[#22334D]/55'
                                  : 'bg-[#131F32]/70 hover:bg-[#1A2940]/60'
                            }`}
                          />
                        );
                      })}
                    </div>

                    {/* 前景層：日期數字 + 跨日合併長條（含醒目遊戲簡稱）+ 超出計數 */}
                    <div className="relative z-10 pointer-events-none flex flex-col justify-between min-h-[132px]">
                      <div className="grid grid-cols-7">
                        {week.cells.map((cell, colIdx) => {
                          const isToday = cell.dateStr === todayStr;
                          const totalCount = week.totalCountByDay[colIdx];
                          return (
                            <div
                              key={cell.dateStr}
                              className="flex items-center justify-between px-2 pt-1.5 pb-1"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  handleOpenDayDrawer(cell.dateStr)
                                }
                                className={`pointer-events-auto inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold transition-colors ${
                                  isToday
                                    ? 'bg-[#8294F5] text-[#0E1625]'
                                    : cell.inCurrentMonth
                                      ? 'text-[#EDF3FC] hover:bg-[#2B3D57]/70'
                                      : 'text-[#8492A6] hover:bg-[#2B3D57]/50'
                                }`}
                              >
                                {cell.dayNumber}
                              </button>
                              {totalCount > 0 && (
                                <span className="text-[10px] text-[#9AABC2]/80">
                                  {totalCount} 項
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-7 gap-y-1 py-0.5 flex-1 content-start">
                        {week.visibleSegments.map((seg) => {
                          const { item } = seg;
                          const {
                            event,
                            game,
                            countdownUrgency,
                            countdown,
                            isCompletedOrSkipped,
                            userProgress,
                          } = item;
                          const barColor = isCompletedOrSkipped
                            ? '#8492A6'
                            : (game?.color ?? '#8294F5');
                          const groupMeta = GROUP_META[item.categoryGroup];
                          const boundaryTag = getBoundaryTag(seg.boundaryType);
                          const isPartial = seg.boundaryType !== 'range';
                          const shortGame = getGameShortLabel(game?.name);

                          const showEndAlertEdge =
                            !isCompletedOrSkipped &&
                            seg.endsInThisWeek &&
                            !seg.continuesAfter &&
                            !isPartial &&
                            (countdownUrgency === 'critical' ||
                              countdownUrgency === 'warning');

                          const endEdgeColor =
                            countdownUrgency === 'critical'
                              ? '#E47B88'
                              : '#E4B65F';

                          return (
                            <button
                              key={`${week.weekIndex}-${event.id}`}
                              type="button"
                              onClick={() => setDetailEventId(event.id)}
                              title={`${game?.name ?? '未知遊戲'}（${groupMeta.label}）｜${event.name}\n${formatEventDateRange(event.startAt, event.endAt, { includeTimezone: true })}\n${isCompletedOrSkipped ? USER_PROGRESS_LABELS[userProgress] : countdown.primaryText}`}
                              style={{
                                gridColumn: `${seg.startCol + 1} / span ${seg.span}`,
                                gridRow: `${seg.lane + 1}`,
                                backgroundColor: isCompletedOrSkipped
                                  ? '#131F32B8'
                                  : `${barColor}30`,
                                borderTopColor: isCompletedOrSkipped
                                  ? '#2B3D57'
                                  : `${barColor}70`,
                                borderBottomColor: isCompletedOrSkipped
                                  ? '#2B3D57'
                                  : `${barColor}70`,
                                borderLeftColor: seg.continuesBefore
                                  ? 'transparent'
                                  : barColor,
                                borderRightColor: showEndAlertEdge
                                  ? endEdgeColor
                                  : seg.continuesAfter
                                    ? 'transparent'
                                    : isCompletedOrSkipped
                                      ? '#2B3D57'
                                      : `${barColor}70`,
                              }}
                              className={`pointer-events-auto h-[24px] flex items-center justify-between gap-1.5 overflow-hidden border-y px-1.5 text-left text-[11px] font-medium text-[#EDF3FC] transition-all hover:brightness-125 ${
                                isPartial ? 'border-dashed' : ''
                              } ${
                                seg.continuesBefore
                                  ? 'ml-0 rounded-l-none border-l-0'
                                  : 'ml-1 rounded-l-md border-l-[3px]'
                              } ${
                                seg.continuesAfter
                                  ? 'mr-0 rounded-r-none border-r-0'
                                  : showEndAlertEdge
                                    ? 'mr-1 rounded-r-md border-r-[3px]'
                                    : 'mr-1 rounded-r-md border-r'
                              } ${
                                isCompletedOrSkipped
                                  ? 'opacity-45 grayscale-[45%]'
                                  : item.effectiveStatus === 'ended'
                                    ? 'opacity-50'
                                    : ''
                              }`}
                            >
                              <span className="flex items-center gap-1 min-w-0">
                                <span
                                  className="shrink-0 rounded px-1 py-0.5 text-[9px] font-bold leading-none text-[#EDF3FC]"
                                  style={{
                                    backgroundColor: isCompletedOrSkipped
                                      ? '#1A2940'
                                      : `${barColor}45`,
                                    border: `1px solid ${barColor}`,
                                  }}
                                >
                                  {shortGame}
                                </span>
                                {boundaryTag && (
                                  <span className="shrink-0 rounded bg-[#E4B65F]/25 px-1 text-[9px] font-bold text-[#E4B65F]">
                                    {boundaryTag}
                                  </span>
                                )}
                                <span
                                  className={`truncate ${
                                    isCompletedOrSkipped
                                      ? 'line-through text-[#9AABC2]'
                                      : ''
                                  }`}
                                >
                                  {event.name}
                                </span>
                              </span>

                              {seg.span >= 2 && isCompletedOrSkipped && (
                                <span className="shrink-0 text-[9px] text-[#9AABC2]">
                                  {USER_PROGRESS_LABELS[userProgress]}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-7 pb-1 min-h-[18px]">
                        {week.cells.map((cell, colIdx) => {
                          const hiddenCount = week.hiddenCountByDay[colIdx];
                          return (
                            <div key={cell.dateStr} className="px-2">
                              {hiddenCount > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOpenDayDrawer(cell.dateStr)
                                  }
                                  className="pointer-events-auto text-[10px] font-medium text-[#55B9CC] hover:underline"
                                >
                                  +{hiddenCount} 項...
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {viewMode === 'week' && singleWeekLayout && (
        <div className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] overflow-hidden">
          <div className="overflow-x-auto">
            <div className="min-w-[680px]">
              <div className="grid grid-cols-7 border-b border-[#2B3D57] bg-[#131F32]">
                {singleWeekLayout.cells.map((cell, idx) => {
                  const isToday = cell.dateStr === todayStr;
                  const isSelected = cell.dateStr === selectedDateStr;
                  return (
                    <button
                      key={cell.dateStr}
                      type="button"
                      onClick={() => handleOpenDayDrawer(cell.dateStr)}
                      className={`border-r border-[#2B3D57]/60 px-2 py-3 text-center last:border-r-0 transition-colors ${
                        isSelected
                          ? 'bg-[#8294F5]/20'
                          : 'hover:bg-[#1A2940]/80'
                      }`}
                    >
                      <div className="text-[11px] text-[#9AABC2]">
                        週{WEEKDAY_HEADERS[idx]}
                      </div>
                      <div className="mt-1 flex items-center justify-center gap-1.5">
                        <span
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold ${
                            isToday
                              ? 'bg-[#8294F5] text-[#0E1625]'
                              : 'text-[#EDF3FC]'
                          }`}
                        >
                          {cell.dayNumber}
                        </span>
                        <span className="text-[10px] text-[#9AABC2]">
                          {cell.dateStr.slice(5, 7)}月
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="relative min-h-[260px]">
                <div className="absolute inset-0 grid grid-cols-7">
                  {singleWeekLayout.cells.map((cell) => {
                    const isSelected = cell.dateStr === selectedDateStr;
                    const isToday = cell.dateStr === todayStr;
                    return (
                      <button
                        key={cell.dateStr}
                        type="button"
                        onClick={() => handleOpenDayDrawer(cell.dateStr)}
                        aria-label={`選取 ${cell.dateStr}`}
                        className={`border-r border-[#2B3D57]/50 last:border-r-0 transition-colors ${
                          isSelected
                            ? 'bg-[#8294F5]/14'
                            : isToday
                              ? 'bg-[#55B9CC]/6'
                              : 'hover:bg-[#22334D]/35'
                        }`}
                      />
                    );
                  })}
                </div>

                <div className="relative z-10 pointer-events-none p-2">
                  {singleWeekLayout.visibleSegments.length === 0 ? (
                    <div className="py-20 text-center text-sm text-[#9AABC2]">
                      本週沒有符合篩選條件的已知日期活動。
                    </div>
                  ) : (
                    <div className="grid grid-cols-7 gap-y-2">
                      {singleWeekLayout.visibleSegments.map((seg) => {
                        const { item } = seg;
                        const {
                          event,
                          game,
                          countdown,
                          isCompletedOrSkipped,
                          userProgress,
                        } = item;
                        const barColor = isCompletedOrSkipped
                          ? '#8492A6'
                          : (game?.color ?? '#8294F5');
                        const groupMeta = GROUP_META[item.categoryGroup];
                        const boundaryTag = getBoundaryTag(seg.boundaryType);
                        const isPartial = seg.boundaryType !== 'range';
                        const isUpcoming =
                          item.effectiveStatus === 'upcoming' ||
                          item.effectiveStatus === 'confirmed';

                        let rightLabel: string | null = null;
                        let rightClass = 'text-[#9AABC2]';
                        if (isCompletedOrSkipped) {
                          rightLabel = USER_PROGRESS_LABELS[userProgress];
                        } else if (seg.continuesAfter) {
                          rightLabel = '延續至下週 →';
                        } else if (
                          seg.endsInThisWeek &&
                          item.effectiveStatus === 'ongoing'
                        ) {
                          rightLabel = countdown.primaryText;
                          rightClass = getCountdownTextClass(countdown.urgency);
                        }

                        return (
                          <button
                            key={event.id}
                            type="button"
                            onClick={() => setDetailEventId(event.id)}
                            style={{
                              gridColumn: `${seg.startCol + 1} / span ${seg.span}`,
                              gridRow: `${seg.lane + 1}`,
                              backgroundColor: isCompletedOrSkipped
                                ? '#131F32B8'
                                : `${barColor}2B`,
                              borderTopColor: isCompletedOrSkipped
                                ? '#2B3D57'
                                : `${barColor}75`,
                              borderBottomColor: isCompletedOrSkipped
                                ? '#2B3D57'
                                : `${barColor}75`,
                              borderLeftColor: seg.continuesBefore
                                ? 'transparent'
                                : barColor,
                              borderRightColor: seg.continuesAfter
                                ? 'transparent'
                                : isCompletedOrSkipped
                                  ? '#2B3D57'
                                  : `${barColor}75`,
                            }}
                            className={`pointer-events-auto flex flex-col justify-center overflow-hidden border-y px-2.5 py-1.5 text-left transition-all hover:brightness-120 ${
                              isPartial ? 'border-dashed' : ''
                            } ${
                              seg.continuesBefore
                                ? 'ml-0 rounded-l-none border-l-0'
                                : 'ml-0.5 rounded-l-lg border-l-4'
                            } ${
                              seg.continuesAfter
                                ? 'mr-0 rounded-r-none border-r-0'
                                : 'mr-0.5 rounded-r-lg border-r'
                            } ${
                              isCompletedOrSkipped
                                ? 'opacity-50 grayscale-[45%]'
                                : item.effectiveStatus === 'ended'
                                  ? 'opacity-55'
                                  : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="flex items-center gap-1.5 min-w-0 text-xs font-semibold text-[#EDF3FC]">
                                <span
                                  className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#EDF3FC]"
                                  style={{
                                    backgroundColor: `${barColor}45`,
                                    border: `1px solid ${barColor}`,
                                  }}
                                >
                                  {getGameShortLabel(game?.name)}
                                </span>
                                {boundaryTag && (
                                  <span className="shrink-0 rounded bg-[#E4B65F]/25 px-1 text-[10px] text-[#E4B65F]">
                                    {boundaryTag === '始'
                                      ? '僅開始日'
                                      : '僅結束日'}
                                  </span>
                                )}
                                {!isCompletedOrSkipped &&
                                  isUpcoming &&
                                  !seg.continuesBefore && (
                                    <span className="shrink-0 rounded bg-[#8294F5]/25 px-1 text-[10px] text-[#EDF3FC]">
                                      始·{countdown.primaryText}
                                    </span>
                                  )}
                                <span
                                  className={`truncate ${
                                    isCompletedOrSkipped
                                      ? 'line-through text-[#9AABC2]'
                                      : ''
                                  }`}
                                >
                                  {event.name}
                                </span>
                              </span>

                              {rightLabel && (
                                <span
                                  className={`shrink-0 text-[10px] ${rightClass}`}
                                >
                                  {rightLabel}
                                </span>
                              )}
                            </div>

                            <div className="mt-0.5 flex items-center gap-2 text-[10px] text-[#9AABC2] truncate">
                              <span>{game?.name ?? '未知遊戲'}</span>
                              <span>·</span>
                              <span>{groupMeta.label}</span>
                              {item.version && (
                                <>
                                  <span>·</span>
                                  <span className="truncate">
                                    {item.version.name}
                                  </span>
                                </>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {viewMode === 'timeline' && (
        <div className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] overflow-hidden">
          <div className="overflow-x-auto">
            <div className="min-w-[820px]">
              <div className="flex border-b border-[#2B3D57] bg-[#131F32]">
                <div className="w-56 shrink-0 border-r border-[#2B3D57] px-4 py-2.5 text-xs font-semibold text-[#9AABC2]">
                  分類 / 活動名稱
                </div>
                <div
                  className="flex-1 grid"
                  style={{
                    gridTemplateColumns: `repeat(${monthDays.length}, minmax(0, 1fr))`,
                  }}
                >
                  {monthDays.map((dateStr, idx) => {
                    const isToday = dateStr === todayStr;
                    return (
                      <div
                        key={dateStr}
                        className={`border-r border-[#2B3D57]/40 py-2 text-center text-[11px] last:border-r-0 ${
                          isToday
                            ? 'bg-[#8294F5]/25 font-bold text-[#EDF3FC]'
                            : 'text-[#9AABC2]'
                        }`}
                      >
                        {idx + 1}
                      </div>
                    );
                  })}
                </div>
              </div>

              {categoriesToRender.map((groupKey) => {
                const meta = GROUP_META[groupKey];
                const Icon = meta.icon;
                const items = groupedTimelineEvents[groupKey];

                return (
                  <div
                    key={groupKey}
                    className="border-b border-[#2B3D57] last:border-b-0"
                  >
                    <div className="flex items-center justify-between bg-[#131F32]/75 px-4 py-2 border-b border-[#2B3D57]/70">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#EDF3FC]">
                        <Icon
                          className="h-3.5 w-3.5"
                          style={{ color: meta.accentColor }}
                        />
                        <span>{meta.label}</span>
                        <span className="rounded-md border border-[#2B3D57] bg-[#0E1625] px-1.5 py-0.5 text-[10px] text-[#9AABC2]">
                          {items.length}
                        </span>
                      </div>
                    </div>

                    {items.length === 0 ? (
                      <div className="px-4 py-4 text-xs text-[#9AABC2]/75">
                        本月尚無「{meta.label}」排程。
                      </div>
                    ) : (
                      <div className="divide-y divide-[#2B3D57]/50">
                        {items.map((item) => {
                          const {
                            event,
                            game,
                            countdown,
                            isCompletedOrSkipped,
                            userProgress,
                          } = item;
                          const hasStart =
                            event.startAt.precision !== 'unknown' &&
                            event.startAt.date !== null;
                          const hasEnd =
                            event.endAt.precision !== 'unknown' &&
                            event.endAt.date !== null;
                          const isPartial = !hasStart || !hasEnd;
                          const rawStart = hasStart
                            ? event.startAt.date!
                            : event.endAt.date!;
                          const rawEnd = hasEnd
                            ? event.endAt.date!
                            : event.startAt.date!;

                          const clampedStart =
                            rawStart < monthStartStr ? monthStartStr : rawStart;
                          const clampedEnd =
                            rawEnd > monthEndStr ? monthEndStr : rawEnd;

                          const startIdx = Math.max(
                            0,
                            monthDays.indexOf(clampedStart)
                          );
                          const endIdx = Math.max(
                            startIdx,
                            monthDays.indexOf(clampedEnd)
                          );

                          const leftPct = (startIdx / monthDays.length) * 100;
                          const widthPct =
                            ((endIdx - startIdx + 1) / monthDays.length) * 100;

                          const continuesBefore = rawStart < monthStartStr;
                          const continuesAfter = rawEnd > monthEndStr;
                          const barColor = isCompletedOrSkipped
                            ? '#8492A6'
                            : (game?.color ?? '#8294F5');

                          return (
                            <div
                              key={event.id}
                              className={`flex items-stretch hover:bg-[#22334D]/40 transition-colors ${
                                isCompletedOrSkipped ? 'opacity-55' : ''
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => setDetailEventId(event.id)}
                                className="w-56 shrink-0 border-r border-[#2B3D57] px-3.5 py-2.5 text-left group"
                              >
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className="shrink-0 rounded px-1 py-0.5 text-[9px] font-bold text-[#EDF3FC]"
                                    style={{
                                      backgroundColor: `${barColor}40`,
                                      border: `1px solid ${barColor}`,
                                    }}
                                  >
                                    {getGameShortLabel(game?.name)}
                                  </span>
                                  <span className="truncate text-[11px] text-[#9AABC2]">
                                    {game?.name ?? '未知遊戲'}
                                  </span>
                                </div>
                                <div
                                  className={`mt-0.5 truncate text-xs font-medium group-hover:text-[#55B9CC] ${
                                    isCompletedOrSkipped
                                      ? 'line-through text-[#9AABC2]'
                                      : 'text-[#EDF3FC]'
                                  }`}
                                >
                                  {event.name}
                                </div>
                                <div
                                  className={`mt-0.5 text-[11px] ${getCountdownTextClass(countdown.urgency)}`}
                                >
                                  {isCompletedOrSkipped
                                    ? USER_PROGRESS_LABELS[userProgress]
                                    : countdown.primaryText}
                                </div>
                              </button>

                              <div className="relative flex-1 py-2.5">
                                <div
                                  className="pointer-events-none absolute inset-0 grid"
                                  style={{
                                    gridTemplateColumns: `repeat(${monthDays.length}, minmax(0, 1fr))`,
                                  }}
                                >
                                  {monthDays.map((d) => (
                                    <div
                                      key={d}
                                      className={`border-r border-[#2B3D57]/30 last:border-r-0 ${
                                        d === todayStr ? 'bg-[#8294F5]/10' : ''
                                      }`}
                                    />
                                  ))}
                                </div>

                                {todayIndexInMonth >= 0 && (
                                  <div
                                    className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-[#8294F5]/75"
                                    style={{
                                      left: `${((todayIndexInMonth + 0.5) / monthDays.length) * 100}%`,
                                    }}
                                  />
                                )}

                                <div className="relative h-8 flex items-center">
                                  <button
                                    type="button"
                                    onClick={() => setDetailEventId(event.id)}
                                    title={`${game?.name ?? ''}｜${event.name}\n${formatEventDateRange(event.startAt, event.endAt, { includeTimezone: true })}\n${isCompletedOrSkipped ? USER_PROGRESS_LABELS[userProgress] : countdown.primaryText}`}
                                    className={`absolute z-20 flex h-7 items-center gap-1.5 overflow-hidden border px-2 text-left text-[11px] font-medium text-[#EDF3FC] transition-all hover:brightness-115 ${
                                      isPartial ? 'border-dashed' : ''
                                    } ${
                                      continuesBefore
                                        ? 'rounded-l-none border-l-0'
                                        : 'rounded-l-md'
                                    } ${
                                      continuesAfter
                                        ? 'rounded-r-none border-r-0'
                                        : 'rounded-r-md'
                                    } ${
                                      item.effectiveStatus === 'ended'
                                        ? 'opacity-50'
                                        : ''
                                    }`}
                                    style={{
                                      left: `${leftPct}%`,
                                      width: `${Math.max(widthPct, 3)}%`,
                                      backgroundColor: `${barColor}30`,
                                      borderColor: isCompletedOrSkipped
                                        ? '#2B3D57'
                                        : countdown.urgency === 'critical'
                                          ? '#E47B88'
                                          : countdown.urgency === 'warning'
                                            ? '#E4B65F'
                                            : `${barColor}99`,
                                    }}
                                  >
                                    {isPartial && (
                                      <span className="shrink-0 rounded bg-[#E4B65F]/25 px-1 text-[9px] text-[#E4B65F]">
                                        {hasStart ? '始' : '止'}
                                      </span>
                                    )}
                                    <span className="truncate">
                                      {event.name}
                                    </span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 尚未公布日期（待定）收合式精簡區塊 */}
      <section className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] overflow-hidden">
        <button
          type="button"
          onClick={() => setUnknownPanelOpen((v) => !v)}
          className="flex w-full items-center justify-between px-5 py-3.5 text-left hover:bg-[#22334D]/40 transition-colors"
        >
          <div className="flex items-center gap-2">
            <HelpCircle className="h-4 w-4 text-[#E4B65F]" />
            <span className="text-sm font-semibold text-[#EDF3FC]">
              尚未公布日期（待定活動）
            </span>
            <span className="rounded-full border border-[#E4B65F]/40 bg-[#E4B65F]/15 px-2 py-0.5 text-xs font-medium text-[#E4B65F]">
              {fullyUnknownEvents.length}
            </span>
          </div>
          {unknownPanelOpen ? (
            <ChevronUp className="h-4 w-4 text-[#9AABC2]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#9AABC2]" />
          )}
        </button>

        {unknownPanelOpen && (
          <div className="border-t border-[#2B3D57]/80 p-5">
            {fullyUnknownEvents.length === 0 ? (
              <p className="text-center text-xs text-[#9AABC2]">
                目前篩選條件下沒有雙邊日期未知的活動。
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {fullyUnknownEvents.map((item) => (
                  <div
                    key={item.event.id}
                    className="rounded-xl border border-[#2B3D57] bg-[#131F32] p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <GameBadge game={item.game} />
                      <EventTypeBadge type={item.event.type} />
                    </div>
                    <button
                      type="button"
                      onClick={() => setDetailEventId(item.event.id)}
                      className="block text-left text-sm font-medium text-[#EDF3FC] hover:text-[#55B9CC]"
                    >
                      {item.event.name}
                    </button>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-[#E4B65F]">
                        尚未公布
                      </span>
                      <button
                        type="button"
                        onClick={() => onEditEvent(item.event)}
                        className="rounded-lg border border-[#2B3D57] bg-[#1A2940] px-2.5 py-1 text-xs font-medium text-[#55B9CC] hover:border-[#55B9CC]/60 transition-colors"
                      >
                        補填時間
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 右側滑出面板：點選日期的當日活動明細（免往下捲動） */}
      {dayDrawerOpen && (
        <div
          className="fixed inset-0 z-40 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="當日活動明細面板"
        >
          <div
            className="fixed inset-0 bg-[#0E1625]/65 backdrop-blur-xs"
            onClick={() => setDayDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-[#2B3D57] bg-[#131F32] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#2B3D57] px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-[#EDF3FC]">
                  {selectedDateStr.replace(/-/g, '/')} 當日活動明細
                </h2>
                <p className="mt-0.5 text-xs text-[#9AABC2]">
                  共 {selectedDateEvents.length} 筆（可直接打勾清完或點開詳情）
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDayDrawerOpen(false)}
                className="rounded-lg p-1.5 text-[#9AABC2] hover:bg-[#1A2940] hover:text-[#EDF3FC]"
                aria-label="關閉當日明細"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {selectedDateEvents.length === 0 ? (
                <div className="rounded-xl border border-[#2B3D57] bg-[#1A2940]/60 py-12 text-center text-xs text-[#9AABC2]">
                  這一天沒有符合篩選條件的已知日期活動。
                </div>
              ) : (
                categoriesToRender.map((groupKey) => {
                  const groupItems = selectedDateEvents.filter(
                    (i) => i.categoryGroup === groupKey
                  );
                  if (groupItems.length === 0) return null;
                  const meta = GROUP_META[groupKey];

                  return (
                    <div key={groupKey} className="space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#9AABC2]">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: meta.accentColor }}
                        />
                        {EVENT_CATEGORY_GROUP_LABELS[groupKey]}（
                        {groupItems.length}）
                      </div>

                      <div className="space-y-2.5">
                        {groupItems.map((item) => {
                          const elapsedText = formatElapsedDaysText(
                            item.countdown.elapsedDays
                          );
                          const localRange = formatEventDateRangeWithLocal(
                            item.event.startAt,
                            item.event.endAt
                          );

                          return (
                            <div
                              key={item.event.id}
                              className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                                item.isCompletedOrSkipped
                                  ? 'border-[#2B3D57]/60 bg-[#0E1625]/70 opacity-65'
                                  : 'border-[#2B3D57] bg-[#1A2940]'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => setDetailEventId(item.event.id)}
                                className="block w-full space-y-1.5 text-left group"
                              >
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <GameBadge game={item.game} />
                                  <EventTypeBadge type={item.event.type} />
                                  <StatusBadge
                                    status={item.effectiveStatus}
                                    isEndingSoon={item.isEndingSoon}
                                  />
                                  {item.version && (
                                    <span className="inline-flex items-center gap-1 rounded-md border border-[#2B3D57] bg-[#0E1625] px-1.5 py-0.5 text-[10px] text-[#9AABC2]">
                                      <History className="h-2.5 w-2.5 text-[#8294F5]" />
                                      {item.version.name}
                                    </span>
                                  )}
                                </div>
                                <div
                                  className={`text-sm font-semibold group-hover:text-[#55B9CC] transition-colors ${
                                    item.isCompletedOrSkipped
                                      ? 'line-through text-[#9AABC2]'
                                      : 'text-[#EDF3FC]'
                                  }`}
                                >
                                  {item.event.name}
                                </div>
                                <div className="text-xs text-[#9AABC2]">
                                  {localRange.primaryText}
                                  {elapsedText && (
                                    <span className="ml-2 text-[#55BBA7]">
                                      · {elapsedText}
                                    </span>
                                  )}
                                </div>
                                {localRange.isConverted &&
                                  localRange.originalText && (
                                    <div className="inline-flex items-center gap-1 text-[11px] text-[#55B9CC]">
                                      <Globe className="h-3 w-3 shrink-0" />
                                      原伺服器：{localRange.originalText}
                                    </div>
                                  )}
                              </button>

                              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2B3D57]/60 pt-2.5">
                                <CountdownBadge
                                  text={
                                    item.isCompletedOrSkipped
                                      ? USER_PROGRESS_LABELS[item.userProgress]
                                      : item.countdown.primaryText
                                  }
                                  urgency={item.countdown.urgency}
                                />

                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleQuickProgress(
                                        item.event.id,
                                        item.userProgress,
                                        'done'
                                      )
                                    }
                                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                                      item.userProgress === 'done'
                                        ? 'border-[#55BBA7] bg-[#55BBA7]/20 text-[#55BBA7]'
                                        : 'border-[#2B3D57] bg-[#131F32] text-[#9AABC2] hover:text-[#55BBA7]'
                                    }`}
                                  >
                                    <CheckCircle2 className="h-3 w-3" />
                                    {item.userProgress === 'done'
                                      ? '已清完'
                                      : '清完'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleQuickProgress(
                                        item.event.id,
                                        item.userProgress,
                                        'skipped'
                                      )
                                    }
                                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                                      item.userProgress === 'skipped'
                                        ? 'border-[#8492A6] bg-[#8492A6]/25 text-[#EDF3FC]'
                                        : 'border-[#2B3D57] bg-[#131F32] text-[#9AABC2] hover:text-[#EDF3FC]'
                                    }`}
                                  >
                                    <SkipForward className="h-3 w-3" />
                                    跳過
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onEditEvent(item.event)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#2B3D57] bg-[#131F32] px-2 py-1 text-[11px] text-[#EDF3FC] hover:border-[#8294F5]"
                                  >
                                    <Pencil className="h-3 w-3" />
                                    編輯
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        </div>
      )}

      {/* 進階複合篩選滑出抽屜 */}
      <FilterSidebar
        games={games}
        totalMatchedCount={filteredEvents.length}
        totalAllCount={enrichedEvents.length}
        isOpen={filterDrawerOpen}
        onClose={() => setFilterDrawerOpen(false)}
      />

      {/* 活動詳情視窗 */}
      <EventDetailModal
        item={activeDetailItem}
        onClose={() => setDetailEventId(null)}
        onEdit={onEditEvent}
        onChangeProgress={onChangeProgress}
        onDuplicateNextCycle={onDuplicateNextCycle}
      />
    </div>
  );
}