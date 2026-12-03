import { useMemo, useState } from 'react';
import {
  CalendarPlus,
  Clock,
  Eye,
  EyeOff,
  Gamepad2,
  Globe,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { getShortTimezoneLabel } from '../core/dateUtils';
import { filterGames } from '../core/eventLogic';
import type { Game, GameEvent } from '../core/types';
import { countEventsByGameId } from '../db/db';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GameAvatar } from '../components/StatusBadge';

interface GamesPageProps {
  games: Game[];
  events: GameEvent[];
  onOpenNewGame: () => void;
  onEditGame: (game: Game) => void;
  onToggleActive: (game: Game) => Promise<void>;
  onDeleteGame: (gameId: string) => Promise<void>;
  onOpenNewEventForGame: (gameId: string) => void;
}

interface PendingGameDelete {
  game: Game;
  relatedEventCount: number;
}

export function GamesPage({
  games,
  events,
  onOpenNewGame,
  onEditGame,
  onToggleActive,
  onDeleteGame,
  onOpenNewEventForGame,
}: GamesPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingDelete, setPendingDelete] = useState<PendingGameDelete | null>(
    null
  );
  const [isDeleting, setIsDeleting] = useState(false);

  const eventCountByGame = useMemo(() => {
    const map = new Map<string, number>();
    for (const ev of events) {
      map.set(ev.gameId, (map.get(ev.gameId) ?? 0) + 1);
    }
    return map;
  }, [events]);

  const filteredGames = useMemo(
    () => filterGames(games, searchQuery),
    [games, searchQuery]
  );

  // 刪除遊戲前先從 IndexedDB 檢查關聯活動數，並跳出明確警告視窗
  const handleRequestDelete = async (game: Game) => {
    const relatedEventCount = await countEventsByGameId(game.id);
    setPendingDelete({ game, relatedEventCount });
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setIsDeleting(true);
    try {
      await onDeleteGame(pendingDelete.game.id);
      setPendingDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 標題列 */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#EDF3FC]">
            遊戲管理
          </h1>
          <p className="mt-1 text-sm text-[#9AABC2]">
            設定每款遊戲的識別色、伺服器地區、預設時區與目前版本，不同遊戲的活動完全獨立管理。
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenNewGame}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#8294F5] px-4 py-2.5 text-sm font-semibold text-[#0E1625] shadow-md shadow-[#8294F5]/20 hover:bg-[#93A3F8] transition-colors"
        >
          <Plus className="h-4 w-4" />
          新增遊戲
        </button>
      </div>

      {/* 搜尋欄 */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9AABC2]/70" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜尋遊戲名稱、伺服器或版本..."
            className="w-full rounded-xl border border-[#2B3D57] bg-[#131F32] py-2 pl-10 pr-3.5 text-sm text-[#EDF3FC] placeholder-[#9AABC2]/60 focus:border-[#8294F5] focus:outline-none"
          />
        </div>

        <div className="text-xs text-[#9AABC2]">
          共 <strong className="text-[#EDF3FC]">{games.length}</strong> 款遊戲（啟用中{' '}
          <strong className="text-[#55BBA7]">
            {games.filter((g) => g.isActive).length}
          </strong>{' '}
          款）
        </div>
      </div>

      {/* 遊戲卡片網格 */}
      {filteredGames.length === 0 ? (
        <div className="rounded-2xl border border-[#2B3D57] bg-[#1A2940]/70 py-16 text-center">
          <Gamepad2 className="mx-auto h-10 w-10 text-[#9AABC2]/50" />
          <p className="mt-3 text-sm text-[#9AABC2]">
            {games.length === 0
              ? '尚未建立任何遊戲，請點擊「新增遊戲」開始設定。'
              : '找不到符合搜尋關鍵字的遊戲。'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredGames.map((game) => {
            const linkedCount = eventCountByGame.get(game.id) ?? 0;

            return (
              <div
                key={game.id}
                className={`relative overflow-hidden rounded-2xl border bg-[#1A2940] p-5 transition-all ${
                  game.isActive
                    ? 'border-[#2B3D57] hover:border-[#8294F5]/55'
                    : 'border-[#2B3D57]/60 opacity-75'
                }`}
              >
                {/* 頂部識別色條 */}
                <div
                  className="absolute inset-x-0 top-0 h-1"
                  style={{ backgroundColor: game.color }}
                />

                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <GameAvatar game={game} size="lg" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-base font-semibold text-[#EDF3FC]">
                          {game.name}
                        </h3>
                        {!game.isActive && (
                          <span className="shrink-0 rounded-md border border-[#2B3D57] bg-[#131F32] px-1.5 py-0.5 text-[10px] text-[#9AABC2]">
                            已隱藏
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#9AABC2]">
                        <span className="inline-flex items-center gap-1">
                          <Globe className="h-3 w-3 text-[#9AABC2]/75" />
                          {game.region}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3 text-[#9AABC2]/75" />
                          {getShortTimezoneLabel(game.timezone)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 啟用／隱藏切換鈕 */}
                  <button
                    type="button"
                    onClick={() => void onToggleActive(game)}
                    title={game.isActive ? '點擊改為隱藏' : '點擊恢復啟用'}
                    className={`rounded-lg border p-2 transition-colors ${
                      game.isActive
                        ? 'border-[#55BBA7]/40 bg-[#55BBA7]/15 text-[#55BBA7] hover:bg-[#55BBA7]/25'
                        : 'border-[#2B3D57] bg-[#131F32] text-[#9AABC2] hover:text-[#EDF3FC]'
                    }`}
                    aria-label={game.isActive ? '隱藏此遊戲' : '啟用此遊戲'}
                  >
                    {game.isActive ? (
                      <Eye className="h-4 w-4" />
                    ) : (
                      <EyeOff className="h-4 w-4" />
                    )}
                  </button>
                </div>

                {/* 版本與活動數摘要 */}
                <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl border border-[#2B3D57]/80 bg-[#131F32] p-3 text-xs">
                  <div>
                    <div className="text-[#9AABC2]/80">目前版本</div>
                    <div className="mt-0.5 font-medium text-[#EDF3FC] truncate">
                      {game.currentVersion || '未填寫'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#9AABC2]/80">關聯活動數</div>
                    <div className="mt-0.5 font-medium text-[#55B9CC]">
                      {linkedCount} 筆
                    </div>
                  </div>
                </div>

                {game.versionReleaseDate && (
                  <div className="mt-2.5 text-[11px] text-[#9AABC2]/75">
                    版本上線日：{game.versionReleaseDate}
                  </div>
                )}

                {/* 操作列 */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#2B3D57]/80 pt-3.5">
                  <button
                    type="button"
                    onClick={() => onOpenNewEventForGame(game.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#8294F5]/40 bg-[#8294F5]/15 px-2.5 py-1.5 text-xs font-medium text-[#EDF3FC] hover:bg-[#8294F5]/25 transition-colors"
                  >
                    <CalendarPlus className="h-3.5 w-3.5 text-[#8294F5]" />
                    新增活動
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onEditGame(game)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#2B3D57] bg-[#131F32] px-2.5 py-1.5 text-xs font-medium text-[#EDF3FC] hover:border-[#8294F5] transition-colors"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      編輯
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRequestDelete(game)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E47B88]/35 bg-[#E47B88]/10 px-2.5 py-1.5 text-xs font-medium text-[#E47B88] hover:bg-[#E47B88]/20 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      刪除
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 刪除遊戲警告視窗（檢查關聯活動） */}
      <ConfirmDialog
        isOpen={pendingDelete !== null}
        title={
          pendingDelete && pendingDelete.relatedEventCount > 0
            ? '警告：此遊戲底下仍有關聯活動'
            : '確定要刪除此遊戲嗎？'
        }
        description={
          pendingDelete
            ? pendingDelete.relatedEventCount > 0
              ? `遊戲「${pendingDelete.game.name}」目前關聯了 ${pendingDelete.relatedEventCount} 筆活動紀錄。刪除遊戲將會一併永久移除這些關聯活動。`
              : `即將永久刪除遊戲「${pendingDelete.game.name}」（目前無關聯活動），此操作無法復原。`
            : ''
        }
        details={
          pendingDelete && pendingDelete.relatedEventCount > 0
            ? '若你只是暫時退坑或不想在預設清單看到此遊戲，建議按「取消」，改用卡片右上角的「隱藏」功能保留歷史活動紀錄。'
            : undefined
        }
        confirmText={
          pendingDelete && pendingDelete.relatedEventCount > 0
            ? `連同 ${pendingDelete.relatedEventCount} 筆活動一併刪除`
            : '確定刪除遊戲'
        }
        cancelText="取消"
        variant="danger"
        isLoading={isDeleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}