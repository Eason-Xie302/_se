import { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  CopyPlus,
  ExternalLink,
  EyeOff,
  Globe,
  History,
  Info,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SkipForward,
  Sparkles,
  Swords,
  Ticket,
  Trash2,
} from 'lucide-react';
import { useSharedFilter } from '../context/FilterContext';
import {
  CYCLE_OFFSET_PRESETS,
  DEFAULT_TIMEZONE,
  EVENT_CATEGORY_GROUP_OPTIONS,
  USER_PROGRESS_LABELS,
  getGameShortLabel,
} from '../core/constants';
import {
  formatElapsedDaysText,
  formatEventDateRangeWithLocal,
} from '../core/dateUtils';
import { filterAndSortEvents } from '../core/eventLogic';
import type {
  EnrichedGameEvent,
  EventCategoryGroup,
  EventSortOption,
  Game,
  GameEvent,
  UserEventProgress,
} from '../core/types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EventDetailModal } from '../components/EventDetailModal';
import {
  FilterSidebar,
  FilterTriggerButton,
} from '../components/FilterSidebar';
import {
  CountdownBadge,
  EventTypeBadge,
  GameBadge,
  StatusBadge,
} from '../components/StatusBadge';

interface EventsPageProps {
  games: Game[];
  enrichedEvents: EnrichedGameEvent[];
  now: Date;
  onOpenNewEvent: () => void;
  onEditEvent: (event: GameEvent) => void;
  onDeleteEvent: (eventId: string) => Promise<void>;
  onChangeProgress: (
    eventId: string,
    progress: UserEventProgress
  ) => Promise<void>;
  onDuplicateNextCycle: (event: GameEvent, offsetDays: number) => void;
  onNavigateToGames: () => void;
}

const SORT_OPTIONS: readonly { value: EventSortOption; label: string }[] = [
  { value: 'end_asc', label: '結束時間（急迫優先）' },
  { value: 'start_asc', label: '開始時間（由早到晚）' },
  { value: 'start_desc', label: '開始時間（由晚到早）' },
  { value: 'updated_desc', label: '最近更新時間' },
  { value: 'name_asc', label: '活動名稱（A → Z）' },
];

const GROUP_HEADER_META: Record<
  EventCategoryGroup,
  { label: string; color: string; icon: typeof Ticket }
> = {
  banner: { label: '卡池', color: '#8294F5', icon: Ticket },
  event: { label: '活動', color: '#55B9CC', icon: Sparkles },
  challenge: { label: '高難挑戰', color: '#E47B88', icon: Swords },
};

export function EventsPage({
  games,
  enrichedEvents,
  now,
  onOpenNewEvent,
  onEditEvent,
  onDeleteEvent,
  onChangeProgress,
  onDuplicateNextCycle,
  onNavigateToGames,
}: EventsPageProps) {
  const {
    filter,
    hasActiveFilter,
    setSearchQuery,
    setSelectedGameIds,
    toggleGameId,
    setCategoryGroup,
    toggleHideCompletedOrSkipped,
    setSortBy,
    resetFilters,
  } = useSharedFilter();

  const [groupedDisplay, setGroupedDisplay] = useState<boolean>(true);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [deletingEvent, setDeletingEvent] = useState<GameEvent | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [detailEventId, setDetailEventId] = useState<string | null>(null);
  const [cyclePickerEventId, setCyclePickerEventId] = useState<string | null>(
    null
  );
  const [customCycleDays, setCustomCycleDays] = useState<string>('14');

  const activeGames = useMemo(() => games.filter((g) => g.isActive), [games]);
  const activeGameIds = useMemo(
    () => activeGames.map((g) => g.id),
    [activeGames]
  );
  const effectiveSelectedGameIds = filter.selectedGameIds ?? activeGameIds;

  // 計算不限制三大分組時的基礎篩選結果（用於頂部分類分頁筆數）
  const baseFiltered = useMemo(
    () =>
      filterAndSortEvents(
        enrichedEvents,
        { ...filter, categoryGroup: 'all' },
        now,
        DEFAULT_TIMEZONE
      ),
    [enrichedEvents, filter, now]
  );

  const groupCounts = useMemo(() => {
    const counts: Record<EventCategoryGroup, number> = {
      banner: 0,
      event: 0,
      challenge: 0,
    };
    for (const item of baseFiltered) {
      counts[item.categoryGroup] += 1;
    }
    return counts;
  }, [baseFiltered]);

  const filteredEvents = useMemo(() => {
    if (filter.categoryGroup === 'all') return baseFiltered;
    return baseFiltered.filter(
      (item) => item.categoryGroup === filter.categoryGroup
    );
  }, [baseFiltered, filter.categoryGroup]);

  const activeDetailItem = useMemo(() => {
    if (!detailEventId) return null;
    return (
      enrichedEvents.find((item) => item.event.id === detailEventId) ?? null
    );
  }, [enrichedEvents, detailEventId]);

  const handleConfirmDelete = async () => {
    if (!deletingEvent) return;
    setIsDeleting(true);
    try {
      await onDeleteEvent(deletingEvent.id);
      setDeletingEvent(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleQuickProgress = (
    eventId: string,
    current: UserEventProgress,
    target: 'done' | 'skipped'
  ) => {
    const next: UserEventProgress = current === target ? 'todo' : target;
    void onChangeProgress(eventId, next);
  };

  const handleTriggerCustomDuplicate = (event: GameEvent) => {
    const parsed = Number.parseInt(customCycleDays, 10);
    const safeDays =
      !Number.isNaN(parsed) && parsed >= 1 && parsed <= 365 ? parsed : 14;
    setCyclePickerEventId(null);
    onDuplicateNextCycle(event, safeDays);
  };

  const renderEventCard = (item: EnrichedGameEvent) => {
    const {
      event,
      game,
      version,
      effectiveStatus,
      countdown,
      isEndingSoon,
      hasUnknownDate,
      userProgress,
      isCompletedOrSkipped,
    } = item;
    const localRange = formatEventDateRangeWithLocal(
      event.startAt,
      event.endAt
    );
    const elapsedText = formatElapsedDaysText(countdown.elapsedDays);
    const isCycleOpen = cyclePickerEventId === event.id;

    return (
      <article
        key={event.id}
        className={`rounded-2xl border p-4 sm:p-5 transition-colors ${
          isCompletedOrSkipped
            ? 'border-[#2B3D57]/60 bg-[#131F32]/75 opacity-65'
            : countdown.urgency === 'critical'
              ? 'border-[#E47B88]/60 bg-[#1A2940]'
              : 'border-[#2B3D57] bg-[#1A2940] hover:border-[#8294F5]/50'
        }`}
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          {/* 左側主資訊 */}
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <GameBadge game={game} />
              <EventTypeBadge type={event.type} />
              <StatusBadge
                status={effectiveStatus}
                isEndingSoon={isEndingSoon}
              />
              {isCompletedOrSkipped && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                    userProgress === 'done'
                      ? 'border-[#55BBA7]/45 bg-[#55BBA7]/15 text-[#55BBA7]'
                      : 'border-[#8492A6]/45 bg-[#8492A6]/15 text-[#9AABC2]'
                  }`}
                >
                  {USER_PROGRESS_LABELS[userProgress]}
                </span>
              )}
              {version && (
                <span className="inline-flex items-center gap-1 rounded-md border border-[#2B3D57] bg-[#131F32] px-2 py-0.5 text-[11px] text-[#9AABC2]">
                  <History className="h-3 w-3 text-[#8294F5]" />
                  {version.name}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setDetailEventId(event.id)}
                className={`text-left text-base font-semibold hover:text-[#55B9CC] transition-colors ${
                  isCompletedOrSkipped
                    ? 'line-through text-[#9AABC2]'
                    : 'text-[#EDF3FC]'
                }`}
              >
                {event.name}
              </button>
              {event.officialUrl && (
                <a
                  href={event.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-[#2B3D57] bg-[#131F32] px-2 py-0.5 text-[11px] text-[#55B9CC] hover:border-[#55B9CC]/60"
                >
                  官方公告
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarClock className="h-3.5 w-3.5 text-[#9AABC2]/75" />
                  <span
                    className={
                      hasUnknownDate
                        ? 'text-[#E4B65F]'
                        : localRange.isConverted
                          ? 'font-medium text-[#EDF3FC]'
                          : 'text-[#9AABC2]'
                    }
                  >
                    {localRange.primaryText}
                  </span>
                </span>

                {elapsedText && !isCompletedOrSkipped && (
                  <span className="text-[#55BBA7] font-medium">
                    {elapsedText}
                  </span>
                )}

                {countdown.isStartingSoon && !isCompletedOrSkipped && (
                  <span className="text-[#8294F5] font-medium">
                    未來 7 天內開始
                  </span>
                )}
              </div>

              {localRange.isConverted && localRange.originalText && (
                <div className="inline-flex items-center gap-1 text-[11px] text-[#55B9CC]">
                  <Globe className="h-3 w-3 shrink-0" />
                  原伺服器時間：{localRange.originalText}
                </div>
              )}
            </div>

            {event.notes && (
              <p className="text-xs leading-relaxed text-[#9AABC2] whitespace-pre-line">
                {event.notes}
              </p>
            )}
          </div>

          {/* 右側精準倒數、進度一鍵切換與操作鈕 */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#2B3D57]/70 pt-3 lg:flex-col lg:items-end lg:border-t-0 lg:pt-0 shrink-0">
            <CountdownBadge
              text={
                isCompletedOrSkipped
                  ? `${USER_PROGRESS_LABELS[userProgress]}（${countdown.primaryText}）`
                  : countdown.primaryText
              }
              urgency={countdown.urgency}
            />

            {/* 一鍵切換個人進度 */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  handleQuickProgress(event.id, userProgress, 'done')
                }
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  userProgress === 'done'
                    ? 'border-[#55BBA7] bg-[#55BBA7]/20 text-[#55BBA7]'
                    : 'border-[#2B3D57] bg-[#131F32] text-[#9AABC2] hover:border-[#55BBA7]/60 hover:text-[#55BBA7]'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {userProgress === 'done' ? '已清完' : '標記清完'}
              </button>

              <button
                type="button"
                onClick={() =>
                  handleQuickProgress(event.id, userProgress, 'skipped')
                }
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  userProgress === 'skipped'
                    ? 'border-[#8492A6] bg-[#8492A6]/25 text-[#EDF3FC]'
                    : 'border-[#2B3D57] bg-[#131F32] text-[#9AABC2] hover:border-[#8492A6] hover:text-[#EDF3FC]'
                }`}
              >
                <SkipForward className="h-3.5 w-3.5" />
                {userProgress === 'skipped' ? '已跳過' : '跳過'}
              </button>

              <button
                type="button"
                onClick={() =>
                  setCyclePickerEventId(isCycleOpen ? null : event.id)
                }
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  isCycleOpen
                    ? 'border-[#55B9CC] bg-[#55B9CC]/20 text-[#55B9CC]'
                    : 'border-[#2B3D57] bg-[#131F32] text-[#55B9CC] hover:border-[#55B9CC]/60'
                }`}
              >
                <CopyPlus className="h-3.5 w-3.5" />
                下期
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDetailEventId(event.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#2B3D57] bg-[#131F32] px-2.5 py-1.5 text-xs font-medium text-[#9AABC2] hover:border-[#55B9CC] hover:text-[#EDF3FC] transition-colors"
              >
                <Info className="h-3.5 w-3.5" />
                詳情
              </button>
              <button
                type="button"
                onClick={() => onEditEvent(event)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#2B3D57] bg-[#131F32] px-2.5 py-1.5 text-xs font-medium text-[#EDF3FC] hover:border-[#8294F5] transition-colors"
              >
                <Pencil className="h-3.5 w-3.5" />
                編輯
              </button>
              <button
                type="button"
                onClick={() => setDeletingEvent(event)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E47B88]/35 bg-[#E47B88]/10 px-2.5 py-1.5 text-xs font-medium text-[#E47B88] hover:bg-[#E47B88]/20 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
                刪除
              </button>
            </div>
          </div>
        </div>

        {/* 展開式「複製至下期」快速週期條 */}
        {isCycleOpen && (
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#55B9CC]/40 bg-[#0E1625]/85 px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-[#55B9CC]">
                複製至下期（平移日期並重設進度）：
              </span>
              {CYCLE_OFFSET_PRESETS.map((preset) => (
                <button
                  key={preset.days}
                  type="button"
                  title={preset.hint}
                  onClick={() => {
                    setCyclePickerEventId(null);
                    onDuplicateNextCycle(event, preset.days);
                  }}
                  className="rounded-lg border border-[#2B3D57] bg-[#1A2940] px-2.5 py-1 font-medium text-[#EDF3FC] hover:border-[#55B9CC] hover:text-[#55B9CC] transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[#9AABC2]">自訂</span>
              <input
                type="number"
                min={1}
                max={365}
                value={customCycleDays}
                onChange={(e) => setCustomCycleDays(e.target.value)}
                aria-label="自訂平移天數"
                className="w-14 rounded-lg border border-[#2B3D57] bg-[#1A2940] px-2 py-1 text-center text-xs text-[#EDF3FC] focus:border-[#55B9CC] focus:outline-none"
              />
              <span className="text-[#9AABC2]">天</span>
              <button
                type="button"
                onClick={() => handleTriggerCustomDuplicate(event)}
                className="rounded-lg bg-[#55B9CC] px-2.5 py-1 font-semibold text-[#0E1625] hover:bg-[#69C7D9]"
              >
                套用
              </button>
            </div>
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="space-y-4">
      {/* 標題列 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#EDF3FC]">
            活動列表
          </h1>
          <p className="mt-1 text-sm text-[#9AABC2]">
            支援一鍵標記「已清完／跳過」、週期高難「複製至下期」與跨時區本地時間換算。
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
            onClick={onOpenNewEvent}
            disabled={games.length === 0}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#8294F5] px-4 py-2 text-xs font-semibold text-[#0E1625] shadow-md shadow-[#8294F5]/20 hover:bg-[#93A3F8] transition-colors disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            新增活動
          </button>
        </div>
      </div>

      {/* 尚未建立遊戲提示 */}
      {games.length === 0 && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-[#E4B65F]/40 bg-[#E4B65F]/10 p-4 sm:flex-row sm:items-center">
          <div className="text-sm text-[#E4B65F]">
            尚未建立任何遊戲，請先新增遊戲後再建立對應的活動排程。
          </div>
          <button
            type="button"
            onClick={onNavigateToGames}
            className="shrink-0 rounded-xl border border-[#E4B65F]/50 bg-[#E4B65F]/20 px-3.5 py-1.5 text-xs font-medium text-[#EDF3FC] hover:bg-[#E4B65F]/30"
          >
            前往遊戲管理
          </button>
        </div>
      )}

      {/* 頂部分類分頁 + 快捷遊戲膠囊 + 隱藏已清完 + 搜尋與排序 */}
      <div className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCategoryGroup('all')}
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                filter.categoryGroup === 'all'
                  ? 'border-[#8294F5] bg-[#8294F5]/20 text-[#EDF3FC]'
                  : 'border-[#2B3D57] bg-[#131F32] text-[#9AABC2] hover:text-[#EDF3FC]'
              }`}
            >
              全部分類
              <span className="rounded-md bg-[#0E1625] px-1.5 py-0.5 text-[10px]">
                {baseFiltered.length}
              </span>
            </button>

            {EVENT_CATEGORY_GROUP_OPTIONS.map((opt) => {
              const active = filter.categoryGroup === opt.value;
              const meta = GROUP_HEADER_META[opt.value];
              const Icon = meta.icon;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setCategoryGroup(opt.value)}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-[#8294F5] bg-[#8294F5]/20 text-[#EDF3FC]'
                      : 'border-[#2B3D57] bg-[#131F32] text-[#9AABC2] hover:text-[#EDF3FC]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" style={{ color: meta.color }} />
                  {opt.label}
                  <span className="rounded-md bg-[#0E1625] px-1.5 py-0.5 text-[10px]">
                    {groupCounts[opt.value]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleHideCompletedOrSkipped}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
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

            {filter.categoryGroup === 'all' && (
              <div className="inline-flex rounded-xl border border-[#2B3D57] bg-[#131F32] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setGroupedDisplay(true)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition-colors ${
                    groupedDisplay
                      ? 'bg-[#8294F5] text-[#0E1625]'
                      : 'text-[#9AABC2] hover:text-[#EDF3FC]'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  分區
                </button>
                <button
                  type="button"
                  onClick={() => setGroupedDisplay(false)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition-colors ${
                    !groupedDisplay
                      ? 'bg-[#8294F5] text-[#0E1625]'
                      : 'text-[#9AABC2] hover:text-[#EDF3FC]'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                  統一排序
                </button>
              </div>
            )}
          </div>
        </div>

        {/* 快捷遊戲列＋搜尋與排序 */}
        <div className="flex flex-col gap-3 border-t border-[#2B3D57]/80 pt-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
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
              </>
            )}

            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 rounded-lg border border-[#2B3D57] bg-[#131F32] px-2.5 py-1 text-xs text-[#55B9CC] hover:border-[#55B9CC]"
              >
                <RotateCcw className="h-3 w-3" />
                重設篩選
              </button>
            )}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1 sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9AABC2]/70" />
              <input
                type="text"
                value={filter.searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜尋活動、遊戲、版本或備註..."
                className="w-full rounded-xl border border-[#2B3D57] bg-[#131F32] py-2 pl-9 pr-3 text-xs text-[#EDF3FC] placeholder-[#9AABC2]/60 focus:border-[#8294F5] focus:outline-none"
              />
            </div>

            <select
              value={filter.sortBy}
              onChange={(e) => setSortBy(e.target.value as EventSortOption)}
              aria-label="排序方式"
              className="rounded-xl border border-[#2B3D57] bg-[#131F32] px-3 py-2 text-xs text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  排序：{opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 全寬度活動內容清單 */}
      {filteredEvents.length === 0 ? (
        <div className="rounded-2xl border border-[#2B3D57] bg-[#1A2940]/70 py-16 text-center">
          <p className="text-sm text-[#9AABC2]">
            {enrichedEvents.length === 0
              ? '目前還沒有任何活動紀錄，點擊右上角「新增活動」開始建立吧！'
              : '找不到符合目前篩選條件的活動。'}
          </p>
        </div>
      ) : filter.categoryGroup === 'all' && groupedDisplay ? (
        <div className="space-y-6">
          {(['banner', 'event', 'challenge'] as const).map((groupKey) => {
            const items = filteredEvents.filter(
              (i) => i.categoryGroup === groupKey
            );
            if (items.length === 0) return null;
            const meta = GROUP_HEADER_META[groupKey];
            const Icon = meta.icon;

            return (
              <section key={groupKey} className="space-y-3">
                <div className="flex items-center gap-2 border-b border-[#2B3D57] pb-2">
                  <Icon className="h-4 w-4" style={{ color: meta.color }} />
                  <h2 className="text-sm font-bold text-[#EDF3FC]">
                    {meta.label}
                  </h2>
                  <span className="rounded-md border border-[#2B3D57] bg-[#131F32] px-2 py-0.5 text-xs text-[#9AABC2]">
                    {items.length}
                  </span>
                </div>
                <div className="space-y-3">{items.map(renderEventCard)}</div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3">{filteredEvents.map(renderEventCard)}</div>
      )}

      {/* 進階複合篩選滑出抽屜 */}
      <FilterSidebar
        games={games}
        totalMatchedCount={filteredEvents.length}
        totalAllCount={enrichedEvents.length}
        isOpen={filterDrawerOpen}
        onClose={() => setFilterDrawerOpen(false)}
      />

      {/* 活動詳情彈窗 */}
      <EventDetailModal
        item={activeDetailItem}
        onClose={() => setDetailEventId(null)}
        onEdit={onEditEvent}
        onChangeProgress={onChangeProgress}
        onDuplicateNextCycle={onDuplicateNextCycle}
      />

      {/* 刪除活動確認視窗 */}
      <ConfirmDialog
        isOpen={deletingEvent !== null}
        title="確定要刪除此活動嗎？"
        description={
          deletingEvent
            ? `即將永久刪除活動「${deletingEvent.name}」，此操作無法復原。`
            : ''
        }
        confirmText="確定刪除"
        cancelText="取消"
        variant="danger"
        isLoading={isDeleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeletingEvent(null)}
      />
    </div>
  );
}