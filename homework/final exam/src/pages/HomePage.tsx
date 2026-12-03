import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  EyeOff,
  Flame,
  Globe,
  HelpCircle,
  PlayCircle,
  Plus,
  SkipForward,
  Sparkles,
} from 'lucide-react';
import { computeAnalyticsOverview } from '../core/analytics';
import {
  buildSingleWeekLayout,
  type WeekRowLayout,
} from '../core/calendarUtils';
import {
  DEFAULT_TIMEZONE,
  EVENT_CATEGORY_GROUP_OPTIONS,
  USER_PROGRESS_LABELS,
  getGameShortLabel,
} from '../core/constants';
import {
  buildWeekCalendarCells,
  formatEventDateRange,
  formatEventDateRangeWithLocal,
  getTodayDateString,
  shiftDateString,
} from '../core/dateUtils';
import type {
  DashboardStats,
  EnrichedGameEvent,
  EventCategoryGroup,
  Game,
  GameEvent,
  NavPageId,
  UserEventProgress,
} from '../core/types';
import { EventDetailModal } from '../components/EventDetailModal';
import {
  CountdownBadge,
  getCountdownTextClass,
} from '../components/StatusBadge';

interface HomePageProps {
  games: Game[];
  enrichedEvents: EnrichedGameEvent[];
  stats: DashboardStats;
  now: Date;
  onNavigate: (page: NavPageId) => void;
  onOpenNewGame: () => void;
  onOpenNewEvent: () => void;
  onEditEvent: (event: GameEvent) => void;
  onChangeProgress: (
    eventId: string,
    progress: UserEventProgress
  ) => Promise<void>;
  onDuplicateNextCycle: (event: GameEvent, offsetDays: number) => void;
  onLoadSampleData: () => Promise<void>;
  isLoadingSample: boolean;
}

const WEEKDAY_HEADERS = ['日', '一', '二', '三', '四', '五', '六'] as const;

const GROUP_DOT_COLOR: Record<EventCategoryGroup, string> = {
  banner: '#8294F5',
  event: '#55B9CC',
  challenge: '#E47B88',
};

function formatMonthDay(dateStr: string): string {
  return `${Number(dateStr.slice(5, 7))}/${Number(dateStr.slice(8, 10))}`;
}

export function HomePage({
  games,
  enrichedEvents,
  stats,
  now,
  onNavigate,
  onOpenNewGame,
  onOpenNewEvent,
  onEditEvent,
  onChangeProgress,
  onDuplicateNextCycle,
  onLoadSampleData,
  isLoadingSample,
}: HomePageProps) {
  const [selectedGroup, setSelectedGroup] = useState<
    EventCategoryGroup | 'all'
  >('all');
  const [selectedGameId, setSelectedGameId] = useState<string>('all');
  const [hideCompletedOnTimeline, setHideCompletedOnTimeline] = useState(false);
  const [showCompletedEnding, setShowCompletedEnding] = useState(false);
  const [detailEventId, setDetailEventId] = useState<string | null>(null);

  const isEmpty = games.length === 0 && enrichedEvents.length === 0;

  const todayStr = useMemo(
    () => getTodayDateString(now, DEFAULT_TIMEZONE),
    [now]
  );

  // 本週（週日 ~ 週六）與下週（週日 ~ 週六）
  const thisWeekCells = useMemo(
    () => buildWeekCalendarCells(todayStr),
    [todayStr]
  );
  const nextWeekCells = useMemo(
    () => buildWeekCalendarCells(shiftDateString(todayStr, 7)),
    [todayStr]
  );

  const twoWeekStart = thisWeekCells[0]?.dateStr ?? todayStr;
  const twoWeekEnd = nextWeekCells[6]?.dateStr ?? shiftDateString(todayStr, 13);

  const activeGames = useMemo(
    () => games.filter((g) => g.isActive),
    [games]
  );

  // 真實肝度摘要（排除卡池與已清完／已跳過，用於頂部精簡數據卡）
  const grindOverview = useMemo(() => {
    const activeIds = new Set(activeGames.map((g) => g.id));
    const activeEvents = enrichedEvents.filter((item) =>
      activeIds.has(item.event.gameId)
    );
    return computeAnalyticsOverview(
      activeGames,
      activeEvents,
      now,
      DEFAULT_TIMEZONE,
      { excludeBanners: true, excludeCompletedOrSkipped: true }
    );
  }, [activeGames, enrichedEvents, now]);

  // 篩選本頁顯示範圍（啟用中遊戲 + 選取遊戲 + 選取分類）
  const scopedEvents = useMemo(() => {
    return enrichedEvents.filter((item) => {
      if (selectedGameId !== 'all') {
        if (item.event.gameId !== selectedGameId) return false;
      } else if (item.game && !item.game.isActive) {
        return false;
      }
      if (selectedGroup !== 'all' && item.categoryGroup !== selectedGroup) {
        return false;
      }
      return true;
    });
  }, [enrichedEvents, selectedGameId, selectedGroup]);

  // 雙週時間軸用的有日期活動（依開關決定是否隱藏已清完／跳過）
  const visibleDatedEvents = useMemo(() => {
    return scopedEvents.filter((item) => {
      if (hideCompletedOnTimeline && item.isCompletedOrSkipped) return false;
      return (
        item.event.startAt.precision !== 'unknown' ||
        item.event.endAt.precision !== 'unknown'
      );
    });
  }, [scopedEvents, hideCompletedOnTimeline]);

  const thisWeekLayout = useMemo(
    () =>
      thisWeekCells.length === 7
        ? buildSingleWeekLayout(0, thisWeekCells, visibleDatedEvents, 8)
        : null,
    [thisWeekCells, visibleDatedEvents]
  );

  const nextWeekLayout = useMemo(
    () =>
      nextWeekCells.length === 7
        ? buildSingleWeekLayout(1, nextWeekCells, visibleDatedEvents, 8)
        : null,
    [nextWeekCells, visibleDatedEvents]
  );

  // 這兩週內會截止的活動：預設將未清完項目置頂，已清完／已跳過獨立收合避免警報疲勞
  const endingThisTwoWeeks = useMemo(() => {
    const allEnding = scopedEvents
      .filter((item) => {
        const endDate =
          item.event.endAt.precision !== 'unknown'
            ? item.event.endAt.date
            : null;
        return (
          endDate !== null &&
          endDate >= todayStr &&
          endDate <= twoWeekEnd &&
          item.effectiveStatus !== 'ended'
        );
      })
      .sort(
        (a, b) =>
          (a.endTimestamp ?? Infinity) - (b.endTimestamp ?? Infinity)
      );

    return {
      todo: allEnding.filter((i) => !i.isCompletedOrSkipped),
      completed: allEnding.filter((i) => i.isCompletedOrSkipped),
    };
  }, [scopedEvents, todayStr, twoWeekEnd]);

  // 這兩週內會新開的活動
  const startingSoonList = useMemo(() => {
    return scopedEvents
      .filter((item) => {
        if (item.isCompletedOrSkipped) return false;
        const startDate =
          item.event.startAt.precision !== 'unknown'
            ? item.event.startAt.date
            : null;
        return (
          startDate !== null &&
          startDate >= todayStr &&
          startDate <= twoWeekEnd &&
          (item.effectiveStatus === 'upcoming' ||
            item.effectiveStatus === 'confirmed')
        );
      })
      .sort(
        (a, b) =>
          (a.startTimestamp ?? Infinity) - (b.startTimestamp ?? Infinity)
      );
  }, [scopedEvents, todayStr, twoWeekEnd]);

  // 尚未公布日期（待補齊）
  const unknownDateEvents = useMemo(() => {
    return scopedEvents
      .filter(
        (item) =>
          item.hasUnknownDate &&
          item.effectiveStatus !== 'ended' &&
          !item.isCompletedOrSkipped
      )
      .slice(0, 6);
  }, [scopedEvents]);

  const activeDetailItem = useMemo(() => {
    if (!detailEventId) return null;
    return (
      enrichedEvents.find((item) => item.event.id === detailEventId) ?? null
    );
  }, [enrichedEvents, detailEventId]);

  const handleQuickProgress = (
    eventId: string,
    current: UserEventProgress,
    target: 'done' | 'skipped'
  ) => {
    const next: UserEventProgress = current === target ? 'todo' : target;
    void onChangeProgress(eventId, next);
  };

  const renderWeekSection = (
    title: string,
    isCurrentWeek: boolean,
    layout: WeekRowLayout
  ) => {
    const startLabel = formatMonthDay(layout.cells[0].dateStr);
    const endLabel = formatMonthDay(layout.cells[6].dateStr);

    return (
      <div className="border-b border-[#2B3D57] last:border-b-0">
        {/* 週別小標頭 */}
        <div className="flex items-center justify-between bg-[#131F32]/85 px-4 py-2 border-b border-[#2B3D57]/70">
          <div className="flex items-center gap-2">
            <span
              className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                isCurrentWeek
                  ? 'bg-[#8294F5] text-[#0E1625]'
                  : 'border border-[#2B3D57] bg-[#1A2940] text-[#EDF3FC]'
              }`}
            >
              {title}
            </span>
            <span className="text-xs text-[#9AABC2]">
              {startLabel} ～ {endLabel}
            </span>
          </div>
          <span className="text-[11px] text-[#9AABC2]">
            {layout.visibleSegments.length} 項排程
          </span>
        </div>

        {/* 7 天日期數字列 + 跨日連續長條 */}
        <div className="relative min-h-[144px]">
          <div className="pointer-events-none absolute inset-0 grid grid-cols-7">
            {layout.cells.map((cell) => {
              const isToday = cell.dateStr === todayStr;
              const isPast = cell.dateStr < todayStr;
              return (
                <div
                  key={cell.dateStr}
                  className={`border-r border-[#2B3D57]/55 last:border-r-0 ${
                    isToday
                      ? 'bg-[#8294F5]/12'
                      : isPast
                        ? 'bg-[#131F32]/45'
                        : 'bg-[#1A2940]'
                  }`}
                />
              );
            })}
          </div>

          <div className="relative z-10 flex flex-col">
            <div className="grid grid-cols-7 border-b border-[#2B3D57]/40">
              {layout.cells.map((cell, idx) => {
                const isToday = cell.dateStr === todayStr;
                const isPast = cell.dateStr < todayStr;
                return (
                  <div
                    key={cell.dateStr}
                    className="flex items-center justify-between px-2.5 py-1.5"
                  >
                    <span className="text-[11px] text-[#9AABC2]/80">
                      週{WEEKDAY_HEADERS[idx]}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${
                        isToday
                          ? 'bg-[#8294F5] text-[#0E1625]'
                          : isPast
                            ? 'text-[#8492A6]'
                            : 'text-[#EDF3FC]'
                      }`}
                    >
                      {formatMonthDay(cell.dateStr)}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="py-2.5">
              {layout.visibleSegments.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#9AABC2]/75">
                  這週沒有排程項目
                </div>
              ) : (
                <div className="grid grid-cols-7 gap-y-1.5">
                  {layout.visibleSegments.map((seg) => {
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
                    const isPartial = seg.boundaryType !== 'range';
                    const isUpcoming =
                      item.effectiveStatus === 'upcoming' ||
                      item.effectiveStatus === 'confirmed';

                    const showEndAlertEdge =
                      !isCompletedOrSkipped &&
                      seg.endsInThisWeek &&
                      !seg.continuesAfter &&
                      !isPartial &&
                      (countdown.urgency === 'critical' ||
                        countdown.urgency === 'warning');
                    const endEdgeColor =
                      countdown.urgency === 'critical' ? '#E47B88' : '#E4B65F';

                    const shortGameName = getGameShortLabel(game?.name);

                    // 修正跨週斷點與未開始活動的倒數文字定位：
                    // 1. 延續至下週者，週六右端絕不印「剩餘 X 結束」，一律標示「延續至下週 →」
                    // 2. 尚未開始者，倒數掛在開始端（左側），絕不貼在週尾造成結束錯覺
                    // 3. 僅在真正結束於本週的進行中活動右端顯示結束倒數
                    let rightEdgeText: string | null = null;
                    let rightEdgeClass = 'text-[#9AABC2]';

                    if (isCompletedOrSkipped) {
                      rightEdgeText = USER_PROGRESS_LABELS[userProgress];
                      rightEdgeClass = 'text-[#9AABC2]';
                    } else if (seg.continuesAfter) {
                      rightEdgeText = '延續至下週 →';
                      rightEdgeClass = 'text-[#9AABC2]';
                    } else if (
                      seg.endsInThisWeek &&
                      item.effectiveStatus === 'ongoing'
                    ) {
                      rightEdgeText = countdown.primaryText;
                      rightEdgeClass = getCountdownTextClass(countdown.urgency);
                    } else if (
                      seg.endsInThisWeek &&
                      isUpcoming &&
                      event.endAt.date
                    ) {
                      rightEdgeText = `至 ${formatMonthDay(event.endAt.date)}`;
                      rightEdgeClass = 'text-[#9AABC2]';
                    }

                    const showStartBadgeOnLeft =
                      !isCompletedOrSkipped &&
                      isUpcoming &&
                      !seg.continuesBefore &&
                      seg.span >= 2;

                    return (
                      <button
                        key={`${layout.weekIndex}-${event.id}`}
                        type="button"
                        onClick={() => setDetailEventId(event.id)}
                        title={`${game?.name ?? '未知遊戲'}｜${event.name}\n${formatEventDateRange(event.startAt, event.endAt, { includeTimezone: true })}\n${isCompletedOrSkipped ? USER_PROGRESS_LABELS[userProgress] : countdown.primaryText}`}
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
                          borderRightColor: showEndAlertEdge
                            ? endEdgeColor
                            : seg.continuesAfter
                              ? 'transparent'
                              : isCompletedOrSkipped
                                ? '#2B3D57'
                                : `${barColor}75`,
                        }}
                        className={`h-8 flex items-center justify-between gap-2 overflow-hidden border-y px-2 text-left text-xs font-medium text-[#EDF3FC] transition-all hover:brightness-120 ${
                          isPartial ? 'border-dashed' : ''
                        } ${
                          seg.continuesBefore
                            ? 'ml-0 rounded-l-none border-l-0'
                            : 'ml-1.5 rounded-l-md border-l-[3px]'
                        } ${
                          seg.continuesAfter
                            ? 'mr-0 rounded-r-none border-r-0'
                            : showEndAlertEdge
                              ? 'mr-1.5 rounded-r-md border-r-[3px]'
                              : 'mr-1.5 rounded-r-md border-r'
                        } ${
                          isCompletedOrSkipped
                            ? 'opacity-50 grayscale-[45%]'
                            : item.effectiveStatus === 'ended'
                              ? 'opacity-45'
                              : ''
                        }`}
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          {/* 醒目遊戲簡稱標籤 */}
                          <span
                            className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#EDF3FC]"
                            style={{
                              backgroundColor: isCompletedOrSkipped
                                ? '#1A2940'
                                : `${barColor}45`,
                              border: `1px solid ${barColor}`,
                            }}
                          >
                            {shortGameName}
                          </span>

                          {isPartial && (
                            <span className="shrink-0 rounded bg-[#E4B65F]/25 px-1 text-[10px] font-bold text-[#E4B65F]">
                              {seg.boundaryType === 'start_only' ? '始' : '止'}
                            </span>
                          )}

                          {showStartBadgeOnLeft && (
                            <span className="hidden md:inline shrink-0 rounded bg-[#8294F5]/25 px-1.5 py-0.5 text-[10px] font-semibold text-[#EDF3FC]">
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

                        {seg.span >= 2 && rightEdgeText && (
                          <span
                            className={`hidden sm:inline shrink-0 text-[11px] font-medium ${rightEdgeClass}`}
                          >
                            {rightEdgeText}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* 頂部主標題與快捷操作（與側邊欄「首頁總覽」完全一致） */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#EDF3FC]">
            首頁總覽
          </h1>
          <p className="mt-1 text-sm text-[#9AABC2]">
            {twoWeekStart.replace(/-/g, '/')} ～ {twoWeekEnd.replace(/-/g, '/')}
            {' '}· 雙週排程、待清截止提醒與即時摘要一次掌握
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('calendar')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B3D57] bg-[#1A2940] px-3.5 py-2 text-xs font-medium text-[#EDF3FC] hover:border-[#55B9CC]/60 transition-colors"
          >
            <CalendarDays className="h-3.5 w-3.5 text-[#55B9CC]" />
            完整月曆
            <ArrowRight className="h-3.5 w-3.5 text-[#9AABC2]" />
          </button>
          <button
            type="button"
            onClick={onOpenNewEvent}
            disabled={games.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#8294F5] px-4 py-2 text-xs font-semibold text-[#0E1625] shadow-md shadow-[#8294F5]/20 hover:bg-[#93A3F8] transition-colors disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            新增活動
          </button>
        </div>
      </div>

      {/* 空資料庫極簡引導 */}
      {isEmpty ? (
        <div className="rounded-2xl border border-[#8294F5]/35 bg-[#1A2940] p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#8294F5]/40 bg-[#8294F5]/15 text-[#8294F5]">
            <Sparkles className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-[#EDF3FC]">
            歡迎使用 GameTime！還沒有任何遊戲與排程
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[#9AABC2]">
            可以先載入多遊戲範例資料體驗雙週排程與進度打勾效果，或直接建立你的第一款遊戲。
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void onLoadSampleData()}
              disabled={isLoadingSample}
              className="inline-flex items-center gap-2 rounded-xl bg-[#8294F5] px-5 py-2.5 text-sm font-semibold text-[#0E1625] hover:bg-[#93A3F8] transition-colors disabled:opacity-50"
            >
              <Database className="h-4 w-4" />
              {isLoadingSample ? '載入中...' : '一鍵載入範例資料'}
            </button>
            <button
              type="button"
              onClick={onOpenNewGame}
              className="inline-flex items-center gap-2 rounded-xl border border-[#2B3D57] bg-[#131F32] px-5 py-2.5 text-sm font-medium text-[#EDF3FC] hover:border-[#8294F5]/60 transition-colors"
            >
              <Plus className="h-4 w-4" />
              新增第一款遊戲
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* 精簡數據摘要卡（4 格：整合原數據總覽關鍵指標） */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-4">
              <div className="flex items-center justify-between text-xs text-[#9AABC2]">
                <span>進行中（未清完）</span>
                <PlayCircle className="h-4 w-4 text-[#55BBA7]" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-[#55BBA7]">
                  {stats.ongoingCount}
                </span>
                <span className="text-[11px] text-[#9AABC2]">
                  已清／跳過 {stats.completedOrSkippedCount} 筆
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-4">
              <div className="flex items-center justify-between text-xs text-[#9AABC2]">
                <span>72 小時內待清截止</span>
                <AlertCircle className="h-4 w-4 text-[#E47B88]" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span
                  className={`text-2xl font-bold ${
                    stats.endingSoonCount > 0
                      ? 'text-[#E47B88]'
                      : 'text-[#EDF3FC]'
                  }`}
                >
                  {stats.endingSoonCount}
                </span>
                <span className="text-[11px] text-[#9AABC2]">
                  {stats.endingSoonCount > 0 ? '記得優先收尾' : '目前無急件'}
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-4">
              <div className="flex items-center justify-between text-xs text-[#9AABC2]">
                <span>未來 7 天即將開始</span>
                <CalendarClock className="h-4 w-4 text-[#8294F5]" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-[#EDF3FC]">
                  {startingSoonList.length}
                </span>
                <span className="text-[11px] text-[#9AABC2]">
                  待公布日期 {stats.unknownDateCount} 筆
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-4 text-left hover:border-[#55B9CC]/60 transition-colors"
            >
              <div className="flex items-center justify-between text-xs text-[#9AABC2]">
                <span>30 天肝度高峰</span>
                <Flame className="h-4 w-4 text-[#E4B65F]" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-[#EDF3FC]">
                  {grindOverview.peakOverlapMaxCount}
                </span>
                <span className="truncate text-[11px] text-[#55B9CC]">
                  {grindOverview.peakOverlapDays.length > 0
                    ? `最忙 ${grindOverview.peakOverlapDays[0].shortLabel} →`
                    : '查看肝度分析 →'}
                </span>
              </div>
            </button>
          </div>

          {/* 輕量過濾列：分類膠囊 + 遊戲快速切換 + 隱藏已清完開關 */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedGroup('all')}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  selectedGroup === 'all'
                    ? 'border-[#8294F5] bg-[#8294F5]/20 text-[#EDF3FC]'
                    : 'border-[#2B3D57] bg-[#1A2940] text-[#9AABC2] hover:text-[#EDF3FC]'
                }`}
              >
                全部
              </button>
              {EVENT_CATEGORY_GROUP_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setSelectedGroup(opt.value)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    selectedGroup === opt.value
                      ? 'border-[#8294F5] bg-[#8294F5]/20 text-[#EDF3FC]'
                      : 'border-[#2B3D57] bg-[#1A2940] text-[#9AABC2] hover:text-[#EDF3FC]'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: GROUP_DOT_COLOR[opt.value] }}
                  />
                  {opt.label}
                </button>
              ))}

              {activeGames.length > 1 && (
                <select
                  value={selectedGameId}
                  onChange={(e) => setSelectedGameId(e.target.value)}
                  aria-label="首頁依遊戲過濾"
                  className="ml-1 rounded-lg border border-[#2B3D57] bg-[#1A2940] px-2.5 py-1.5 text-xs text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
                >
                  <option value="all">全部遊戲（{activeGames.length}）</option>
                  {activeGames.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#9AABC2]">
              <button
                type="button"
                onClick={() => setHideCompletedOnTimeline((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  hideCompletedOnTimeline
                    ? 'border-[#55BBA7]/60 bg-[#55BBA7]/15 text-[#55BBA7]'
                    : 'border-[#2B3D57] bg-[#1A2940] text-[#9AABC2] hover:text-[#EDF3FC]'
                }`}
              >
                <EyeOff className="h-3.5 w-3.5" />
                {hideCompletedOnTimeline ? '已隱藏清完／跳過' : '隱藏已清完／跳過'}
              </button>

              <span className="hidden sm:inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#E47B88]" />
                24h 內截止
              </span>
              <span className="hidden sm:inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#E4B65F]" />
                7 天內截止
              </span>
            </div>
          </div>

          {/* 核心主角：本週 + 下週 雙週連續長條日曆 */}
          <section className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] overflow-hidden">
            <div className="overflow-x-auto">
              <div className="min-w-[680px]">
                {thisWeekLayout &&
                  renderWeekSection('本週', true, thisWeekLayout)}
                {nextWeekLayout &&
                  renderWeekSection('下週', false, nextWeekLayout)}
              </div>
            </div>
          </section>

          {/* 下方雙欄：這兩週截止（含一鍵打勾與已完成折疊） vs 這兩週新開＋待定 */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* 左：這兩週截止（記得清完） */}
            <section className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-4 space-y-3">
              <div className="flex items-center justify-between pb-2.5 border-b border-[#2B3D57]/70">
                <div>
                  <h2 className="text-sm font-semibold text-[#EDF3FC]">
                    這兩週待清截止（記得打完）
                  </h2>
                  <p className="text-[11px] text-[#9AABC2]">
                    打勾「已清完」或「跳過」即可立即移除紅黃警告
                  </p>
                </div>
                <span className="text-xs font-semibold text-[#E47B88]">
                  待清 {endingThisTwoWeeks.todo.length} 筆
                </span>
              </div>

              {endingThisTwoWeeks.todo.length === 0 ? (
                <p className="py-5 text-center text-xs text-[#55BBA7]">
                  這兩週沒有還沒清完的截止項目，可以安心長草！
                </p>
              ) : (
                <div className="space-y-2">
                  {endingThisTwoWeeks.todo.map((item) => {
                    const localRange = formatEventDateRangeWithLocal(
                      item.event.startAt,
                      item.event.endAt
                    );
                    return (
                      <div
                        key={item.event.id}
                        className="flex items-center justify-between gap-2.5 rounded-xl border border-[#2B3D57]/70 bg-[#131F32]/90 px-3 py-2.5 hover:border-[#8294F5]/50 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => setDetailEventId(item.event.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold text-[#EDF3FC]"
                              style={{
                                backgroundColor: `${item.game?.color ?? '#8294F5'}35`,
                                border: `1px solid ${item.game?.color ?? '#8294F5'}`,
                              }}
                            >
                              {getGameShortLabel(item.game?.name)}
                            </span>
                            <span className="truncate text-sm font-medium text-[#EDF3FC]">
                              {item.event.name}
                            </span>
                          </div>
                          {localRange.isConverted && (
                            <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#55B9CC]">
                              <Globe className="h-3 w-3 shrink-0" />
                              <span className="truncate">
                                {localRange.primaryText}
                              </span>
                            </div>
                          )}
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <CountdownBadge
                            text={item.countdown.primaryText}
                            urgency={item.countdown.urgency}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              handleQuickProgress(
                                item.event.id,
                                item.userProgress,
                                'done'
                              )
                            }
                            title="標記為已清完"
                            className="rounded-lg border border-[#2B3D57] bg-[#1A2940] p-1.5 text-[#9AABC2] hover:border-[#55BBA7] hover:text-[#55BBA7] transition-colors"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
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
                            title="標記為已跳過／略過不抽"
                            className="rounded-lg border border-[#2B3D57] bg-[#1A2940] p-1.5 text-[#9AABC2] hover:border-[#8492A6] hover:text-[#EDF3FC] transition-colors"
                          >
                            <SkipForward className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 已清完／已跳過預設折疊區 */}
              {endingThisTwoWeeks.completed.length > 0 && (
                <div className="border-t border-[#2B3D57]/70 pt-2.5">
                  <button
                    type="button"
                    onClick={() => setShowCompletedEnding((v) => !v)}
                    className="flex w-full items-center justify-between text-xs text-[#9AABC2] hover:text-[#EDF3FC]"
                  >
                    <span>
                      已清完／已跳過（{endingThisTwoWeeks.completed.length} 筆）
                    </span>
                    {showCompletedEnding ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>

                  {showCompletedEnding && (
                    <div className="mt-2 space-y-1.5">
                      {endingThisTwoWeeks.completed.map((item) => (
                        <div
                          key={item.event.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[#2B3D57]/60 bg-[#0E1625]/70 px-3 py-2 opacity-70"
                        >
                          <button
                            type="button"
                            onClick={() => setDetailEventId(item.event.id)}
                            className="flex items-center gap-2 min-w-0 text-left"
                          >
                            <span className="shrink-0 rounded bg-[#1A2940] px-1.5 py-0.5 text-[10px] text-[#9AABC2]">
                              {getGameShortLabel(item.game?.name)}
                            </span>
                            <span className="truncate text-xs text-[#9AABC2] line-through">
                              {item.event.name}
                            </span>
                          </button>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[10px] text-[#55BBA7]">
                              {USER_PROGRESS_LABELS[item.userProgress]}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void onChangeProgress(item.event.id, 'todo')
                              }
                              className="text-[11px] text-[#55B9CC] hover:underline"
                            >
                              復原
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* 右：這兩週新開 + 待公布日期提醒 */}
            <div className="space-y-4">
              <section className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-4">
                <div className="flex items-center justify-between pb-2.5 border-b border-[#2B3D57]/70">
                  <h2 className="text-sm font-semibold text-[#EDF3FC]">
                    這兩週新開
                  </h2>
                  <span className="text-xs font-medium text-[#8294F5]">
                    {startingSoonList.length} 筆
                  </span>
                </div>

                {startingSoonList.length === 0 ? (
                  <p className="py-5 text-center text-xs text-[#9AABC2]">
                    這兩週沒有新開啟的項目
                  </p>
                ) : (
                  <div className="mt-2.5 space-y-1.5">
                    {startingSoonList.map((item) => {
                      const localRange = formatEventDateRangeWithLocal(
                        item.event.startAt,
                        item.event.endAt
                      );
                      return (
                        <button
                          key={item.event.id}
                          type="button"
                          onClick={() => setDetailEventId(item.event.id)}
                          className="flex w-full items-center justify-between gap-3 rounded-xl border border-transparent bg-[#131F32]/85 px-3 py-2 text-left hover:border-[#2B3D57] transition-colors"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold text-[#EDF3FC]"
                                style={{
                                  backgroundColor: `${item.game?.color ?? '#8294F5'}35`,
                                  border: `1px solid ${item.game?.color ?? '#8294F5'}`,
                                }}
                              >
                                {getGameShortLabel(item.game?.name)}
                              </span>
                              <span className="truncate text-sm font-medium text-[#EDF3FC]">
                                {item.event.name}
                              </span>
                            </div>
                            {localRange.isConverted && (
                              <div className="mt-0.5 text-[11px] text-[#55B9CC] truncate">
                                {localRange.primaryText}
                              </div>
                            )}
                          </div>
                          <div className="shrink-0">
                            <CountdownBadge
                              text={item.countdown.primaryText}
                              urgency={item.countdown.urgency}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              {unknownDateEvents.length > 0 && (
                <section className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-4">
                  <div className="flex items-center justify-between pb-2.5 border-b border-[#2B3D57]/70">
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#EDF3FC]">
                      <HelpCircle className="h-4 w-4 text-[#E4B65F]" />
                      尚未公布日期（待補齊）
                    </span>
                    <span className="text-xs font-medium text-[#E4B65F]">
                      {unknownDateEvents.length} 筆
                    </span>
                  </div>
                  <div className="mt-2.5 space-y-1.5">
                    {unknownDateEvents.map((item) => (
                      <div
                        key={item.event.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-[#131F32]/85 px-3 py-2 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => setDetailEventId(item.event.id)}
                          className="flex items-center gap-2 min-w-0 text-left"
                        >
                          <span className="shrink-0 rounded bg-[#1A2940] px-1.5 py-0.5 text-[10px] text-[#9AABC2]">
                            {getGameShortLabel(item.game?.name)}
                          </span>
                          <span className="truncate font-medium text-[#EDF3FC] hover:text-[#55B9CC]">
                            {item.event.name}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditEvent(item.event)}
                          className="shrink-0 rounded-md border border-[#2B3D57] bg-[#1A2940] px-2 py-0.5 text-[11px] text-[#55B9CC] hover:border-[#55B9CC]"
                        >
                          補填
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          </div>
        </>
      )}

      {/* 點擊活動看詳情／快速進度／複製下期／編輯 */}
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