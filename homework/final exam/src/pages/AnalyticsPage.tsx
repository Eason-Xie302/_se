import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Flame,
  GanttChart,
  Gamepad2,
  Globe,
  Pencil,
  Plus,
  SkipForward,
  SlidersHorizontal,
  Timer,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { computeAnalyticsOverview } from '../core/analytics';
import {
  DEFAULT_TIMEZONE,
  USER_PROGRESS_LABELS,
  getGameShortLabel,
} from '../core/constants';
import {
  formatElapsedDaysText,
  formatEventDateRange,
  formatEventDateRangeWithLocal,
} from '../core/dateUtils';
import type {
  DailyOverlapPoint,
  EnrichedGameEvent,
  Game,
  GameEvent,
  UserEventProgress,
} from '../core/types';
import { EventDetailModal } from '../components/EventDetailModal';
import {
  CountdownBadge,
  EventTypeBadge,
  GameAvatar,
  StatusBadge,
} from '../components/StatusBadge';

interface AnalyticsPageProps {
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

interface DailyTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: DailyOverlapPoint }>;
}

function DailyOverlapTooltip({ active, payload }: DailyTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;

  return (
    <div className="max-w-xs rounded-xl border border-[#2B3D57] bg-[#131F32]/95 p-3 text-xs shadow-2xl">
      <div className="font-bold text-[#EDF3FC]">
        {point.dateStr.replace(/-/g, '/')}
      </div>
      <div className="mt-1.5 space-y-1 text-[#9AABC2]">
        <div className="flex items-center justify-between gap-4">
          <span>當日同時進行</span>
          <strong className="text-[#55B9CC]">{point.activeCount} 筆</strong>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span>當日截止</span>
          <strong
            className={
              point.endingCount >= 2 ? 'text-[#E47B88]' : 'text-[#EDF3FC]'
            }
          >
            {point.endingCount} 筆
          </strong>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span>當日新開</span>
          <strong className="text-[#8294F5]">{point.startingCount} 筆</strong>
        </div>
      </div>

      {point.endingEvents.length > 0 && (
        <div className="mt-2 border-t border-[#2B3D57] pt-2">
          <div className="text-[11px] font-semibold text-[#E47B88]">
            當日截止項目：
          </div>
          <ul className="mt-1 space-y-0.5 text-[11px] text-[#EDF3FC]/90">
            {point.endingEvents.slice(0, 4).map((item) => (
              <li key={item.event.id} className="truncate">
                · [{getGameShortLabel(item.game?.name)}] {item.event.name}
              </li>
            ))}
            {point.endingEvents.length > 4 && (
              <li className="text-[#9AABC2]">
                ...另有 {point.endingEvents.length - 4} 筆
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

export function AnalyticsPage({
  games,
  enrichedEvents,
  now,
  onOpenNewEvent,
  onEditEvent,
  onChangeProgress,
  onDuplicateNextCycle,
}: AnalyticsPageProps) {
  // 預設開啟雙重過濾：反映玩家真正要花時間打的「真實肝度」
  const [excludeBanners, setExcludeBanners] = useState(true);
  const [excludeCompletedOrSkipped, setExcludeCompletedOrSkipped] =
    useState(true);
  const [includeInactiveGames, setIncludeInactiveGames] = useState(false);
  const [detailEventId, setDetailEventId] = useState<string | null>(null);

  const scopedGames = useMemo(
    () => (includeInactiveGames ? games : games.filter((g) => g.isActive)),
    [games, includeInactiveGames]
  );

  const scopedEvents = useMemo(() => {
    if (includeInactiveGames) return enrichedEvents;
    const activeIds = new Set(scopedGames.map((g) => g.id));
    return enrichedEvents.filter((item) => activeIds.has(item.event.gameId));
  }, [enrichedEvents, scopedGames, includeInactiveGames]);

  const overview = useMemo(
    () =>
      computeAnalyticsOverview(
        scopedGames,
        scopedEvents,
        now,
        DEFAULT_TIMEZONE,
        {
          excludeBanners,
          excludeCompletedOrSkipped,
        }
      ),
    [
      scopedGames,
      scopedEvents,
      now,
      excludeBanners,
      excludeCompletedOrSkipped,
    ]
  );

  const activeDetailItem = useMemo(() => {
    if (!detailEventId) return null;
    return (
      enrichedEvents.find((item) => item.event.id === detailEventId) ?? null
    );
  }, [enrichedEvents, detailEventId]);

  const windowStartDate = overview.daily30Days[0]?.dateStr ?? '';
  const windowEndDate =
    overview.daily30Days[overview.daily30Days.length - 1]?.dateStr ?? '';
  const dailyDateStrings = useMemo(
    () => overview.daily30Days.map((d) => d.dateStr),
    [overview.daily30Days]
  );

  const hasAnyData = scopedGames.length > 0 || scopedEvents.length > 0;

  const handleQuickProgress = (
    eventId: string,
    current: UserEventProgress,
    target: 'done' | 'skipped'
  ) => {
    const next: UserEventProgress = current === target ? 'todo' : target;
    void onChangeProgress(eventId, next);
  };

  return (
    <div className="space-y-6">
      {/* 標題列（與側邊欄「倒數與肝度分析」一致） */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#EDF3FC]">
            倒數與肝度分析
          </h1>
          <p className="mt-1 text-sm text-[#9AABC2]">
            分析未來 30 天跨遊戲遊玩壓力、同日截止撞期與各遊戲精準倒數；預設排除不用肝的卡池與已清完項目。
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenNewEvent}
          disabled={games.length === 0}
          className="inline-flex items-center justify-center gap-2 self-start sm:self-auto rounded-xl bg-[#8294F5] px-4 py-2 text-sm font-semibold text-[#0E1625] shadow-md shadow-[#8294F5]/20 hover:bg-[#93A3F8] transition-colors disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          新增活動
        </button>
      </div>

      {/* 真實肝度過濾控制列 */}
      <section className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-4 space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#EDF3FC]">
            <SlidersHorizontal className="h-4 w-4 text-[#55B9CC]" />
            <span>肝度計算口徑</span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                excludeBanners
                  ? 'border-[#8294F5]/60 bg-[#8294F5]/18 text-[#EDF3FC]'
                  : 'border-[#2B3D57] bg-[#131F32] text-[#9AABC2]'
              }`}
            >
              <input
                type="checkbox"
                checked={excludeBanners}
                onChange={(e) => setExcludeBanners(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-[#2B3D57] bg-[#0E1625] accent-[#8294F5]"
              />
              排除卡池（只算要花時間打的活動與高難）
            </label>

            <label
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                excludeCompletedOrSkipped
                  ? 'border-[#55BBA7]/60 bg-[#55BBA7]/18 text-[#EDF3FC]'
                  : 'border-[#2B3D57] bg-[#131F32] text-[#9AABC2]'
              }`}
            >
              <input
                type="checkbox"
                checked={excludeCompletedOrSkipped}
                onChange={(e) => setExcludeCompletedOrSkipped(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-[#2B3D57] bg-[#0E1625] accent-[#55BBA7]"
              />
              排除已清完／已跳過
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#2B3D57] bg-[#131F32] px-3 py-1.5 text-xs text-[#9AABC2]">
              <input
                type="checkbox"
                checked={includeInactiveGames}
                onChange={(e) => setIncludeInactiveGames(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-[#2B3D57] bg-[#0E1625] accent-[#55B9CC]"
              />
              包含已隱藏遊戲
            </label>
          </div>
        </div>

        {(overview.excludedBannerCount > 0 ||
          overview.excludedCompletedCount > 0) && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[#2B3D57]/70 pt-2.5 text-[11px] text-[#9AABC2]">
            <span>目前圖表已自動濾除：</span>
            {overview.excludedBannerCount > 0 && (
              <span className="rounded-md border border-[#8294F5]/35 bg-[#8294F5]/10 px-2 py-0.5 text-[#8294F5]">
                卡池 {overview.excludedBannerCount} 筆
              </span>
            )}
            {overview.excludedCompletedCount > 0 && (
              <span className="rounded-md border border-[#55BBA7]/35 bg-[#55BBA7]/10 px-2 py-0.5 text-[#55BBA7]">
                已清完／跳過 {overview.excludedCompletedCount} 筆
              </span>
            )}
            <span>（可隨時取消上方勾選切回全部檢視）</span>
          </div>
        )}
      </section>

      {!hasAnyData ? (
        <div className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] py-16 text-center">
          <BarChart3 className="mx-auto h-10 w-10 text-[#9AABC2]/50" />
          <p className="mt-3 text-sm text-[#9AABC2]">
            目前尚無遊戲或活動資料可供分析，請先建立資料或至首頁載入範例資料。
          </p>
        </div>
      ) : (
        <>
          {/* 頂部 4 張玩家直覺肝度指標卡 */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {/* 1. 目前進行中 */}
            <div className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#9AABC2]">
                  {excludeCompletedOrSkipped
                    ? '目前進行中（待肝）'
                    : '目前進行中活動'}
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#55BBA7]/35 bg-[#55BBA7]/15 text-[#55BBA7]">
                  <Activity className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3 text-3xl font-bold text-[#55BBA7]">
                {overview.currentConcurrentOngoing}
              </div>
              <div className="mt-1 text-xs text-[#9AABC2]/80">
                未來 7 天內截止：{overview.ending7Days.length} 筆
              </div>
            </div>

            {/* 2. 最忙單日活動數（肝度高峰） */}
            <div className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#9AABC2]">
                  最忙單日活動數（肝度高峰）
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#8294F5]/35 bg-[#8294F5]/15 text-[#8294F5]">
                  <Flame className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3 text-3xl font-bold text-[#EDF3FC]">
                {overview.peakOverlapMaxCount}
              </div>
              <div className="mt-1 truncate text-xs text-[#8294F5]">
                {overview.peakOverlapDays.length > 0
                  ? `高峰日：${overview.peakOverlapDays
                      .slice(0, 3)
                      .map((d) => d.shortLabel)
                      .join('、')}${
                      overview.peakOverlapDays.length > 3
                        ? ` 等 ${overview.peakOverlapDays.length} 天`
                        : ''
                    }`
                  : '未來 30 天無待處理重疊'}
              </div>
            </div>

            {/* 3. 同日多筆截止（撞期警告） */}
            <div className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#9AABC2]">
                  同日多筆截止（撞期天數）
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E47B88]/40 bg-[#E47B88]/15 text-[#E47B88]">
                  <AlertTriangle className="h-4 w-4" />
                </span>
              </div>
              <div
                className={`mt-3 text-3xl font-bold ${
                  overview.multiDeadlineDays.length > 0
                    ? 'text-[#E47B88]'
                    : 'text-[#EDF3FC]'
                }`}
              >
                {overview.multiDeadlineDays.length}
                <span className="ml-1 text-sm font-normal text-[#9AABC2]">
                  天
                </span>
              </div>
              <div className="mt-1 truncate text-xs text-[#9AABC2]/80">
                {overview.multiDeadlineDays.length > 0
                  ? `最近撞期：${overview.multiDeadlineDays[0].shortLabel}（${overview.multiDeadlineDays[0].endingCount} 筆同日截止）`
                  : '未來 30 天無多筆同日截止'}
              </div>
            </div>

            {/* 4. 未來 30 天排程數 */}
            <div className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#9AABC2]">
                  未來 30 天涵蓋排程
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#55B9CC]/35 bg-[#55B9CC]/15 text-[#55B9CC]">
                  <CalendarClock className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3 text-3xl font-bold text-[#EDF3FC]">
                {overview.activeOrStartingIn30DaysCount}
              </div>
              <div className="mt-1 text-xs text-[#9AABC2]/80">
                未來 7 天即將開始：{overview.upcoming7Days.length} 筆
              </div>
            </div>
          </div>

          {/* 圖表區第一列：未來 30 天每日肝度分布 */}
          <section className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-5 space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-[#EDF3FC]">
                  未來 30 天每日肝度分布（同時進行活動數）
                </h2>
                <p className="mt-0.5 text-xs text-[#9AABC2]">
                  珊瑚紅代表當日有 2 筆以上活動同日截止（建議提前收尾），霧藍紫代表這 30 天最忙的肝度高峰日。
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#9AABC2]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#55B9CC]" />
                  一般日
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#8294F5]" />
                  肝度高峰日
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#E47B88]" />
                  多筆同日截止
                </span>
              </div>
            </div>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={overview.daily30Days}
                  margin={{ top: 10, right: 12, left: -16, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#2B3D57"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="shortLabel"
                    tick={{ fill: '#9AABC2', fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: '#2B3D57' }}
                    interval={2}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#9AABC2', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#22334D', opacity: 0.45 }}
                    content={<DailyOverlapTooltip />}
                  />
                  <Bar
                    dataKey="activeCount"
                    name="同時進行中"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={26}
                  >
                    {overview.daily30Days.map((entry) => {
                      const isMultiDeadline = entry.endingCount >= 2;
                      const isPeak =
                        overview.peakOverlapMaxCount > 0 &&
                        entry.activeCount === overview.peakOverlapMaxCount;

                      const fillColor = isMultiDeadline
                        ? '#E47B88'
                        : isPeak
                          ? '#8294F5'
                          : '#55B9CC';

                      return <Cell key={entry.dateStr} fill={fillColor} />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* 肝度高峰日與同日截止撞期明細 */}
            <div className="grid grid-cols-1 gap-4 border-t border-[#2B3D57]/80 pt-4 lg:grid-cols-2">
              <div className="rounded-xl border border-[#2B3D57] bg-[#131F32] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#8294F5]">
                  <Flame className="h-4 w-4" />
                  最忙單日（肝度高峰日）
                </div>
                {overview.peakOverlapDays.length === 0 ? (
                  <p className="mt-2 text-xs text-[#9AABC2]">
                    目前口徑下未來 30 天沒有已知日期的待處理活動，十分悠閒！
                  </p>
                ) : (
                  <div className="mt-2.5 space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                      {overview.peakOverlapDays.slice(0, 8).map((day) => (
                        <span
                          key={day.dateStr}
                          className="rounded-lg border border-[#8294F5]/40 bg-[#8294F5]/15 px-2.5 py-1 text-xs font-medium text-[#EDF3FC]"
                        >
                          {day.dateStr.replace(/-/g, '/')}（{day.activeCount}{' '}
                          項）
                        </span>
                      ))}
                      {overview.peakOverlapDays.length > 8 && (
                        <span className="px-1.5 py-1 text-xs text-[#9AABC2]">
                          ...共 {overview.peakOverlapDays.length} 天並列
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#9AABC2]">
                      建議在這些最忙日子之前，先把耗時的限時劇情或週期高難關卡提前清掉。
                    </p>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[#2B3D57] bg-[#131F32] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#E47B88]">
                  <AlertTriangle className="h-4 w-4" />
                  多筆活動同一天結束（撞期截止日）
                </div>
                {overview.multiDeadlineDays.length === 0 ? (
                  <p className="mt-2 text-xs text-[#9AABC2]">
                    目前口徑下未來 30 天沒有 2 筆以上活動在同一天截止，節奏很平穩。
                  </p>
                ) : (
                  <ul className="mt-2.5 space-y-2">
                    {overview.multiDeadlineDays.map((day) => (
                      <li
                        key={day.dateStr}
                        className="rounded-lg border border-[#E47B88]/35 bg-[#E47B88]/10 px-3 py-2 text-xs"
                      >
                        <div className="flex items-center justify-between font-semibold text-[#E47B88]">
                          <span>{day.dateStr.replace(/-/g, '/')}</span>
                          <span>同日截止 {day.endingCount} 筆</span>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {day.endingEvents.map((ev) => (
                            <button
                              key={ev.event.id}
                              type="button"
                              onClick={() => setDetailEventId(ev.event.id)}
                              className="rounded-md border border-[#2B3D57] bg-[#0E1625]/80 px-2 py-0.5 text-[11px] text-[#EDF3FC] hover:border-[#E47B88]"
                            >
                              [{getGameShortLabel(ev.game?.name)}]{' '}
                              {ev.event.name}
                            </button>
                          ))}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>

          {/* 圖表區第二列：各遊戲活動負擔比較圖 */}
          <section className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Gamepad2 className="h-5 w-5 text-[#55B9CC]" />
              <div>
                <h2 className="text-base font-semibold text-[#EDF3FC]">
                  各遊戲活動負擔比較
                </h2>
                <p className="text-xs text-[#9AABC2]">
                  依目前肝度口徑比較各款遊戲的進行中、即將開始、日期未定與已結束筆數
                </p>
              </div>
            </div>

            {overview.gameComparisons.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#9AABC2]">
                尚無可比較的啟用中遊戲。
              </p>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={overview.gameComparisons}
                    margin={{ top: 10, right: 16, left: -12, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#2B3D57"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="gameName"
                      tick={{ fill: '#EDF3FC', fontSize: 12 }}
                      tickLine={false}
                      axisLine={{ stroke: '#2B3D57' }}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: '#9AABC2', fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: '#22334D', opacity: 0.45 }}
                      contentStyle={{
                        backgroundColor: '#131F32',
                        borderColor: '#2B3D57',
                        borderRadius: '0.75rem',
                        color: '#EDF3FC',
                        fontSize: '12px',
                      }}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: '12px', color: '#9AABC2' }}
                    />
                    <Bar
                      dataKey="ongoingCount"
                      name="進行中"
                      stackId="a"
                      fill="#55BBA7"
                      maxBarSize={44}
                    />
                    <Bar
                      dataKey="upcomingCount"
                      name="即將開始"
                      stackId="a"
                      fill="#8294F5"
                      maxBarSize={44}
                    />
                    <Bar
                      dataKey="unknownCount"
                      name="日期未定"
                      stackId="a"
                      fill="#E4B65F"
                      maxBarSize={44}
                    />
                    <Bar
                      dataKey="endedCount"
                      name="已結束"
                      stackId="a"
                      fill="#8492A6"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={44}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          {/* 未來 30 天活動期間時間軸檢視 */}
          <section className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <GanttChart className="h-5 w-5 text-[#8294F5]" />
              <div>
                <h2 className="text-base font-semibold text-[#EDF3FC]">
                  未來 30 天排程時間軸
                </h2>
                <p className="text-xs text-[#9AABC2]">
                  範圍：{windowStartDate.replace(/-/g, '/')} ～{' '}
                  {windowEndDate.replace(/-/g, '/')}（點擊條狀可查看詳情、打勾清完或複製下期）
                </p>
              </div>
            </div>

            {overview.timeline30DaysEvents.length === 0 ? (
              <div className="rounded-xl border border-[#2B3D57] bg-[#131F32] py-10 text-center text-xs text-[#9AABC2]">
                目前過濾口徑下，未來 30 天內沒有已知日期的待處理排程。
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#2B3D57] bg-[#131F32]">
                <div className="min-w-[780px]">
                  <div className="flex border-b border-[#2B3D57] bg-[#0E1625]/70">
                    <div className="w-56 shrink-0 border-r border-[#2B3D57] px-3.5 py-2 text-xs font-semibold text-[#9AABC2]">
                      遊戲 / 活動
                    </div>
                    <div className="flex-1 grid grid-cols-6">
                      {[0, 5, 10, 15, 20, 25].map((idx) => (
                        <div
                          key={idx}
                          className="border-r border-[#2B3D57]/50 px-2 py-2 text-[11px] text-[#9AABC2] last:border-r-0"
                        >
                          {idx === 0
                            ? `今天 (${overview.daily30Days[idx]?.shortLabel ?? ''})`
                            : (overview.daily30Days[idx]?.shortLabel ?? '')}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="divide-y divide-[#2B3D57]/55">
                    {overview.timeline30DaysEvents.map((item) => {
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
                      const rawStart = hasStart
                        ? event.startAt.date!
                        : event.endAt.date!;
                      const rawEnd = hasEnd
                        ? event.endAt.date!
                        : event.startAt.date!;

                      const clampedStart =
                        rawStart < windowStartDate ? windowStartDate : rawStart;
                      const clampedEnd =
                        rawEnd > windowEndDate ? windowEndDate : rawEnd;

                      const startIdx = Math.max(
                        0,
                        dailyDateStrings.indexOf(clampedStart)
                      );
                      const endIdx = Math.max(
                        startIdx,
                        dailyDateStrings.indexOf(clampedEnd)
                      );

                      const leftPct = (startIdx / 30) * 100;
                      const widthPct = ((endIdx - startIdx + 1) / 30) * 100;
                      const barColor = isCompletedOrSkipped
                        ? '#8492A6'
                        : (game?.color ?? '#8294F5');
                      const isPartial = !hasStart || !hasEnd;

                      return (
                        <div
                          key={event.id}
                          className={`flex items-stretch hover:bg-[#1A2940]/60 transition-colors ${
                            isCompletedOrSkipped ? 'opacity-55' : ''
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setDetailEventId(event.id)}
                            className="w-56 shrink-0 border-r border-[#2B3D57] px-3.5 py-2.5 text-left group"
                          >
                            <div className="flex items-center gap-1.5 text-[11px] text-[#9AABC2]">
                              <span
                                className="shrink-0 rounded px-1 py-0.5 text-[9px] font-bold text-[#EDF3FC]"
                                style={{
                                  backgroundColor: `${barColor}40`,
                                  border: `1px solid ${barColor}`,
                                }}
                              >
                                {getGameShortLabel(game?.name)}
                              </span>
                              <span className="truncate">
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
                          </button>

                          <div className="relative flex-1 py-2.5">
                            <div className="pointer-events-none absolute inset-0 grid grid-cols-6">
                              {[0, 1, 2, 3, 4, 5].map((i) => (
                                <div
                                  key={i}
                                  className="border-r border-[#2B3D57]/35 last:border-r-0"
                                />
                              ))}
                            </div>

                            <div className="relative flex h-7 items-center">
                              <button
                                type="button"
                                onClick={() => setDetailEventId(event.id)}
                                style={{
                                  left: `${leftPct}%`,
                                  width: `${Math.max(widthPct, 3.5)}%`,
                                  backgroundColor: `${barColor}30`,
                                  borderColor: isCompletedOrSkipped
                                    ? '#2B3D57'
                                    : countdown.urgency === 'critical'
                                      ? '#E47B88'
                                      : countdown.urgency === 'warning'
                                        ? '#E4B65F'
                                        : `${barColor}99`,
                                }}
                                className={`absolute z-10 flex h-6 items-center justify-between gap-2 overflow-hidden rounded-md border px-2 text-[11px] text-[#EDF3FC] transition-all hover:brightness-120 ${
                                  isPartial ? 'border-dashed' : ''
                                }`}
                                title={`${event.name}\n${formatEventDateRange(event.startAt, event.endAt, { includeTimezone: true })}\n${isCompletedOrSkipped ? USER_PROGRESS_LABELS[userProgress] : countdown.primaryText}`}
                              >
                                <span className="truncate font-medium">
                                  {isPartial
                                    ? `[${hasStart ? '始' : '止'}] `
                                    : ''}
                                  {isCompletedOrSkipped
                                    ? USER_PROGRESS_LABELS[userProgress]
                                    : countdown.primaryText}
                                </span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* 依遊戲分組的活動倒數一覽 */}
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <Timer className="h-5 w-5 text-[#55BBA7]" />
              <div>
                <h2 className="text-base font-semibold text-[#EDF3FC]">
                  依遊戲分組的精準倒數一覽
                </h2>
                <p className="text-xs text-[#9AABC2]">
                  跨時區活動自動換算本地時間；可直接打勾「已清完」即時更新上方肝度統計。
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {overview.countdownByGame.map((group) => (
                <div
                  key={group.game.id}
                  className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-5 space-y-3.5"
                >
                  <div className="flex items-center justify-between gap-3 border-b border-[#2B3D57]/80 pb-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <GameAvatar game={group.game} size="md" />
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-bold text-[#EDF3FC]">
                          {group.game.name}
                        </h3>
                        <div className="text-[11px] text-[#9AABC2]">
                          {group.game.region} · 進行中 {group.ongoingCount} 筆
                          {group.endingSoonCount > 0 && (
                            <span className="ml-1.5 text-[#E47B88]">
                              · {group.endingSoonCount} 筆即將結束
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <span className="rounded-md border border-[#2B3D57] bg-[#131F32] px-2 py-0.5 text-xs text-[#9AABC2]">
                      共 {group.items.length} 筆
                    </span>
                  </div>

                  {group.items.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#9AABC2]">
                      目前肝度口徑下此遊戲沒有待處理項目。
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {group.items.map((item) => {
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
                            className={`flex flex-col gap-2 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between ${
                              item.isCompletedOrSkipped
                                ? 'border-[#2B3D57]/50 bg-[#0E1625]/70 opacity-65'
                                : 'border-[#2B3D57]/80 bg-[#131F32]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setDetailEventId(item.event.id)}
                              className="min-w-0 flex-1 text-left group space-y-1"
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                <EventTypeBadge type={item.event.type} />
                                <StatusBadge
                                  status={item.effectiveStatus}
                                  isEndingSoon={item.isEndingSoon}
                                />
                              </div>
                              <div
                                className={`truncate text-sm font-medium group-hover:text-[#55B9CC] ${
                                  item.isCompletedOrSkipped
                                    ? 'line-through text-[#9AABC2]'
                                    : 'text-[#EDF3FC]'
                                }`}
                              >
                                {item.event.name}
                              </div>
                              <div className="flex flex-wrap items-center gap-x-3 text-[11px] text-[#9AABC2]">
                                <span>{localRange.primaryText}</span>
                                {elapsedText && !item.isCompletedOrSkipped && (
                                  <span className="text-[#55BBA7]">
                                    · {elapsedText}
                                  </span>
                                )}
                              </div>
                              {localRange.isConverted &&
                                localRange.originalText && (
                                  <div className="inline-flex items-center gap-1 text-[10px] text-[#55B9CC]">
                                    <Globe className="h-3 w-3 shrink-0" />
                                    原伺服器：{localRange.originalText}
                                  </div>
                                )}
                            </button>

                            <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-end shrink-0">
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
                                  title="標記為已清完"
                                  className={`rounded-md border p-1 transition-colors ${
                                    item.userProgress === 'done'
                                      ? 'border-[#55BBA7] bg-[#55BBA7]/20 text-[#55BBA7]'
                                      : 'border-[#2B3D57] bg-[#1A2940] text-[#9AABC2] hover:text-[#55BBA7]'
                                  }`}
                                >
                                  <CheckCircle2 className="h-3 w-3" />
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
                                  title="標記為已跳過"
                                  className={`rounded-md border p-1 transition-colors ${
                                    item.userProgress === 'skipped'
                                      ? 'border-[#8492A6] bg-[#8492A6]/25 text-[#EDF3FC]'
                                      : 'border-[#2B3D57] bg-[#1A2940] text-[#9AABC2] hover:text-[#EDF3FC]'
                                  }`}
                                >
                                  <SkipForward className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onEditEvent(item.event)}
                                  className="inline-flex items-center gap-1 text-[11px] text-[#9AABC2] hover:text-[#EDF3FC]"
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
                  )}
                </div>
              ))}
            </div>
          </section>
        </>
      )}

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