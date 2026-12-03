import { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Filter,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useSharedFilter } from '../context/FilterContext';
import { EVENT_STATUS_OPTIONS, EVENT_TYPE_OPTIONS } from '../core/constants';
import type { DateRangePreset, Game } from '../core/types';

interface FilterSidebarProps {
  games: Game[];
  totalMatchedCount: number;
  totalAllCount: number;
  /** 第 3.5 階段：全裝置統一可收合抽屜（釋放日曆與列表水平空間），同時相容舊屬性名 */
  isOpen?: boolean;
  onClose?: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

const DATE_PRESET_OPTIONS: readonly {
  value: DateRangePreset;
  label: string;
}[] = [
  { value: 'all', label: '所有日期' },
  { value: 'today', label: '今天' },
  { value: 'next_7_days', label: '未來 7 天' },
  { value: 'next_30_days', label: '未來 30 天' },
  { value: 'custom', label: '自訂日期區間' },
  { value: 'unknown', label: '尚未公布日期' },
];

export function FilterSidebar({
  games,
  totalMatchedCount,
  totalAllCount,
  isOpen,
  onClose,
  mobileOpen,
  onCloseMobile,
}: FilterSidebarProps) {
  const {
    filter,
    hasActiveFilter,
    setSelectedGameIds,
    toggleGameId,
    toggleEventType,
    clearEventTypes,
    toggleEventStatus,
    clearEventStatuses,
    setDatePreset,
    setCustomDateRange,
    toggleHideCompletedOrSkipped,
    resetFilters,
  } = useSharedFilter();

  const [gameSearch, setGameSearch] = useState('');
  const [gamesExpanded, setGamesExpanded] = useState(true);
  const [typesExpanded, setTypesExpanded] = useState(true);
  const [statusesExpanded, setStatusesExpanded] = useState(true);
  const [dateExpanded, setDateExpanded] = useState(true);

  const resolvedOpen = isOpen ?? mobileOpen ?? false;
  const resolvedClose = onClose ?? onCloseMobile ?? (() => {});

  const activeGameIds = useMemo(
    () => games.filter((g) => g.isActive).map((g) => g.id),
    [games]
  );

  const effectiveSelectedGameIds = filter.selectedGameIds ?? activeGameIds;

  const filteredGamesList = useMemo(() => {
    const q = gameSearch.trim().toLowerCase();
    const sorted = [...games].sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      return a.name.localeCompare(b.name, 'zh-Hant');
    });
    if (!q) return sorted;
    return sorted.filter(
      (g) =>
        g.name.toLowerCase().includes(q) || g.region.toLowerCase().includes(q)
    );
  }, [games, gameSearch]);

  if (!resolvedOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex"
      role="dialog"
      aria-modal="true"
      aria-label="進階複合篩選面板"
    >
      {/* 背景遮罩 */}
      <div
        className="fixed inset-0 bg-[#0E1625]/70 backdrop-blur-xs"
        onClick={resolvedClose}
        aria-hidden="true"
      />

      {/* 左側滑出抽屜（桌機與行動裝置統一可收合，把水平寬度完整還給日曆與列表） */}
      <aside className="relative z-10 flex h-full w-80 max-w-[90vw] p-3">
        <div className="flex h-full w-full flex-col rounded-2xl border border-[#2B3D57] bg-[#131F32] text-[#EDF3FC] shadow-2xl">
          {/* 標題與重設列 */}
          <div className="flex items-center justify-between border-b border-[#2B3D57] px-4 py-3.5">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-[#55B9CC]" />
              <span className="text-sm font-semibold text-[#EDF3FC]">
                進階複合篩選
              </span>
              <span className="rounded-md border border-[#2B3D57] bg-[#0E1625] px-1.5 py-0.5 text-[11px] text-[#9AABC2]">
                {totalMatchedCount}/{totalAllCount}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#2B3D57] bg-[#1A2940] px-2 py-1 text-[11px] text-[#9AABC2] hover:border-[#8294F5] hover:text-[#EDF3FC] transition-colors"
                >
                  <RotateCcw className="h-3 w-3" />
                  重設
                </button>
              )}
              <button
                type="button"
                onClick={resolvedClose}
                className="rounded-lg p-1 text-[#9AABC2] hover:bg-[#1A2940] hover:text-[#EDF3FC]"
                aria-label="關閉篩選面板"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* 可捲動篩選區段 */}
          <div className="flex-1 overflow-y-auto divide-y divide-[#2B3D57]/80">
            {/* 0. 個人進度篩選開關 */}
            <section className="p-4">
              <button
                type="button"
                onClick={toggleHideCompletedOrSkipped}
                className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                  filter.hideCompletedOrSkipped
                    ? 'border-[#55BBA7]/60 bg-[#55BBA7]/15 text-[#EDF3FC]'
                    : 'border-[#2B3D57] bg-[#0E1625]/70 text-[#9AABC2] hover:text-[#EDF3FC]'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2
                    className={`h-4 w-4 shrink-0 ${
                      filter.hideCompletedOrSkipped
                        ? 'text-[#55BBA7]'
                        : 'text-[#9AABC2]'
                    }`}
                  />
                  隱藏已清完／已跳過
                </span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                    filter.hideCompletedOrSkipped
                      ? 'bg-[#55BBA7] text-[#0E1625]'
                      : 'bg-[#1A2940] text-[#9AABC2]'
                  }`}
                >
                  {filter.hideCompletedOrSkipped ? '開啟' : '關閉'}
                </span>
              </button>
            </section>

            {/* 1. 動態遊戲篩選 */}
            <section className="p-4 space-y-3">
              <button
                type="button"
                onClick={() => setGamesExpanded((v) => !v)}
                className="flex w-full items-center justify-between text-left"
              >
                <span className="text-xs font-semibold text-[#EDF3FC]">
                  遊戲篩選（{effectiveSelectedGameIds.length}/{games.length}）
                </span>
                {gamesExpanded ? (
                  <ChevronUp className="h-4 w-4 text-[#9AABC2]" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[#9AABC2]" />
                )}
              </button>

              {gamesExpanded && (
                <div className="space-y-2.5">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9AABC2]/70" />
                    <input
                      type="text"
                      value={gameSearch}
                      onChange={(e) => setGameSearch(e.target.value)}
                      placeholder="搜尋遊戲名稱..."
                      className="w-full rounded-lg border border-[#2B3D57] bg-[#0E1625] py-1.5 pl-8 pr-2.5 text-xs text-[#EDF3FC] placeholder-[#9AABC2]/60 focus:border-[#8294F5] focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setSelectedGameIds(games.map((g) => g.id))}
                      className="rounded-md border border-[#2B3D57] bg-[#1A2940] px-2 py-0.5 text-[#EDF3FC] hover:border-[#8294F5]/60 transition-colors"
                    >
                      全選
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedGameIds(null)}
                      className="rounded-md border border-[#2B3D57] bg-[#1A2940] px-2 py-0.5 text-[#9AABC2] hover:text-[#EDF3FC] transition-colors"
                    >
                      僅啟用中
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedGameIds([])}
                      className="rounded-md border border-[#2B3D57] bg-[#0E1625] px-2 py-0.5 text-[#9AABC2] hover:text-[#E47B88] transition-colors"
                    >
                      取消全選
                    </button>
                  </div>

                  {filteredGamesList.length === 0 ? (
                    <div className="py-2 text-xs text-[#9AABC2]/75">
                      {games.length === 0 ? '尚未建立遊戲' : '找不到符合的遊戲'}
                    </div>
                  ) : (
                    <div className="max-h-52 space-y-1 overflow-y-auto pr-1">
                      {filteredGamesList.map((game) => {
                        const checked = effectiveSelectedGameIds.includes(
                          game.id
                        );
                        return (
                          <button
                            key={game.id}
                            type="button"
                            onClick={() => toggleGameId(game.id, activeGameIds)}
                            className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors ${
                              checked
                                ? 'border-[#8294F5]/45 bg-[#1A2940] text-[#EDF3FC]'
                                : 'border-transparent bg-[#0E1625]/50 text-[#9AABC2] hover:bg-[#1A2940]/60'
                            }`}
                          >
                            <span
                              className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border ${
                                checked
                                  ? 'border-[#8294F5] bg-[#8294F5] text-[#0E1625]'
                                  : 'border-[#2B3D57] bg-[#0E1625]'
                              }`}
                            >
                              {checked && (
                                <Check className="h-2.5 w-2.5 stroke-[3]" />
                              )}
                            </span>
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: game.color }}
                            />
                            <span className="truncate flex-1">{game.name}</span>
                            {!game.isActive && (
                              <span className="shrink-0 text-[10px] text-[#8492A6]">
                                隱藏
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* 2. 日期篩選 */}
            <section className="p-4 space-y-2.5">
              <button
                type="button"
                onClick={() => setDateExpanded((v) => !v)}
                className="flex w-full items-center justify-between text-left"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#EDF3FC]">
                  <Calendar className="h-3.5 w-3.5 text-[#55B9CC]" />
                  日期範圍
                </span>
                {dateExpanded ? (
                  <ChevronUp className="h-4 w-4 text-[#9AABC2]" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[#9AABC2]" />
                )}
              </button>

              {dateExpanded && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-1.5">
                    {DATE_PRESET_OPTIONS.map((opt) => {
                      const active = filter.datePreset === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setDatePreset(opt.value)}
                          className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors ${
                            active
                              ? 'border-[#8294F5] bg-[#8294F5]/20 text-[#EDF3FC]'
                              : 'border-[#2B3D57] bg-[#0E1625]/70 text-[#9AABC2] hover:text-[#EDF3FC]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {filter.datePreset === 'custom' && (
                    <div className="space-y-2 rounded-xl border border-[#2B3D57] bg-[#0E1625]/80 p-2.5">
                      <div>
                        <label className="mb-1 block text-[11px] text-[#9AABC2]">
                          開始日期
                        </label>
                        <input
                          type="date"
                          value={filter.customStartDate ?? ''}
                          onChange={(e) =>
                            setCustomDateRange(
                              e.target.value || null,
                              filter.customEndDate
                            )
                          }
                          className="w-full rounded-lg border border-[#2B3D57] bg-[#1A2940] px-2.5 py-1.5 text-xs text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-[#9AABC2]">
                          結束日期
                        </label>
                        <input
                          type="date"
                          value={filter.customEndDate ?? ''}
                          onChange={(e) =>
                            setCustomDateRange(
                              filter.customStartDate,
                              e.target.value || null
                            )
                          }
                          className="w-full rounded-lg border border-[#2B3D57] bg-[#1A2940] px-2.5 py-1.5 text-xs text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* 3. 活動類型多選 */}
            <section className="p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setTypesExpanded((v) => !v)}
                  className="flex flex-1 items-center justify-between text-left"
                >
                  <span className="text-xs font-semibold text-[#EDF3FC]">
                    活動類型
                    {filter.selectedTypes.length > 0 &&
                      `（已選 ${filter.selectedTypes.length}）`}
                  </span>
                  {typesExpanded ? (
                    <ChevronUp className="h-4 w-4 text-[#9AABC2]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#9AABC2]" />
                  )}
                </button>
              </div>

              {typesExpanded && (
                <div className="space-y-2">
                  {filter.selectedTypes.length > 0 && (
                    <button
                      type="button"
                      onClick={clearEventTypes}
                      className="text-[11px] text-[#55B9CC] hover:underline"
                    >
                      清除類型限制（顯示全部）
                    </button>
                  )}
                  <div className="grid grid-cols-2 gap-1.5">
                    {EVENT_TYPE_OPTIONS.map((opt) => {
                      const checked = filter.selectedTypes.includes(opt.value);
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => toggleEventType(opt.value)}
                          className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left text-xs transition-colors ${
                            checked
                              ? 'border-[#8294F5]/60 bg-[#8294F5]/18 text-[#EDF3FC]'
                              : 'border-[#2B3D57]/80 bg-[#0E1625]/60 text-[#9AABC2] hover:text-[#EDF3FC]'
                          }`}
                        >
                          <span
                            className={`flex h-3 w-3 shrink-0 items-center justify-center rounded border ${
                              checked
                                ? 'border-[#8294F5] bg-[#8294F5] text-[#0E1625]'
                                : 'border-[#2B3D57]'
                            }`}
                          >
                            {checked && (
                              <Check className="h-2 w-2 stroke-[3]" />
                            )}
                          </span>
                          <span className="truncate">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* 4. 活動狀態多選 */}
            <section className="p-4 space-y-2.5">
              <button
                type="button"
                onClick={() => setStatusesExpanded((v) => !v)}
                className="flex w-full items-center justify-between text-left"
              >
                <span className="text-xs font-semibold text-[#EDF3FC]">
                  活動狀態
                  {filter.selectedStatuses.length > 0 &&
                    `（已選 ${filter.selectedStatuses.length}）`}
                </span>
                {statusesExpanded ? (
                  <ChevronUp className="h-4 w-4 text-[#9AABC2]" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[#9AABC2]" />
                )}
              </button>

              {statusesExpanded && (
                <div className="space-y-2">
                  {filter.selectedStatuses.length > 0 && (
                    <button
                      type="button"
                      onClick={clearEventStatuses}
                      className="text-[11px] text-[#55B9CC] hover:underline"
                    >
                      清除狀態限制（顯示全部）
                    </button>
                  )}
                  <div className="grid grid-cols-2 gap-1.5">
                    {EVENT_STATUS_OPTIONS.map((opt) => {
                      const checked = filter.selectedStatuses.includes(
                        opt.value
                      );
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => toggleEventStatus(opt.value)}
                          className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left text-xs transition-colors ${
                            checked
                              ? 'border-[#55B9CC]/60 bg-[#55B9CC]/15 text-[#EDF3FC]'
                              : 'border-[#2B3D57]/80 bg-[#0E1625]/60 text-[#9AABC2] hover:text-[#EDF3FC]'
                          }`}
                        >
                          <span
                            className={`flex h-3 w-3 shrink-0 items-center justify-center rounded border ${
                              checked
                                ? 'border-[#55B9CC] bg-[#55B9CC] text-[#0E1625]'
                                : 'border-[#2B3D57]'
                            }`}
                          >
                            {checked && (
                              <Check className="h-2 w-2 stroke-[3]" />
                            )}
                          </span>
                          <span className="truncate">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* 底部套用確認鈕 */}
          <div className="border-t border-[#2B3D57] p-3">
            <button
              type="button"
              onClick={resolvedClose}
              className="w-full rounded-xl bg-[#8294F5] py-2 text-xs font-semibold text-[#0E1625] hover:bg-[#93A3F8] transition-colors"
            >
              套用並檢視結果（{totalMatchedCount} 筆）
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}

/**
 * 全裝置通用：開啟進階篩選抽屜的按鈕（取代舊版固定側邊欄，將寬度完整還給主畫面）
 */
export function FilterTriggerButton({
  onClick,
  hasActiveFilter,
  matchedCount,
  totalCount,
}: {
  onClick: () => void;
  hasActiveFilter: boolean;
  matchedCount?: number;
  totalCount?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
        hasActiveFilter
          ? 'border-[#8294F5] bg-[#8294F5]/20 text-[#EDF3FC]'
          : 'border-[#2B3D57] bg-[#1A2940] text-[#EDF3FC] hover:border-[#8294F5]/60'
      }`}
    >
      <Filter className="h-3.5 w-3.5 text-[#55B9CC]" />
      <span>進階篩選</span>
      {matchedCount !== undefined && totalCount !== undefined && (
        <span className="rounded-md bg-[#0E1625]/80 px-1.5 py-0.5 text-[10px] text-[#9AABC2]">
          {matchedCount}/{totalCount}
        </span>
      )}
      {hasActiveFilter && (
        <span className="h-1.5 w-1.5 rounded-full bg-[#55B9CC]" />
      )}
    </button>
  );
}

/**
 * 向後相容別名（避免既有呼叫端暫時編譯失敗）
 */
export function MobileFilterTriggerButton({
  onClick,
  hasActiveFilter,
}: {
  onClick: () => void;
  hasActiveFilter: boolean;
}) {
  return (
    <FilterTriggerButton
      onClick={onClick}
      hasActiveFilter={hasActiveFilter}
    />
  );
}