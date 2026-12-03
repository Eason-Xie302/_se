import { useMemo, useState } from 'react';
import {
  Calendar,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Gamepad2,
  Globe,
  History,
  Info,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SkipForward,
  Trash2,
} from 'lucide-react';
import { DEFAULT_TIMEZONE, USER_PROGRESS_LABELS } from '../core/constants';
import {
  formatEventDateRangeWithLocal,
  getTodayDateString,
  parseDateString,
} from '../core/dateUtils';
import type {
  EnrichedGameEvent,
  Game,
  GameEvent,
  GameVersion,
  UserEventProgress,
} from '../core/types';
import { countEventsByVersionId } from '../db/db';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EventDetailModal } from '../components/EventDetailModal';
import {
  CountdownBadge,
  EventTypeBadge,
  GameAvatar,
  StatusBadge,
} from '../components/StatusBadge';

interface VersionsPageProps {
  games: Game[];
  versions: GameVersion[];
  enrichedEvents: EnrichedGameEvent[];
  now: Date;
  onOpenNewVersion: (defaultGameId?: string) => void;
  onEditVersion: (version: GameVersion) => void;
  onDeleteVersion: (versionId: string) => Promise<void>;
  onOpenNewEventForVersion: (gameId: string, versionId: string) => void;
  onEditEvent: (event: GameEvent) => void;
  onChangeProgress: (
    eventId: string,
    progress: UserEventProgress
  ) => Promise<void>;
  onDuplicateNextCycle: (event: GameEvent, offsetDays: number) => void;
  onSyncMissingVersions: () => Promise<void>;
  onNavigateToGames: () => void;
}

interface PendingVersionDelete {
  version: GameVersion;
  linkedEventCount: number;
}

function getVersionDurationDays(
  startDate: string,
  endDate: string | null
): number | null {
  if (!endDate) return null;
  const s = parseDateString(startDate);
  const e = parseDateString(endDate);
  if (!s || !e) return null;
  const startMs = Date.UTC(s.year, s.month - 1, s.day);
  const endMs = Date.UTC(e.year, e.month - 1, e.day);
  if (endMs < startMs) return null;
  return Math.round((endMs - startMs) / (24 * 60 * 60 * 1000)) + 1;
}

function getVersionPhaseBadge(
  startDate: string,
  endDate: string | null,
  todayStr: string
): { label: string; className: string } {
  if (todayStr < startDate) {
    return {
      label: '即將上線',
      className: 'border-[#8294F5]/45 bg-[#8294F5]/15 text-[#8294F5]',
    };
  }
  if (endDate && todayStr > endDate) {
    return {
      label: '歷史版本',
      className: 'border-[#2B3D57] bg-[#0E1625] text-[#8492A6]',
    };
  }
  return {
    label: '進行中版本',
    className: 'border-[#55BBA7]/45 bg-[#55BBA7]/15 text-[#55BBA7]',
  };
}

export function VersionsPage({
  games,
  versions,
  enrichedEvents,
  now,
  onOpenNewVersion,
  onEditVersion,
  onDeleteVersion,
  onOpenNewEventForVersion,
  onEditEvent,
  onChangeProgress,
  onDuplicateNextCycle,
  onSyncMissingVersions,
  onNavigateToGames,
}: VersionsPageProps) {
  const [selectedGameId, setSelectedGameId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsedVersionIds, setCollapsedVersionIds] = useState<
    Record<string, boolean>
  >({});
  const [pendingDelete, setPendingDelete] =
    useState<PendingVersionDelete | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [detailEventId, setDetailEventId] = useState<string | null>(null);

  const todayStr = useMemo(
    () => getTodayDateString(now, DEFAULT_TIMEZONE),
    [now]
  );

  // 偵測既有遊戲是否已填 currentVersion 但 versions 資料表尚未建立對應紀錄
  const gamesNeedingVersionSync = useMemo(() => {
    return games.filter((game) => {
      const verName = game.currentVersion.trim();
      if (!verName) return false;
      const normalized = verName.toLowerCase();
      return !versions.some(
        (v) =>
          v.gameId === game.id && v.name.trim().toLowerCase() === normalized
      );
    });
  }, [games, versions]);

  // 依 versionId 歸類所有活動
  const eventsByVersionId = useMemo(() => {
    const map = new Map<string, EnrichedGameEvent[]>();
    for (const item of enrichedEvents) {
      if (!item.event.versionId) continue;
      const list = map.get(item.event.versionId) ?? [];
      list.push(item);
      map.set(item.event.versionId, list);
    }
    return map;
  }, [enrichedEvents]);

  // 依遊戲分組並篩選版本清單
  const groupedGamesWithVersions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const targetGames =
      selectedGameId === 'all'
        ? games
        : games.filter((g) => g.id === selectedGameId);

    return targetGames.map((game) => {
      const gameVersions = versions
        .filter((v) => v.gameId === game.id)
        .filter((v) => {
          if (!query) return true;
          const nameMatch = v.name.toLowerCase().includes(query);
          const noteMatch = v.notes.toLowerCase().includes(query);
          const gameMatch = game.name.toLowerCase().includes(query);
          const childEvents = eventsByVersionId.get(v.id) ?? [];
          const eventMatch = childEvents.some((ev) =>
            ev.event.name.toLowerCase().includes(query)
          );
          return nameMatch || noteMatch || gameMatch || eventMatch;
        })
        .sort((a, b) => b.startDate.localeCompare(a.startDate));

      const unlinkedCount = enrichedEvents.filter(
        (ev) => ev.event.gameId === game.id && !ev.event.versionId
      ).length;

      return {
        game,
        versions: gameVersions,
        unlinkedCount,
      };
    });
  }, [
    games,
    versions,
    selectedGameId,
    searchQuery,
    eventsByVersionId,
    enrichedEvents,
  ]);

  const activeDetailItem = useMemo(() => {
    if (!detailEventId) return null;
    return (
      enrichedEvents.find((item) => item.event.id === detailEventId) ?? null
    );
  }, [enrichedEvents, detailEventId]);

  const toggleCollapse = (versionId: string) => {
    setCollapsedVersionIds((prev) => ({
      ...prev,
      [versionId]: !prev[versionId],
    }));
  };

  const handleRequestDelete = async (version: GameVersion) => {
    const linkedEventCount = await countEventsByVersionId(version.id);
    setPendingDelete({ version, linkedEventCount });
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setIsDeleting(true);
    try {
      await onDeleteVersion(pendingDelete.version.id);
      setPendingDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleRunSync = async () => {
    setIsSyncing(true);
    try {
      await onSyncMissingVersions();
    } finally {
      setIsSyncing(false);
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

  return (
    <div className="space-y-6">
      {/* 標題列（與側邊欄「版本歷史」完全一致） */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#EDF3FC]">
            版本歷史
          </h1>
          <p className="mt-1 text-sm text-[#9AABC2]">
            依遊戲管理歷代版本檔期與歸屬活動；在「遊戲管理」更新目前版本時也會自動同步建立版本紀錄。
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            onOpenNewVersion(
              selectedGameId !== 'all' ? selectedGameId : undefined
            )
          }
          disabled={games.length === 0}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#8294F5] px-4 py-2.5 text-sm font-semibold text-[#0E1625] shadow-md shadow-[#8294F5]/20 hover:bg-[#93A3F8] transition-colors disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          新增版本
        </button>
      </div>

      {/* 舊資料一鍵同步補建提示橫幅 */}
      {gamesNeedingVersionSync.length > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-[#55B9CC]/45 bg-[#55B9CC]/12 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#EDF3FC]">
              <RefreshCw className="h-4 w-4 text-[#55B9CC]" />
              偵測到 {gamesNeedingVersionSync.length}{' '}
              款遊戲已設定目前版本，但尚未建檔至版本歷史
            </div>
            <p className="text-xs text-[#9AABC2]">
              待補建：
              {gamesNeedingVersionSync
                .map((g) => `${g.name}（${g.currentVersion}）`)
                .join('、')}
              。點擊右側按鈕即可安全補建，不會影響任何既有版本與活動。
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleRunSync()}
            disabled={isSyncing}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#55B9CC] px-4 py-2 text-xs font-semibold text-[#0E1625] hover:bg-[#69C7D9] transition-colors disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
            />
            {isSyncing
              ? '同步補建中...'
              : `一鍵同步補建（${gamesNeedingVersionSync.length} 個版本）`}
          </button>
        </div>
      )}

      {/* 無遊戲引導 */}
      {games.length === 0 ? (
        <div className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] py-16 text-center space-y-3">
          <Gamepad2 className="mx-auto h-10 w-10 text-[#9AABC2]/50" />
          <p className="text-sm text-[#9AABC2]">
            尚未建立任何遊戲，請先至「遊戲管理」新增遊戲後再建立版本紀錄。
          </p>
          <button
            type="button"
            onClick={onNavigateToGames}
            className="rounded-xl border border-[#8294F5]/50 bg-[#8294F5]/15 px-4 py-2 text-xs font-medium text-[#EDF3FC] hover:bg-[#8294F5]/25"
          >
            前往遊戲管理
          </button>
        </div>
      ) : (
        <>
          {/* 篩選與搜尋列 */}
          <div className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-4 space-y-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedGameId('all')}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  selectedGameId === 'all'
                    ? 'border-[#8294F5] bg-[#8294F5]/20 text-[#EDF3FC]'
                    : 'border-[#2B3D57] bg-[#131F32] text-[#9AABC2] hover:text-[#EDF3FC]'
                }`}
              >
                全部遊戲（{versions.length} 個版本）
              </button>
              {games.map((g) => {
                const count = versions.filter((v) => v.gameId === g.id).length;
                const active = selectedGameId === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSelectedGameId(g.id)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#8294F5] bg-[#8294F5]/20 text-[#EDF3FC]'
                        : 'border-[#2B3D57] bg-[#131F32] text-[#9AABC2] hover:text-[#EDF3FC]'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: g.color }}
                    />
                    <span>{g.name}</span>
                    <span className="rounded bg-[#0E1625] px-1.5 py-0.5 text-[10px]">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9AABC2]/70" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜尋版本名稱、版本筆記或旗下活動..."
                className="w-full rounded-xl border border-[#2B3D57] bg-[#131F32] py-2 pl-10 pr-3.5 text-sm text-[#EDF3FC] placeholder-[#9AABC2]/60 focus:border-[#8294F5] focus:outline-none"
              />
            </div>
          </div>

          {/* 各遊戲版本時間軸 */}
          <div className="space-y-6">
            {groupedGamesWithVersions.map(
              ({ game, versions: gameVersions, unlinkedCount }) => (
                <section
                  key={game.id}
                  className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-5 space-y-4"
                >
                  {/* 遊戲區段標頭 */}
                  <div className="flex flex-col gap-3 border-b border-[#2B3D57]/80 pb-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      <GameAvatar game={game} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h2 className="truncate text-base font-bold text-[#EDF3FC]">
                            {game.name}
                          </h2>
                          {!game.isActive && (
                            <span className="rounded bg-[#131F32] px-1.5 py-0.5 text-[10px] text-[#9AABC2]">
                              已隱藏
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-[#9AABC2]">
                          已建檔 {gameVersions.length} 個版本
                          {unlinkedCount > 0 && (
                            <span> · 另有 {unlinkedCount} 筆未歸屬版本活動</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenNewVersion(game.id)}
                      className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-xl border border-[#8294F5]/45 bg-[#8294F5]/15 px-3 py-1.5 text-xs font-medium text-[#EDF3FC] hover:bg-[#8294F5]/25 transition-colors"
                    >
                      <Plus className="h-3.5 w-3.5 text-[#8294F5]" />
                      為此遊戲新增版本
                    </button>
                  </div>

                  {gameVersions.length === 0 ? (
                    <div className="rounded-xl border border-[#2B3D57]/70 bg-[#131F32] py-8 text-center text-xs text-[#9AABC2]">
                      {searchQuery.trim()
                        ? '此遊戲下沒有符合搜尋條件的版本。'
                        : '此遊戲尚未建立任何版本紀錄，點擊右上角「為此遊戲新增版本」即可開始歸檔。'}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {gameVersions.map((ver) => {
                        const childEvents = eventsByVersionId.get(ver.id) ?? [];
                        const isCollapsed = Boolean(collapsedVersionIds[ver.id]);
                        const durationDays = getVersionDurationDays(
                          ver.startDate,
                          ver.endDate
                        );
                        const phaseBadge = getVersionPhaseBadge(
                          ver.startDate,
                          ver.endDate,
                          todayStr
                        );

                        return (
                          <div
                            key={ver.id}
                            className="rounded-xl border border-[#2B3D57] bg-[#131F32] overflow-hidden"
                          >
                            {/* 版本主標頭 */}
                            <div className="p-4 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                              <div className="min-w-0 space-y-1.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${phaseBadge.className}`}
                                  >
                                    {phaseBadge.label}
                                  </span>
                                  <h3 className="text-base font-semibold text-[#EDF3FC]">
                                    {ver.name}
                                  </h3>
                                </div>

                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#9AABC2]">
                                  <span className="inline-flex items-center gap-1.5">
                                    <Calendar className="h-3.5 w-3.5 text-[#55B9CC]" />
                                    {ver.startDate.replace(/-/g, '/')} ～{' '}
                                    {ver.endDate
                                      ? ver.endDate.replace(/-/g, '/')
                                      : '尚未公布結束日'}
                                  </span>
                                  {durationDays !== null && (
                                    <span>共 {durationDays} 天</span>
                                  )}
                                  <span className="inline-flex items-center gap-1 text-[#EDF3FC]">
                                    <History className="h-3.5 w-3.5 text-[#8294F5]" />
                                    關聯 {childEvents.length} 筆活動
                                  </span>
                                </div>

                                {ver.notes && (
                                  <p className="text-xs leading-relaxed text-[#9AABC2] whitespace-pre-line">
                                    {ver.notes}
                                  </p>
                                )}
                              </div>

                              {/* 版本操作鈕 */}
                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenNewEventForVersion(game.id, ver.id)
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#8294F5]/40 bg-[#8294F5]/15 px-2.5 py-1.5 text-xs font-medium text-[#EDF3FC] hover:bg-[#8294F5]/25 transition-colors"
                                >
                                  <CalendarPlus className="h-3.5 w-3.5 text-[#8294F5]" />
                                  新增歸屬活動
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onEditVersion(ver)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#2B3D57] bg-[#1A2940] px-2.5 py-1.5 text-xs font-medium text-[#EDF3FC] hover:border-[#8294F5]"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  編輯
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleRequestDelete(ver)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#E47B88]/35 bg-[#E47B88]/10 px-2.5 py-1.5 text-xs font-medium text-[#E47B88] hover:bg-[#E47B88]/20"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  刪除
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleCollapse(ver.id)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#2B3D57] bg-[#0E1625] px-2.5 py-1.5 text-xs text-[#9AABC2] hover:text-[#EDF3FC]"
                                >
                                  {isCollapsed ? (
                                    <>
                                      展開活動
                                      <ChevronDown className="h-3.5 w-3.5" />
                                    </>
                                  ) : (
                                    <>
                                      收合活動
                                      <ChevronUp className="h-3.5 w-3.5" />
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>

                            {/* 該版本底下的全部活動清單 */}
                            {!isCollapsed && (
                              <div className="border-t border-[#2B3D57]/80 bg-[#0E1625]/55 px-4 py-3">
                                {childEvents.length === 0 ? (
                                  <div className="py-2 text-xs text-[#9AABC2]/80">
                                    尚未有歸屬於此版本的活動，可點擊上方「新增歸屬活動」或在編輯既有活動時指定此版本。
                                  </div>
                                ) : (
                                  <div className="space-y-2">
                                    {childEvents.map((item) => {
                                      const localRange =
                                        formatEventDateRangeWithLocal(
                                          item.event.startAt,
                                          item.event.endAt
                                        );
                                      return (
                                        <div
                                          key={item.event.id}
                                          className={`flex flex-col gap-2 rounded-lg border px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between ${
                                            item.isCompletedOrSkipped
                                              ? 'border-[#2B3D57]/50 bg-[#131F32]/70 opacity-65'
                                              : 'border-[#2B3D57]/80 bg-[#1A2940]/85'
                                          }`}
                                        >
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setDetailEventId(item.event.id)
                                            }
                                            className="min-w-0 flex-1 text-left group space-y-1"
                                          >
                                            <div className="flex flex-wrap items-center gap-1.5">
                                              <EventTypeBadge
                                                type={item.event.type}
                                              />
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
                                            <div className="text-[11px] text-[#9AABC2]">
                                              {localRange.primaryText}
                                            </div>
                                            {localRange.isConverted &&
                                              localRange.originalText && (
                                                <div className="inline-flex items-center gap-1 text-[10px] text-[#55B9CC]">
                                                  <Globe className="h-3 w-3 shrink-0" />
                                                  原伺服器：
                                                  {localRange.originalText}
                                                </div>
                                              )}
                                          </button>

                                          <div className="flex items-center gap-1.5 shrink-0">
                                            <CountdownBadge
                                              text={
                                                item.isCompletedOrSkipped
                                                  ? USER_PROGRESS_LABELS[
                                                      item.userProgress
                                                    ]
                                                  : item.countdown.primaryText
                                              }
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
                                              className={`rounded-lg border p-1.5 transition-colors ${
                                                item.userProgress === 'done'
                                                  ? 'border-[#55BBA7] bg-[#55BBA7]/20 text-[#55BBA7]'
                                                  : 'border-[#2B3D57] bg-[#131F32] text-[#9AABC2] hover:text-[#55BBA7]'
                                              }`}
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
                                              title="標記為已跳過"
                                              className={`rounded-lg border p-1.5 transition-colors ${
                                                item.userProgress === 'skipped'
                                                  ? 'border-[#8492A6] bg-[#8492A6]/25 text-[#EDF3FC]'
                                                  : 'border-[#2B3D57] bg-[#131F32] text-[#9AABC2] hover:text-[#EDF3FC]'
                                              }`}
                                            >
                                              <SkipForward className="h-3.5 w-3.5" />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setDetailEventId(item.event.id)
                                              }
                                              className="rounded-lg border border-[#2B3D57] bg-[#131F32] p-1.5 text-[#9AABC2] hover:text-[#55B9CC]"
                                              aria-label="檢視詳情"
                                            >
                                              <Info className="h-3.5 w-3.5" />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                onEditEvent(item.event)
                                              }
                                              className="rounded-lg border border-[#2B3D57] bg-[#131F32] p-1.5 text-[#9AABC2] hover:text-[#EDF3FC]"
                                              aria-label="編輯活動"
                                            >
                                              <Pencil className="h-3.5 w-3.5" />
                                            </button>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              )
            )}
          </div>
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

      {/* 刪除版本確認視窗（明確告知會解除關聯但保留活動） */}
      <ConfirmDialog
        isOpen={pendingDelete !== null}
        title="確定要刪除此版本紀錄嗎？"
        description={
          pendingDelete
            ? pendingDelete.linkedEventCount > 0
              ? `版本「${pendingDelete.version.name}」目前關聯了 ${pendingDelete.linkedEventCount} 筆活動。刪除版本後，這 ${pendingDelete.linkedEventCount} 筆活動會解除版本歸屬，但活動本體將完整保留。`
              : `即將永久刪除版本「${pendingDelete.version.name}」（目前無關聯活動），此操作無法復原。`
            : ''
        }
        confirmText="確定刪除版本"
        cancelText="取消"
        variant="warning"
        isLoading={isDeleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}