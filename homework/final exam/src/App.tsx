import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { EventModal } from './components/EventModal';
import { GameModal } from './components/GameModal';
import { Layout } from './components/Layout';
import { VersionModal } from './components/VersionModal';
import { WelcomeModal } from './components/WelcomeModal';
import { FilterProvider } from './context/FilterContext';
import { USER_PROGRESS_LABELS } from './core/constants';
import { buildNextCycleEventInput } from './core/dateUtils';
import { computeDashboardStats, enrichEvents } from './core/eventLogic';
import type {
  ExecuteImportBatchParams,
  Game,
  GameEvent,
  GameEventInput,
  GameInput,
  GameVersion,
  GameVersionInput,
  NavPageId,
  UserEventProgress,
} from './core/types';
import {
  clearAllData,
  createEvent,
  createGame,
  createVersion,
  db,
  deleteEvent,
  deleteGameWithEvents,
  deleteImportLog,
  deleteVersionAndUnlinkEvents,
  executeImportBatch,
  syncMissingGameVersions,
  toggleGameActive,
  updateEvent,
  updateEventProgress,
  updateGame,
  updateVersion,
} from './db/db';
import { loadSampleData } from './db/seedData';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { CalendarPage } from './pages/CalendarPage';
import { EventsPage } from './pages/EventsPage';
import { GamesPage } from './pages/GamesPage';
import { HomePage } from './pages/HomePage';
import { ImportPage } from './pages/ImportPage';
import { SettingsPage } from './pages/SettingsPage';
import { VersionsPage } from './pages/VersionsPage';

const VALID_PAGES: readonly NavPageId[] = [
  'home',
  'calendar',
  'events',
  'analytics',
  'import',
  'games',
  'versions',
  'settings',
];

const WELCOME_STORAGE_KEY = 'gametime_hide_welcome_v1';

function parseHashToPage(hash: string): NavPageId {
  const cleaned = hash.replace(/^#\/?/, '').trim();
  // 舊版 #dashboard / #/dashboard 自動導向合併後的首頁總覽
  if (cleaned === 'dashboard') {
    return 'home';
  }
  return VALID_PAGES.includes(cleaned as NavPageId)
    ? (cleaned as NavPageId)
    : 'home';
}

interface ToastState {
  id: number;
  message: string;
  variant: 'success' | 'error';
}

export default function App() {
  const [activePage, setActivePage] = useState<NavPageId>(() =>
    parseHashToPage(window.location.hash)
  );
  const [now, setNow] = useState<Date>(() => new Date());

  // 歡迎簡介彈窗狀態
  const [welcomeOpen, setWelcomeOpen] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(WELCOME_STORAGE_KEY) !== 'true';
    } catch {
      return true;
    }
  });

  // 遊戲彈窗狀態
  const [gameModalOpen, setGameModalOpen] = useState(false);
  const [editingGame, setEditingGame] = useState<Game | null>(null);

  // 活動彈窗狀態（支援「複製至下期」草稿預填）
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<GameEvent | null>(null);
  const [prefillEventDraft, setPrefillEventDraft] =
    useState<GameEventInput | null>(null);
  const [defaultEventGameId, setDefaultEventGameId] = useState<
    string | undefined
  >(undefined);
  const [defaultEventVersionId, setDefaultEventVersionId] = useState<
    string | null
  >(null);

  // 版本彈窗狀態
  const [versionModalOpen, setVersionModalOpen] = useState(false);
  const [editingVersion, setEditingVersion] = useState<GameVersion | null>(
    null
  );
  const [defaultVersionGameId, setDefaultVersionGameId] = useState<
    string | undefined
  >(undefined);

  // 非同步操作與通知狀態
  const [isLoadingSample, setIsLoadingSample] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  // 即時訂閱 IndexedDB 四張資料表（Dexie version(3)）
  const gamesRaw = useLiveQuery(() => db.games.toArray(), []);
  const eventsRaw = useLiveQuery(() => db.events.toArray(), []);
  const versionsRaw = useLiveQuery(() => db.versions.toArray(), []);
  const importLogsRaw = useLiveQuery(() => db.importLogs.toArray(), []);

  const isDbLoading =
    gamesRaw === undefined ||
    eventsRaw === undefined ||
    versionsRaw === undefined ||
    importLogsRaw === undefined;
  const games = useMemo(() => gamesRaw ?? [], [gamesRaw]);
  const events = useMemo(() => eventsRaw ?? [], [eventsRaw]);
  const versions = useMemo(() => versionsRaw ?? [], [versionsRaw]);
  const importLogs = useMemo(() => importLogsRaw ?? [], [importLogsRaw]);

  // 監聽網址 Hash 變化並自動將舊的 #dashboard 正規化至 #/home
  useEffect(() => {
    const syncFromHash = () => {
      const cleaned = window.location.hash.replace(/^#\/?/, '').trim();
      if (cleaned === 'dashboard') {
        window.location.replace('#/home');
        setActivePage('home');
        return;
      }
      setActivePage(parseHashToPage(window.location.hash));
    };

    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, []);

  // 每 60 秒更新基準時間，確保倒數與緊急度顏色即時刷新
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // 通知自動消失
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast(null);
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = useCallback(
    (message: string, variant: 'success' | 'error' = 'success') => {
      setToast({ id: Date.now(), message, variant });
    },
    []
  );

  const handleCloseWelcome = useCallback((dontShowAgain: boolean) => {
    if (dontShowAgain) {
      try {
        window.localStorage.setItem(WELCOME_STORAGE_KEY, 'true');
      } catch {
        // 略過無痕模式儲存限制
      }
    }
    setWelcomeOpen(false);
  }, []);

  const handleNavigate = useCallback((page: NavPageId) => {
    const nextHash = `#/${page}`;
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    setActivePage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // 透過純邏輯層結合遊戲、版本、個人進度與即時精準倒數
  const enrichedEvents = useMemo(
    () => enrichEvents(events, games, versions, now),
    [events, games, versions, now]
  );

  const stats = useMemo(
    () => computeDashboardStats(games, enrichedEvents),
    [games, enrichedEvents]
  );

  // =========================
  // 遊戲 CRUD 處理函式
  // =========================
  const handleOpenNewGame = () => {
    setEditingGame(null);
    setGameModalOpen(true);
  };

  const handleEditGame = (game: Game) => {
    setEditingGame(game);
    setGameModalOpen(true);
  };

  const handleSubmitGame = async (input: GameInput, editId?: string) => {
    const versionHint = input.currentVersion.trim()
      ? '（已同步更新版本歷史）'
      : '';
    if (editId) {
      await updateGame(editId, input);
      showToast(`已更新遊戲「${input.name.trim()}」${versionHint}`);
    } else {
      await createGame(input);
      showToast(`已新增遊戲「${input.name.trim()}」${versionHint}`);
    }
  };

  const handleToggleGameActive = async (game: Game) => {
    await toggleGameActive(game.id, !game.isActive);
    showToast(
      game.isActive
        ? `已隱藏遊戲「${game.name}」`
        : `已重新啟用遊戲「${game.name}」`
    );
  };

  const handleDeleteGame = async (gameId: string) => {
    const target = games.find((g) => g.id === gameId);
    const deletedEventsCount = await deleteGameWithEvents(gameId);
    showToast(
      deletedEventsCount > 0
        ? `已刪除「${target?.name ?? '遊戲'}」及 ${deletedEventsCount} 筆關聯活動`
        : `已刪除遊戲「${target?.name ?? ''}」`
    );
  };

  // =========================
  // 版本歷史 CRUD 與同步處理函式
  // =========================
  const handleOpenNewVersion = (presetGameId?: string) => {
    setEditingVersion(null);
    setDefaultVersionGameId(presetGameId);
    setVersionModalOpen(true);
  };

  const handleEditVersion = (version: GameVersion) => {
    setEditingVersion(version);
    setDefaultVersionGameId(undefined);
    setVersionModalOpen(true);
  };

  const handleSubmitVersion = async (
    input: GameVersionInput,
    editId?: string
  ) => {
    if (editId) {
      await updateVersion(editId, input);
      showToast(`已更新版本「${input.name.trim()}」`);
    } else {
      await createVersion(input);
      showToast(`已新增版本「${input.name.trim()}」（舊版本紀錄完整保留）`);
    }
  };

  const handleDeleteVersion = async (versionId: string) => {
    const target = versions.find((v) => v.id === versionId);
    const unlinkedCount = await deleteVersionAndUnlinkEvents(versionId);
    showToast(
      unlinkedCount > 0
        ? `已刪除版本「${target?.name ?? ''}」，並保留 ${unlinkedCount} 筆原關聯活動`
        : `已刪除版本「${target?.name ?? ''}」`
    );
  };

  const handleSyncMissingVersions = async () => {
    const createdCount = await syncMissingGameVersions();
    if (createdCount > 0) {
      showToast(`已成功為 ${createdCount} 款遊戲補建對應版本歷史紀錄`);
    } else {
      showToast('所有遊戲版本皆已與版本歷史同步');
    }
  };

  // =========================
  // 活動 CRUD、進度切換與複製下期處理函式
  // =========================
  const handleOpenNewEvent = (
    presetGameId?: string,
    presetVersionId: string | null = null
  ) => {
    setEditingEvent(null);
    setPrefillEventDraft(null);
    setDefaultEventGameId(presetGameId);
    setDefaultEventVersionId(presetVersionId);
    setEventModalOpen(true);
  };

  const handleEditEvent = (event: GameEvent) => {
    setEditingEvent(event);
    setPrefillEventDraft(null);
    setDefaultEventGameId(undefined);
    setDefaultEventVersionId(null);
    setEventModalOpen(true);
  };

  const handleDuplicateNextCycle = (event: GameEvent, offsetDays: number) => {
    const draft = buildNextCycleEventInput(event, offsetDays, now);
    setEditingEvent(null);
    setPrefillEventDraft(draft);
    setDefaultEventGameId(undefined);
    setDefaultEventVersionId(null);
    setEventModalOpen(true);
  };

  const handleCloseEventModal = () => {
    setEventModalOpen(false);
    setPrefillEventDraft(null);
  };

  const handleSubmitEvent = async (input: GameEventInput, editId?: string) => {
    if (editId) {
      await updateEvent(editId, input);
      showToast(`已更新活動「${input.name.trim()}」`);
    } else {
      await createEvent(input);
      showToast(`已新增活動「${input.name.trim()}」`);
    }
  };

  const handleChangeEventProgress = async (
    eventId: string,
    progress: UserEventProgress
  ) => {
    const target = events.find((ev) => ev.id === eventId);
    await updateEventProgress(eventId, progress);
    showToast(
      `已將「${target?.name ?? '活動'}」標記為${USER_PROGRESS_LABELS[progress]}`
    );
  };

  const handleDeleteEvent = async (eventId: string) => {
    const target = events.find((ev) => ev.id === eventId);
    await deleteEvent(eventId);
    showToast(`已刪除活動「${target?.name ?? ''}」`);
  };

  // =========================
  // 公告匯入與歷史紀錄處理函式
  // =========================
  const handleExecuteImport = async (params: ExecuteImportBatchParams) => {
    try {
      const result = await executeImportBatch(params);
      showToast(
        `匯入完成：新增 ${result.createdCount} 筆、更新 ${result.updatedCount} 筆、略過 ${result.skippedCount} 筆`
      );
    } catch {
      showToast('寫入匯入資料失敗，請稍後再試', 'error');
      throw new Error('Import execution failed');
    }
  };

  const handleDeleteImportLog = async (
    logId: string,
    rollbackCreatedEvents: boolean
  ) => {
    const result = await deleteImportLog(logId, { rollbackCreatedEvents });
    if (rollbackCreatedEvents) {
      const protectedHint =
        result.protectedEventsCount > 0
          ? `（已保護保留 ${result.protectedEventsCount} 筆手動修改過的活動）`
          : '';
      showToast(
        `已刪除匯入紀錄並回滾 ${result.deletedEventsCount} 筆新建活動${protectedHint}`
      );
    } else {
      showToast('已刪除匯入紀錄（保留所有既有活動）');
    }
  };

  // =========================
  // 範例資料與清空資料庫
  // =========================
  const handleLoadSampleData = async () => {
    setIsLoadingSample(true);
    try {
      const result = await loadSampleData();
      showToast(
        `已載入範例資料（${result.gamesAdded} 款遊戲、${result.versionsAdded} 個版本、${result.eventsAdded} 筆活動）`
      );
    } catch {
      showToast('載入範例資料失敗，請稍後再試', 'error');
    } finally {
      setIsLoadingSample(false);
    }
  };

  const handleClearAllData = async () => {
    await clearAllData();
    showToast('已清空本機所有遊戲、版本、活動與匯入紀錄');
  };

  // 頁面內容分派
  const renderPage = () => {
    if (isDbLoading) {
      return (
        <div className="flex min-h-[40vh] items-center justify-center text-sm text-[#9AABC2]">
          正在讀取本機 IndexedDB 資料...
        </div>
      );
    }

    switch (activePage) {
      case 'home':
        return (
          <HomePage
            games={games}
            enrichedEvents={enrichedEvents}
            stats={stats}
            now={now}
            onNavigate={handleNavigate}
            onOpenNewGame={handleOpenNewGame}
            onOpenNewEvent={() => handleOpenNewEvent()}
            onEditEvent={handleEditEvent}
            onChangeProgress={handleChangeEventProgress}
            onDuplicateNextCycle={handleDuplicateNextCycle}
            onLoadSampleData={handleLoadSampleData}
            isLoadingSample={isLoadingSample}
          />
        );

      case 'calendar':
        return (
          <CalendarPage
            games={games}
            enrichedEvents={enrichedEvents}
            now={now}
            onOpenNewEvent={() => handleOpenNewEvent()}
            onEditEvent={handleEditEvent}
            onChangeProgress={handleChangeEventProgress}
            onDuplicateNextCycle={handleDuplicateNextCycle}
          />
        );

      case 'events':
        return (
          <EventsPage
            games={games}
            enrichedEvents={enrichedEvents}
            now={now}
            onOpenNewEvent={() => handleOpenNewEvent()}
            onEditEvent={handleEditEvent}
            onDeleteEvent={handleDeleteEvent}
            onChangeProgress={handleChangeEventProgress}
            onDuplicateNextCycle={handleDuplicateNextCycle}
            onNavigateToGames={() => handleNavigate('games')}
          />
        );

      case 'analytics':
        return (
          <AnalyticsPage
            games={games}
            enrichedEvents={enrichedEvents}
            now={now}
            onOpenNewEvent={() => handleOpenNewEvent()}
            onEditEvent={handleEditEvent}
            onChangeProgress={handleChangeEventProgress}
            onDuplicateNextCycle={handleDuplicateNextCycle}
          />
        );

      case 'import':
        return (
          <ImportPage
            games={games}
            versions={versions}
            events={events}
            importLogs={importLogs}
            onExecuteImport={handleExecuteImport}
            onDeleteImportLog={handleDeleteImportLog}
            onOpenNewGame={handleOpenNewGame}
            onNavigateToEvents={() => handleNavigate('events')}
          />
        );

      case 'games':
        return (
          <GamesPage
            games={games}
            events={events}
            onOpenNewGame={handleOpenNewGame}
            onEditGame={handleEditGame}
            onToggleActive={handleToggleGameActive}
            onDeleteGame={handleDeleteGame}
            onOpenNewEventForGame={(gid) => handleOpenNewEvent(gid)}
          />
        );

      case 'versions':
        return (
          <VersionsPage
            games={games}
            versions={versions}
            enrichedEvents={enrichedEvents}
            now={now}
            onOpenNewVersion={handleOpenNewVersion}
            onEditVersion={handleEditVersion}
            onDeleteVersion={handleDeleteVersion}
            onOpenNewEventForVersion={(gid, vid) =>
              handleOpenNewEvent(gid, vid)
            }
            onEditEvent={handleEditEvent}
            onChangeProgress={handleChangeEventProgress}
            onDuplicateNextCycle={handleDuplicateNextCycle}
            onSyncMissingVersions={handleSyncMissingVersions}
            onNavigateToGames={() => handleNavigate('games')}
          />
        );

      case 'settings':
        return (
          <SettingsPage
            games={games}
            enrichedEvents={enrichedEvents}
            importLogs={importLogs}
            stats={stats}
            onLoadSampleData={handleLoadSampleData}
            onClearAllData={handleClearAllData}
            isLoadingSample={isLoadingSample}
          />
        );

      default:
        return null;
    }
  };

  return (
    <FilterProvider>
      <Layout
        activePage={activePage}
        onNavigate={handleNavigate}
        ongoingCount={stats.ongoingCount}
        endingSoonCount={stats.endingSoonCount}
      >
        {renderPage()}
      </Layout>

      {/* 新增／編輯遊戲彈窗 */}
      <GameModal
        isOpen={gameModalOpen}
        initialGame={editingGame}
        onClose={() => setGameModalOpen(false)}
        onSubmit={handleSubmitGame}
      />

      {/* 新增／編輯版本彈窗 */}
      <VersionModal
        isOpen={versionModalOpen}
        initialVersion={editingVersion}
        games={games}
        defaultGameId={defaultVersionGameId}
        onClose={() => setVersionModalOpen(false)}
        onSubmit={handleSubmitVersion}
      />

      {/* 新增／編輯活動彈窗（支援歸屬版本聯動與複製至下期草稿預填） */}
      <EventModal
        isOpen={eventModalOpen}
        initialEvent={editingEvent}
        prefillDraft={prefillEventDraft}
        games={games}
        versions={versions}
        defaultGameId={defaultEventGameId}
        defaultVersionId={defaultEventVersionId}
        onClose={handleCloseEventModal}
        onSubmit={handleSubmitEvent}
      />

      {/* 初次開啟網站的功能簡介彈窗 */}
      <WelcomeModal isOpen={welcomeOpen} onClose={handleCloseWelcome} />

      {/* 全域右下角輕量通知 */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm">
          <div
            role="status"
            className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-2xl backdrop-blur-md ${
              toast.variant === 'error'
                ? 'border-[#E47B88]/50 bg-[#1A2940]/95 text-[#E47B88]'
                : 'border-[#55B9CC]/45 bg-[#1A2940]/95 text-[#EDF3FC]'
            }`}
          >
            {toast.variant === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-[#E47B88]" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#55BBA7]" />
            )}
            <span className="leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="ml-1 rounded-md p-0.5 text-[#9AABC2] hover:text-[#EDF3FC]"
              aria-label="關閉通知"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </FilterProvider>
  );
}
