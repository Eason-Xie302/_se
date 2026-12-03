import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import {
  COMMON_TIMEZONES,
  DEFAULT_TIMEZONE,
  GAME_COLOR_PRESETS,
  GAME_REGIONS,
} from '../core/constants';
import type { Game, GameInput, GameRegion } from '../core/types';
import { GameAvatar } from './StatusBadge';

interface GameModalProps {
  isOpen: boolean;
  initialGame: Game | null;
  onClose: () => void;
  onSubmit: (input: GameInput, editId?: string) => Promise<void>;
}

const DEFAULT_FORM: GameInput = {
  name: '',
  iconOrCover: '🎮',
  color: '#8294F5',
  region: '亞服',
  timezone: DEFAULT_TIMEZONE,
  currentVersion: '',
  versionReleaseDate: null,
  isActive: true,
};

export function GameModal({
  isOpen,
  initialGame,
  onClose,
  onSubmit,
}: GameModalProps) {
  const [form, setForm] = useState<GameInput>(DEFAULT_FORM);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    if (initialGame) {
      setForm({
        name: initialGame.name,
        iconOrCover: initialGame.iconOrCover,
        color: initialGame.color,
        region: initialGame.region,
        timezone: initialGame.timezone,
        currentVersion: initialGame.currentVersion,
        versionReleaseDate: initialGame.versionReleaseDate,
        isActive: initialGame.isActive,
      });
    } else {
      setForm(DEFAULT_FORM);
    }
    setError(null);
  }, [isOpen, initialGame]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setError('請輸入遊戲名稱');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await onSubmit(form, initialGame?.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存遊戲失敗，請稍後再試');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0E1625]/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="game-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#2B3D57] bg-[#1A2940] shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#2B3D57] bg-[#1A2940]/95 px-6 py-4 backdrop-blur-sm">
          <h2
            id="game-modal-title"
            className="text-lg font-semibold text-[#EDF3FC]"
          >
            {initialGame ? '編輯遊戲設定' : '新增遊戲'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#9AABC2] hover:bg-[#131F32] hover:text-[#EDF3FC]"
            aria-label="關閉視窗"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          {/* 預覽卡片 */}
          <div className="flex items-center gap-3.5 rounded-xl border border-[#2B3D57] bg-[#131F32] p-3.5">
            <GameAvatar
              game={{
                name: form.name || '新遊戲',
                iconOrCover: form.iconOrCover,
                color: form.color,
              }}
              size="lg"
            />
            <div className="min-w-0">
              <div className="truncate font-semibold text-[#EDF3FC]">
                {form.name.trim() || '未命名遊戲'}
              </div>
              <div className="mt-0.5 text-xs text-[#9AABC2]">
                {form.region} · {form.timezone}
                {form.currentVersion.trim()
                  ? ` · v${form.currentVersion.trim()}`
                  : ''}
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-[#E47B88]/45 bg-[#E47B88]/12 px-4 py-2.5 text-sm text-[#E47B88]">
              {error}
            </div>
          )}

          {/* 遊戲名稱 */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#EDF3FC]">
              遊戲名稱 <span className="text-[#E47B88]">*</span>
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="例如：崩壞：星穹鐵道、鳴潮、明日方舟"
              className="w-full rounded-xl border border-[#2B3D57] bg-[#131F32] px-3.5 py-2.5 text-sm text-[#EDF3FC] placeholder-[#9AABC2]/60 focus:border-[#8294F5] focus:outline-none"
              required
            />
          </div>

          {/* 圖示 / 封面 與 高對比識別色（涵蓋冷暖色系） */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#EDF3FC]">
                圖示（Emoji 或圖片網址）
              </label>
              <input
                type="text"
                value={form.iconOrCover}
                onChange={(e) =>
                  setForm({ ...form, iconOrCover: e.target.value })
                }
                placeholder="例如：🚂 或 https://..."
                className="w-full rounded-xl border border-[#2B3D57] bg-[#131F32] px-3.5 py-2.5 text-sm text-[#EDF3FC] placeholder-[#9AABC2]/60 focus:border-[#8294F5] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#EDF3FC]">
                識別色（建議跨遊戲錯開冷暖色）
              </label>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {GAME_COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setForm({ ...form, color: preset })}
                    className={`h-7 w-7 rounded-full border-2 transition-transform ${
                      form.color.toLowerCase() === preset.toLowerCase()
                        ? 'scale-110 border-[#EDF3FC]'
                        : 'border-transparent hover:scale-105'
                    }`}
                    style={{ backgroundColor: preset }}
                    aria-label={`選擇顏色 ${preset}`}
                  />
                ))}
                <label className="relative flex h-7 w-7 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[#2B3D57] bg-[#131F32] text-[10px] text-[#9AABC2]">
                  <span>自訂</span>
                  <input
                    type="color"
                    value={form.color}
                    onChange={(e) =>
                      setForm({ ...form, color: e.target.value })
                    }
                    className="absolute inset-0 cursor-pointer opacity-0"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* 伺服器地區 與 預設時區 */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#EDF3FC]">
                伺服器地區
              </label>
              <select
                value={form.region}
                onChange={(e) =>
                  setForm({ ...form, region: e.target.value as GameRegion })
                }
                className="w-full rounded-xl border border-[#2B3D57] bg-[#131F32] px-3.5 py-2.5 text-sm text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
              >
                {GAME_REGIONS.map((region) => (
                  <option key={region} value={region}>
                    {region}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#EDF3FC]">
                預設時區
              </label>
              <select
                value={form.timezone}
                onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                className="w-full rounded-xl border border-[#2B3D57] bg-[#131F32] px-3.5 py-2.5 text-sm text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
              >
                {COMMON_TIMEZONES.map((tzOption) => (
                  <option key={tzOption.value} value={tzOption.value}>
                    {tzOption.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 目前版本 與 版本上線日（自動連動版本歷史） */}
          <div className="space-y-1.5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#EDF3FC]">
                  目前版本（選填）
                </label>
                <input
                  type="text"
                  value={form.currentVersion}
                  onChange={(e) =>
                    setForm({ ...form, currentVersion: e.target.value })
                  }
                  placeholder="例如：3.2、2.4"
                  className="w-full rounded-xl border border-[#2B3D57] bg-[#131F32] px-3.5 py-2.5 text-sm text-[#EDF3FC] placeholder-[#9AABC2]/60 focus:border-[#8294F5] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#EDF3FC]">
                  目前版本上線日（選填）
                </label>
                <input
                  type="date"
                  value={form.versionReleaseDate ?? ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      versionReleaseDate: e.target.value || null,
                    })
                  }
                  className="w-full rounded-xl border border-[#2B3D57] bg-[#131F32] px-3.5 py-2.5 text-sm text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
                />
              </div>
            </div>
            <p className="text-[11px] text-[#9AABC2]">
              填寫「目前版本」並儲存後，系統會自動同步建立或更新對應的「版本歷史」紀錄。
            </p>
          </div>

          {/* 啟用狀態切換 */}
          <div className="flex items-center justify-between rounded-xl border border-[#2B3D57] bg-[#131F32] px-4 py-3">
            <div>
              <div className="text-sm font-medium text-[#EDF3FC]">
                啟用顯示此遊戲
              </div>
              <div className="text-xs text-[#9AABC2]">
                停用隱藏後，該遊戲與其活動將暫不顯示於預設清單中，但資料不會被刪除。
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.isActive}
              onClick={() => setForm({ ...form, isActive: !form.isActive })}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                form.isActive ? 'bg-[#55BBA7]' : 'bg-[#2B3D57]'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-[#EDF3FC] shadow transition-transform ${
                  form.isActive ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* 按鈕列 */}
          <div className="flex items-center justify-end gap-3 border-t border-[#2B3D57] pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-xl border border-[#2B3D57] bg-[#131F32] px-4 py-2 text-sm font-medium text-[#EDF3FC] hover:border-[#8294F5]/60 transition-colors"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-xl bg-[#8294F5] px-5 py-2 text-sm font-semibold text-[#0E1625] shadow-md shadow-[#8294F5]/20 hover:bg-[#93A3F8] transition-colors disabled:opacity-50"
            >
              {isSubmitting
                ? '儲存中...'
                : initialGame
                  ? '儲存變更'
                  : '新增遊戲'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}