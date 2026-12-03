import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Gamepad2 } from 'lucide-react';
import type { Game } from '../core/types';

interface GameFilterBarProps {
  games: Game[];
  /** null 表示預設顯示全部啟用中遊戲；陣列表示只顯示勾選的遊戲 ID */
  selectedGameIds: string[] | null;
  onChange: (nextIds: string[] | null) => void;
  defaultOpen?: boolean;
}

export function GameFilterBar({
  games,
  selectedGameIds,
  onChange,
  defaultOpen = false,
}: GameFilterBarProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  if (games.length === 0) {
    return null;
  }

  const activeGameIds = games.filter((g) => g.isActive).map((g) => g.id);
  const effectiveIds = selectedGameIds ?? activeGameIds;
  const isCustomSelection = selectedGameIds !== null;

  const handleToggleGame = (gameId: string) => {
    const exists = effectiveIds.includes(gameId);
    const next = exists
      ? effectiveIds.filter((id) => id !== gameId)
      : [...effectiveIds, gameId];
    onChange(next);
  };

  const handleSelectAll = () => {
    onChange(null);
  };

  const handleClearAll = () => {
    onChange([]);
  };

  return (
    <div className="rounded-xl border border-[#2B3D57] bg-[#131F32]/90">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex w-full items-center justify-between px-4 py-2.5 text-left transition-colors hover:bg-[#1A2940]/60 rounded-xl"
      >
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-[#EDF3FC]">
            <Gamepad2 className="h-3.5 w-3.5 text-[#55B9CC]" />
            遊戲篩選
          </span>
          <span className="rounded-md border border-[#2B3D57] bg-[#0E1625] px-2 py-0.5 text-[11px] text-[#9AABC2]">
            {isCustomSelection
              ? `已勾選 ${effectiveIds.length} / ${games.length} 款`
              : `預設：全部啟用中（${activeGameIds.length} 款）`}
          </span>

          {/* 收合時也顯示已選遊戲的小色點預覽 */}
          {!isOpen && effectiveIds.length > 0 && (
            <span className="hidden sm:inline-flex items-center gap-1.5 ml-1">
              {games
                .filter((g) => effectiveIds.includes(g.id))
                .slice(0, 6)
                .map((g) => (
                  <span
                    key={g.id}
                    title={g.name}
                    className="h-2.5 w-2.5 rounded-full border border-white/15"
                    style={{ backgroundColor: g.color }}
                  />
                ))}
            </span>
          )}
        </div>

        <span className="inline-flex items-center gap-1 text-xs text-[#9AABC2]">
          {isOpen ? '收合' : '展開'}
          {isOpen ? (
            <ChevronUp className="h-4 w-4" />
          ) : (
            <ChevronDown className="h-4 w-4" />
          )}
        </span>
      </button>

      {isOpen && (
        <div className="border-t border-[#2B3D57]/80 px-4 py-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9AABC2]">
            <span>勾選後僅顯示所選遊戲的排程：</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSelectAll}
                className="rounded-md border border-[#2B3D57] bg-[#1A2940] px-2 py-0.5 text-[#EDF3FC] hover:border-[#8294F5]/60 transition-colors"
              >
                全部啟用中
              </button>
              <button
                type="button"
                onClick={() => onChange(games.map((g) => g.id))}
                className="rounded-md border border-[#2B3D57] bg-[#1A2940] px-2 py-0.5 text-[#9AABC2] hover:text-[#EDF3FC] transition-colors"
              >
                全選（含隱藏）
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                className="rounded-md border border-[#2B3D57] bg-[#0E1625] px-2 py-0.5 text-[#9AABC2] hover:text-[#E47B88] transition-colors"
              >
                全部取消
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {games.map((game) => {
              const checked = effectiveIds.includes(game.id);
              return (
                <button
                  key={game.id}
                  type="button"
                  onClick={() => handleToggleGame(game.id)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all ${
                    checked
                      ? 'border-[#8294F5]/55 bg-[#1A2940] text-[#EDF3FC]'
                      : 'border-[#2B3D57]/80 bg-[#0E1625]/70 text-[#9AABC2] opacity-65 hover:opacity-100'
                  }`}
                >
                  <span
                    className={`flex h-3.5 w-3.5 items-center justify-center rounded border ${
                      checked
                        ? 'border-[#8294F5] bg-[#8294F5] text-[#0E1625]'
                        : 'border-[#2B3D57] bg-[#131F32]'
                    }`}
                  >
                    {checked && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                  </span>
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: game.color }}
                  />
                  <span>{game.name}</span>
                  {!game.isActive && (
                    <span className="text-[10px] text-[#8492A6]">(隱藏)</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}