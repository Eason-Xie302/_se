import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CalendarClock, CopyPlus, Info, X } from 'lucide-react';
import {
  COMMON_TIMEZONES,
  DATE_PRECISION_LABELS,
  DEFAULT_TIMEZONE,
  EVENT_CATEGORY_GROUP_OPTIONS,
  EVENT_STATUS_LABELS,
  EVENT_STATUS_OPTIONS,
  EVENT_TYPE_OPTIONS,
  USER_PROGRESS_OPTIONS,
} from '../core/constants';
import {
  computeEventStatus,
  createUnknownDatePoint,
  getTodayDateString,
  normalizeEventDatePoint,
  validateEventDateRange,
} from '../core/dateUtils';
import type {
  EventDatePoint,
  EventDatePrecision,
  Game,
  GameEvent,
  GameEventInput,
  GameEventStatus,
  GameEventType,
  GameVersion,
  UserEventProgress,
} from '../core/types';

interface EventModalProps {
  isOpen: boolean;
  initialEvent: GameEvent | null;
  /** 第 3.5 階段新增：供「複製至下期」帶入平移後的活動草稿（建立新活動而非覆寫舊活動） */
  prefillDraft?: GameEventInput | null;
  games: Game[];
  versions?: GameVersion[];
  defaultGameId?: string;
  defaultVersionId?: string | null;
  onClose: () => void;
  onSubmit: (input: GameEventInput, editId?: string) => Promise<void>;
}

const PRECISIONS: readonly EventDatePrecision[] = [
  'unknown',
  'date',
  'datetime',
];

function DatePointEditor({
  label,
  value,
  defaultTime,
  onChange,
}: {
  label: string;
  value: EventDatePoint;
  defaultTime: string;
  onChange: (next: EventDatePoint) => void;
}) {
  const handlePrecisionChange = (precision: EventDatePrecision) => {
    if (precision === 'unknown') {
      onChange({
        date: null,
        time: null,
        timezone: value.timezone,
        precision: 'unknown',
      });
      return;
    }

    const fallbackDate =
      value.date || getTodayDateString(new Date(), value.timezone);

    if (precision === 'date') {
      onChange({
        date: fallbackDate,
        time: null,
        timezone: value.timezone,
        precision: 'date',
      });
      return;
    }

    onChange({
      date: fallbackDate,
      time: value.time || defaultTime,
      timezone: value.timezone,
      precision: 'datetime',
    });
  };

  return (
    <div className="rounded-xl border border-[#2B3D57] bg-[#131F32] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-[#EDF3FC]">{label}</span>

        <div className="inline-flex rounded-lg border border-[#2B3D57] bg-[#0E1625] p-0.5">
          {PRECISIONS.map((precision) => {
            const active = value.precision === precision;
            return (
              <button
                key={precision}
                type="button"
                onClick={() => handlePrecisionChange(precision)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[#8294F5] text-[#0E1625] font-semibold'
                    : 'text-[#9AABC2] hover:text-[#EDF3FC]'
                }`}
              >
                {DATE_PRECISION_LABELS[precision]}
              </button>
            );
          })}
        </div>
      </div>

      {value.precision === 'unknown' ? (
        <p className="text-xs text-[#9AABC2]">
          目前標記為「尚未公布」（資料庫將儲存為 null，絕不填入假日期），待官方公告後隨時回來補上即可。
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs text-[#9AABC2]">日期</label>
            <input
              type="date"
              value={value.date ?? ''}
              onChange={(e) =>
                onChange({ ...value, date: e.target.value || null })
              }
              className="w-full rounded-lg border border-[#2B3D57] bg-[#1A2940] px-3 py-2 text-sm text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
              required
            />
          </div>

          {value.precision === 'datetime' && (
            <div>
              <label className="mb-1 block text-xs text-[#9AABC2]">
                時間（24 小時制）
              </label>
              <input
                type="time"
                value={value.time ?? ''}
                onChange={(e) =>
                  onChange({ ...value, time: e.target.value || null })
                }
                className="w-full rounded-lg border border-[#2B3D57] bg-[#1A2940] px-3 py-2 text-sm text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
                required
              />
            </div>
          )}

          <div
            className={
              value.precision === 'date' ? 'sm:col-span-2' : 'sm:col-span-1'
            }
          >
            <label className="mb-1 block text-xs text-[#9AABC2]">時區</label>
            <select
              value={value.timezone}
              onChange={(e) => onChange({ ...value, timezone: e.target.value })}
              className="w-full rounded-lg border border-[#2B3D57] bg-[#1A2940] px-3 py-2 text-sm text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
            >
              {COMMON_TIMEZONES.map((tzOption) => (
                <option key={tzOption.value} value={tzOption.value}>
                  {tzOption.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
    </div>
  );
}

export function EventModal({
  isOpen,
  initialEvent,
  prefillDraft = null,
  games,
  versions = [],
  defaultGameId,
  defaultVersionId,
  onClose,
  onSubmit,
}: EventModalProps) {
  const [gameId, setGameId] = useState('');
  const [versionId, setVersionId] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<GameEventType>('limited_event');
  const [status, setStatus] = useState<GameEventStatus>('tba');
  const [userProgress, setUserProgress] = useState<UserEventProgress>('todo');
  const [startAt, setStartAt] = useState<EventDatePoint>(
    createUnknownDatePoint(DEFAULT_TIMEZONE)
  );
  const [endAt, setEndAt] = useState<EventDatePoint>(
    createUnknownDatePoint(DEFAULT_TIMEZONE)
  );
  const [officialUrl, setOfficialUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isDuplicateDraftMode = !initialEvent && prefillDraft !== null;

  useEffect(() => {
    if (!isOpen) return;

    if (initialEvent) {
      setGameId(initialEvent.gameId);
      setVersionId(initialEvent.versionId ?? '');
      setName(initialEvent.name);
      setType(initialEvent.type);
      setStatus(initialEvent.status);
      setUserProgress(initialEvent.userProgress ?? 'todo');
      setStartAt({ ...initialEvent.startAt });
      setEndAt({ ...initialEvent.endAt });
      setOfficialUrl(initialEvent.officialUrl ?? '');
      setNotes(initialEvent.notes);
    } else if (prefillDraft) {
      setGameId(prefillDraft.gameId);
      setVersionId(prefillDraft.versionId ?? '');
      setName(prefillDraft.name);
      setType(prefillDraft.type);
      setStatus(prefillDraft.status);
      setUserProgress(prefillDraft.userProgress ?? 'todo');
      setStartAt({ ...prefillDraft.startAt });
      setEndAt({ ...prefillDraft.endAt });
      setOfficialUrl(prefillDraft.officialUrl ?? '');
      setNotes(prefillDraft.notes);
    } else {
      const targetGame =
        games.find((g) => g.id === defaultGameId) ??
        games.find((g) => g.isActive) ??
        games[0];
      const tz = targetGame?.timezone ?? DEFAULT_TIMEZONE;
      const validPresetVersion =
        defaultVersionId &&
        versions.some(
          (v) => v.id === defaultVersionId && v.gameId === targetGame?.id
        )
          ? defaultVersionId
          : '';

      setGameId(targetGame?.id ?? '');
      setVersionId(validPresetVersion);
      setName('');
      setType('limited_event');
      setStatus('tba');
      setUserProgress('todo');
      setStartAt(createUnknownDatePoint(tz));
      setEndAt(createUnknownDatePoint(tz));
      setOfficialUrl('');
      setNotes('');
    }
    setError(null);
  }, [
    isOpen,
    initialEvent,
    prefillDraft,
    games,
    versions,
    defaultGameId,
    defaultVersionId,
  ]);

  // 依據目前所選遊戲，動態聯動該遊戲底下的版本選單（依開始日由新到舊）
  const availableVersions = useMemo(() => {
    return versions
      .filter((v) => v.gameId === gameId)
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
  }, [versions, gameId]);

  const dateValidation = useMemo(
    () => validateEventDateRange(startAt, endAt),
    [startAt, endAt]
  );

  const previewStatus = useMemo(
    () => computeEventStatus(startAt, endAt, status),
    [startAt, endAt, status]
  );

  const bothDatesKnown =
    startAt.precision !== 'unknown' && endAt.precision !== 'unknown';

  if (!isOpen) return null;

  const handleGameChange = (nextGameId: string) => {
    setGameId(nextGameId);

    const stillValid = versions.some(
      (v) => v.id === versionId && v.gameId === nextGameId
    );
    if (!stillValid) {
      setVersionId('');
    }

    if (!initialEvent && !prefillDraft) {
      const selected = games.find((g) => g.id === nextGameId);
      if (selected) {
        setStartAt((prev) => ({ ...prev, timezone: selected.timezone }));
        setEndAt((prev) => ({ ...prev, timezone: selected.timezone }));
      }
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!gameId) {
      setError('請先選擇所屬遊戲');
      return;
    }
    if (!name.trim()) {
      setError('請輸入活動名稱');
      return;
    }

    const normalizedStart = normalizeEventDatePoint(startAt);
    const normalizedEnd = normalizeEventDatePoint(endAt);
    const validation = validateEventDateRange(normalizedStart, normalizedEnd);
    if (!validation.valid) {
      setError(validation.error);
      return;
    }

    const trimmedUrl = officialUrl.trim();
    if (trimmedUrl && !/^https?:\/\//i.test(trimmedUrl)) {
      setError('官方公告網址請以 http:// 或 https:// 開頭');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      const payload: GameEventInput = {
        gameId,
        versionId: versionId || null,
        name: name.trim(),
        type,
        startAt: normalizedStart,
        endAt: normalizedEnd,
        status,
        officialUrl: trimmedUrl || null,
        sourceType: initialEvent?.sourceType ?? 'manual',
        sourceLogId: initialEvent?.sourceLogId ?? null,
        isManuallyEdited: initialEvent ? true : false,
        userProgress,
        notes: notes.trim(),
      };
      await onSubmit(payload, initialEvent?.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存活動失敗，請稍後再試');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0E1625]/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#2B3D57] bg-[#1A2940] shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#2B3D57] bg-[#1A2940]/95 px-6 py-4 backdrop-blur-sm">
          <div className="flex items-center gap-2.5">
            {isDuplicateDraftMode ? (
              <CopyPlus className="h-5 w-5 text-[#55B9CC]" />
            ) : (
              <CalendarClock className="h-5 w-5 text-[#55B9CC]" />
            )}
            <h2
              id="event-modal-title"
              className="text-lg font-semibold text-[#EDF3FC]"
            >
              {initialEvent
                ? '編輯活動'
                : isDuplicateDraftMode
                  ? '複製至下期（新增活動）'
                  : '新增活動'}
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

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          {isDuplicateDraftMode && (
            <div className="rounded-xl border border-[#55B9CC]/40 bg-[#55B9CC]/12 px-4 py-2.5 text-xs leading-relaxed text-[#EDF3FC]">
              已自動將開始與結束日期往後平移，並將個人進度重設為「未完成」。確認名稱、版本與日期無誤後，按下「建立下期活動」即可新增（不會覆蓋原本這期）。
            </div>
          )}

          {(error || !dateValidation.valid) && (
            <div className="rounded-xl border border-[#E47B88]/45 bg-[#E47B88]/12 px-4 py-2.5 text-sm text-[#E47B88]">
              {error || dateValidation.error}
            </div>
          )}

          {/* 所屬遊戲 與 歸屬版本（聯動） */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#EDF3FC]">
                所屬遊戲 <span className="text-[#E47B88]">*</span>
              </label>
              <select
                value={gameId}
                onChange={(e) => handleGameChange(e.target.value)}
                className="w-full rounded-xl border border-[#2B3D57] bg-[#131F32] px-3.5 py-2.5 text-sm text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
                required
              >
                {games.length === 0 && (
                  <option value="">尚未建立任何遊戲</option>
                )}
                {games.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}（{g.region}）{g.isActive ? '' : ' [已隱藏]'}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#EDF3FC]">
                歸屬版本（選填）
              </label>
              <select
                value={versionId}
                onChange={(e) => setVersionId(e.target.value)}
                className="w-full rounded-xl border border-[#2B3D57] bg-[#131F32] px-3.5 py-2.5 text-sm text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
              >
                <option value="">不指定版本（獨立活動）</option>
                {availableVersions.map((ver) => (
                  <option key={ver.id} value={ver.id}>
                    {ver.name}（{ver.startDate} 起）
                  </option>
                ))}
              </select>
              {availableVersions.length === 0 && gameId && (
                <p className="mt-1 text-[11px] text-[#9AABC2]">
                  此遊戲尚未建立版本，可至「版本歷史」頁面新增或於「遊戲管理」填寫目前版本自動連動。
                </p>
              )}
            </div>
          </div>

          {/* 活動類型 與 活動名稱 */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#EDF3FC]">
                活動類型
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as GameEventType)}
                className="w-full rounded-xl border border-[#2B3D57] bg-[#131F32] px-3.5 py-2.5 text-sm text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
              >
                {EVENT_CATEGORY_GROUP_OPTIONS.map((groupOpt) => (
                  <optgroup
                    key={groupOpt.value}
                    label={`── ${groupOpt.label} ──`}
                  >
                    {EVENT_TYPE_OPTIONS.filter(
                      (opt) => opt.group === groupOpt.value
                    ).map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-sm font-medium text-[#EDF3FC]">
                活動名稱 <span className="text-[#E47B88]">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：上半限定角色卡池、混沌回憶、雙倍素材掉落"
                className="w-full rounded-xl border border-[#2B3D57] bg-[#131F32] px-3.5 py-2.5 text-sm text-[#EDF3FC] placeholder-[#9AABC2]/60 focus:border-[#8294F5] focus:outline-none"
                required
              />
            </div>
          </div>

          {/* 開始與結束時間設定 */}
          <div className="space-y-3">
            <DatePointEditor
              label="開始時間"
              value={startAt}
              defaultTime="11:00"
              onChange={setStartAt}
            />
            <DatePointEditor
              label="結束時間"
              value={endAt}
              defaultTime="03:59"
              onChange={setEndAt}
            />
          </div>

          {/* 活動狀態、個人處理進度與自動判定提示 */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#EDF3FC]">
                活動狀態
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as GameEventStatus)}
                className="w-full rounded-xl border border-[#2B3D57] bg-[#131F32] px-3.5 py-2.5 text-sm text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
              >
                {EVENT_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#EDF3FC]">
                個人處理進度
              </label>
              <select
                value={userProgress}
                onChange={(e) =>
                  setUserProgress(e.target.value as UserEventProgress)
                }
                className="w-full rounded-xl border border-[#2B3D57] bg-[#131F32] px-3.5 py-2.5 text-sm text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
              >
                {USER_PROGRESS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-[#2B3D57] bg-[#131F32] px-3 py-2 text-xs text-[#9AABC2]">
              <Info className="h-4 w-4 shrink-0 text-[#55B9CC]" />
              <div className="min-w-0">
                <div className="truncate font-medium text-[#EDF3FC]">
                  即時：{EVENT_STATUS_LABELS[previewStatus]}
                </div>
                <div className="mt-0.5 text-[11px] text-[#9AABC2]">
                  {bothDatesKnown
                    ? '依目前時間自動判定'
                    : '日期缺漏將維持待公布'}
                </div>
              </div>
            </div>
          </div>

          {/* 官方公告連結 */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#EDF3FC]">
              官方公告連結（選填）
            </label>
            <input
              type="url"
              value={officialUrl}
              onChange={(e) => setOfficialUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl border border-[#2B3D57] bg-[#131F32] px-3.5 py-2.5 text-sm text-[#EDF3FC] placeholder-[#9AABC2]/60 focus:border-[#8294F5] focus:outline-none"
            />
          </div>

          {/* 備註 */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#EDF3FC]">
              備註（選填）
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="可記錄抽卡規劃、高難關卡弱點與獎勵重點、兌換碼或前瞻待補項目..."
              className="w-full rounded-xl border border-[#2B3D57] bg-[#131F32] px-3.5 py-2.5 text-sm text-[#EDF3FC] placeholder-[#9AABC2]/60 focus:border-[#8294F5] focus:outline-none"
            />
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
              disabled={
                isSubmitting || !dateValidation.valid || games.length === 0
              }
              className="rounded-xl bg-[#8294F5] px-5 py-2 text-sm font-semibold text-[#0E1625] shadow-md shadow-[#8294F5]/20 hover:bg-[#93A3F8] transition-colors disabled:opacity-50"
            >
              {isSubmitting
                ? '儲存中...'
                : initialEvent
                  ? '儲存變更'
                  : isDuplicateDraftMode
                    ? '建立下期活動'
                    : '新增活動'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}