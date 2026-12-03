import { useEffect, useState, type FormEvent } from 'react';
import { History, X } from 'lucide-react';
import { getTodayDateString } from '../core/dateUtils';
import type { Game, GameVersion, GameVersionInput } from '../core/types';

interface VersionModalProps {
  isOpen: boolean;
  initialVersion: GameVersion | null;
  games: Game[];
  defaultGameId?: string;
  onClose: () => void;
  onSubmit: (input: GameVersionInput, editId?: string) => Promise<void>;
}

export function VersionModal({
  isOpen,
  initialVersion,
  games,
  defaultGameId,
  onClose,
  onSubmit,
}: VersionModalProps) {
  const [gameId, setGameId] = useState('');
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    if (initialVersion) {
      setGameId(initialVersion.gameId);
      setName(initialVersion.name);
      setStartDate(initialVersion.startDate);
      setEndDate(initialVersion.endDate ?? '');
      setNotes(initialVersion.notes);
    } else {
      const targetGame =
        games.find((g) => g.id === defaultGameId) ??
        games.find((g) => g.isActive) ??
        games[0];
      setGameId(targetGame?.id ?? '');
      setName('');
      setStartDate(getTodayDateString(new Date(), targetGame?.timezone));
      setEndDate('');
      setNotes('');
    }
    setError(null);
  }, [isOpen, initialVersion, games, defaultGameId]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!gameId) {
      setError('請選擇所屬遊戲');
      return;
    }
    if (!name.trim()) {
      setError('請輸入版本名稱或版本號（例如：3.3、2.5「版本標題」）');
      return;
    }
    if (!startDate) {
      setError('請選擇版本開始日期');
      return;
    }
    if (endDate && endDate < startDate) {
      setError('版本結束日期不可早於開始日期');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await onSubmit(
        {
          gameId,
          name: name.trim(),
          startDate,
          endDate: endDate || null,
          notes: notes.trim(),
        },
        initialVersion?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存版本失敗，請稍後再試');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0E1625]/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="version-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#2B3D57] bg-[#1A2940] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#2B3D57] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <History className="h-5 w-5 text-[#8294F5]" />
            <h2
              id="version-modal-title"
              className="text-lg font-semibold text-[#EDF3FC]"
            >
              {initialVersion ? '編輯版本紀錄' : '新增遊戲版本'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#9AABC2] hover:bg-[#131F32] hover:text-[#EDF3FC]"
            aria-label="關閉視窗"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div className="rounded-xl border border-[#E47B88]/45 bg-[#E47B88]/12 px-4 py-2.5 text-sm text-[#E47B88]">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#EDF3FC]">
              所屬遊戲 <span className="text-[#E47B88]">*</span>
            </label>
            <select
              value={gameId}
              onChange={(e) => setGameId(e.target.value)}
              disabled={Boolean(initialVersion)}
              className="w-full rounded-xl border border-[#2B3D57] bg-[#131F32] px-3.5 py-2.5 text-sm text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none disabled:opacity-60"
              required
            >
              {games.length === 0 && <option value="">尚未建立遊戲</option>}
              {games.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}（{g.region}）
                </option>
              ))}
            </select>
            {initialVersion && (
              <p className="mt-1 text-[11px] text-[#9AABC2]">
                為維持歷史活動歸屬一致，編輯既有版本時不可變更所屬遊戲。
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#EDF3FC]">
              版本名稱 / 版本號 <span className="text-[#E47B88]">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：3.3「版本名稱」、2.5、週年慶檔期"
              className="w-full rounded-xl border border-[#2B3D57] bg-[#131F32] px-3.5 py-2.5 text-sm text-[#EDF3FC] placeholder-[#9AABC2]/60 focus:border-[#8294F5] focus:outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#EDF3FC]">
                版本開始日 <span className="text-[#E47B88]">*</span>
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-[#2B3D57] bg-[#131F32] px-3.5 py-2.5 text-sm text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#EDF3FC]">
                版本結束日（選填）
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl border border-[#2B3D57] bg-[#131F32] px-3.5 py-2.5 text-sm text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-[#9AABC2]">
                尚未確定結束日時可留空。
              </p>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#EDF3FC]">
              版本筆記（選填）
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="記錄本版本主打角色、重大系統更新或抽卡資源預估..."
              className="w-full rounded-xl border border-[#2B3D57] bg-[#131F32] px-3.5 py-2.5 text-sm text-[#EDF3FC] placeholder-[#9AABC2]/60 focus:border-[#8294F5] focus:outline-none"
            />
          </div>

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
              disabled={isSubmitting || games.length === 0}
              className="rounded-xl bg-[#8294F5] px-5 py-2 text-sm font-semibold text-[#0E1625] shadow-md shadow-[#8294F5]/20 hover:bg-[#93A3F8] transition-colors disabled:opacity-50"
            >
              {isSubmitting
                ? '儲存中...'
                : initialVersion
                  ? '儲存變更'
                  : '建立版本'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}