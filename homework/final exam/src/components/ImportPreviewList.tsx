import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  FileText,
  GitCompare,
  PlusCircle,
  RefreshCw,
  ShieldAlert,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  DATE_PRECISION_LABELS,
  EVENT_STATUS_LABELS,
  EVENT_TYPE_LABELS,
} from '../core/constants';
import { validateEventDateRange } from '../core/dateUtils';
import type {
  EventDatePoint,
  EventDatePrecision,
  Game,
  GameEventStatus,
  GameEventType,
  GameVersion,
  ImportAction,
  ImportConfidence,
  ImportPreviewItem,
  ParsedEventDraft,
} from '../core/types';

interface ImportPreviewListProps {
  items: ImportPreviewItem[];
  targetGame: Game | undefined;
  targetVersion: GameVersion | undefined;
  isExecuting: boolean;
  onToggleSelect: (draftId: string) => void;
  onToggleSelectAll: (selected: boolean) => void;
  onChangeAction: (draftId: string, action: ImportAction) => void;
  onUpdateDraft: (
    draftId: string,
    updater: (draft: ParsedEventDraft) => ParsedEventDraft
  ) => void;
  onRemoveDraft: (draftId: string) => void;
  onConfirmImport: () => Promise<void>;
  onClearPreview: () => void;
}

const EVENT_TYPE_LIST: readonly GameEventType[] = [
  'character_banner',
  'weapon_banner',
  'rerun_banner',
  'limited_event',
  'limited_quest',
  'high_difficulty_challenge',
  'version_update',
  'other',
];

const EVENT_STATUS_LIST: readonly GameEventStatus[] = [
  'tba',
  'unconfirmed',
  'confirmed',
  'upcoming',
  'ongoing',
  'ended',
];

const PRECISION_LIST: readonly EventDatePrecision[] = [
  'unknown',
  'date',
  'datetime',
];

const CONFIDENCE_META: Record<
  ImportConfidence,
  { label: string; className: string }
> = {
  high: {
    label: '高信心解析',
    className: 'border-[#55BBA7]/40 bg-[#55BBA7]/15 text-[#55BBA7]',
  },
  medium: {
    label: '中信心・建議核對',
    className: 'border-[#E4B65F]/40 bg-[#E4B65F]/15 text-[#E4B65F]',
  },
  low: {
    label: '低信心・請手動確認',
    className: 'border-[#E47B88]/40 bg-[#E47B88]/15 text-[#E47B88]',
  },
};

function validateDraftItem(draft: ParsedEventDraft): string[] {
  const errors: string[] = [];

  if (!draft.name.trim()) {
    errors.push('活動名稱不可為空');
  }

  if (draft.startAt.precision !== 'unknown' && !draft.startAt.date) {
    errors.push('已選擇開始日期精度，請填入開始日期或切換為「尚未公布」');
  }
  if (draft.startAt.precision === 'datetime' && !draft.startAt.time) {
    errors.push('已選擇開始「日期與時分」，請填入開始時間');
  }

  if (draft.endAt.precision !== 'unknown' && !draft.endAt.date) {
    errors.push('已選擇結束日期精度，請填入結束日期或切換為「尚未公布」');
  }
  if (draft.endAt.precision === 'datetime' && !draft.endAt.time) {
    errors.push('已選擇結束「日期與時分」，請填入結束時間');
  }

  const rangeCheck = validateEventDateRange(draft.startAt, draft.endAt);
  if (!rangeCheck.valid && rangeCheck.error) {
    errors.push(rangeCheck.error);
  }

  return errors;
}

function updateDatePointPrecision(
  point: EventDatePoint,
  nextPrecision: EventDatePrecision
): EventDatePoint {
  if (nextPrecision === 'unknown') {
    return {
      ...point,
      precision: 'unknown',
      date: null,
      time: null,
    };
  }

  if (nextPrecision === 'date') {
    return {
      ...point,
      precision: 'date',
      date: point.date,
      time: null,
    };
  }

  return {
    ...point,
    precision: 'datetime',
    date: point.date,
    time: point.time ?? '12:00',
  };
}

export function ImportPreviewList({
  items,
  targetGame,
  targetVersion,
  isExecuting,
  onToggleSelect,
  onToggleSelectAll,
  onChangeAction,
  onUpdateDraft,
  onRemoveDraft,
  onConfirmImport,
  onClearPreview,
}: ImportPreviewListProps) {
  const [expandedRawIds, setExpandedRawIds] = useState<Record<string, boolean>>(
    {}
  );

  const toggleRawSegment = (draftId: string) => {
    setExpandedRawIds((prev) => ({
      ...prev,
      [draftId]: !prev[draftId],
    }));
  };

  const validationMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const item of items) {
      map.set(item.draft.draftId, validateDraftItem(item.draft));
    }
    return map;
  }, [items]);

  const summary = useMemo(() => {
    let selectedCount = 0;
    let createCount = 0;
    let updateCount = 0;
    let skipCount = 0;
    let protectedCount = 0;
    let invalidActiveCount = 0;

    for (const item of items) {
      if (item.match.matchStatus === 'protected_manual') {
        protectedCount += 1;
      }

      if (!item.selected || item.action === 'skip') {
        skipCount += 1;
        continue;
      }

      selectedCount += 1;
      if (item.action === 'create') {
        createCount += 1;
      } else if (item.action === 'update') {
        updateCount += 1;
      }

      const errs = validationMap.get(item.draft.draftId) ?? [];
      if (errs.length > 0) {
        invalidActiveCount += 1;
      }
    }

    return {
      total: items.length,
      selectedCount,
      createCount,
      updateCount,
      skipCount,
      protectedCount,
      invalidActiveCount,
      allSelected: items.length > 0 && items.every((it) => it.selected),
    };
  }, [items, validationMap]);

  if (items.length === 0) {
    return null;
  }

  const canConfirm =
    !isExecuting &&
    Boolean(targetGame) &&
    summary.createCount + summary.updateCount > 0 &&
    summary.invalidActiveCount === 0;

  return (
    <section className="space-y-4 rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-5 sm:p-6">
      {/* 預覽標頭與統計摘要 */}
      <div className="flex flex-col gap-3 border-b border-[#2B3D57]/80 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-[#EDF3FC]">
              匯入預覽與重複比對清單（共 {summary.total} 筆草稿）
            </h2>
            {targetGame && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2B3D57] bg-[#131F32] px-2.5 py-0.5 text-xs text-[#EDF3FC]">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: targetGame.color }}
                />
                {targetGame.name}
                {targetVersion ? ` ・ ${targetVersion.name}` : ''}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-[#9AABC2]">
            僅與目標遊戲底下的既有活動比對；可直接在下方修改名稱、類型、起訖時間精度與動作，確認無誤後一次寫入本機資料庫。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleSelectAll(!summary.allSelected)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B3D57] bg-[#131F32] px-3 py-1.5 text-xs font-medium text-[#EDF3FC] hover:border-[#8294F5]/60 hover:bg-[#1E2F49] transition-colors"
          >
            {summary.allSelected ? (
              <CheckSquare className="h-3.5 w-3.5 text-[#55B9CC]" />
            ) : (
              <Square className="h-3.5 w-3.5 text-[#9AABC2]" />
            )}
            {summary.allSelected ? '全部取消勾選' : '全部勾選'}
          </button>

          <button
            type="button"
            onClick={onClearPreview}
            disabled={isExecuting}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B3D57] bg-[#131F32] px-3 py-1.5 text-xs font-medium text-[#9AABC2] hover:border-[#E47B88]/50 hover:text-[#E47B88] transition-colors disabled:opacity-40"
          >
            <X className="h-3.5 w-3.5" />
            清除預覽
          </button>
        </div>
      </div>

      {/* 批次執行摘要橫條 */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#55BBA7]/35 bg-[#55BBA7]/12 px-2.5 py-1 font-medium text-[#55BBA7]">
          <PlusCircle className="h-3.5 w-3.5" />
          預計新增 {summary.createCount} 筆
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#8294F5]/35 bg-[#8294F5]/12 px-2.5 py-1 font-medium text-[#8294F5]">
          <RefreshCw className="h-3.5 w-3.5" />
          預計更新 {summary.updateCount} 筆
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#2B3D57] bg-[#131F32] px-2.5 py-1 font-medium text-[#9AABC2]">
          略過／未勾選 {summary.skipCount} 筆
        </span>
        {summary.protectedCount > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4B65F]/40 bg-[#E4B65F]/15 px-2.5 py-1 font-medium text-[#E4B65F]">
            <ShieldAlert className="h-3.5 w-3.5" />
            手動修改保護 {summary.protectedCount} 筆
          </span>
        )}
        {summary.invalidActiveCount > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#E47B88]/45 bg-[#E47B88]/15 px-2.5 py-1 font-medium text-[#E47B88]">
            <AlertCircle className="h-3.5 w-3.5" />
            {summary.invalidActiveCount} 筆有欄位驗證錯誤
          </span>
        )}
      </div>

      {/* 逐筆預覽與行內編輯卡片 */}
      <div className="space-y-4">
        {items.map((item, idx) => {
          const { draft, match, selected, action } = item;
          const errors = validationMap.get(draft.draftId) ?? [];
          const isActiveWrite = selected && action !== 'skip';
          const isProtected = match.matchStatus === 'protected_manual';
          const isUpdateAvailable = match.matchStatus === 'update_available';
          const confidenceInfo = CONFIDENCE_META[draft.confidence];
          const isRawExpanded = Boolean(expandedRawIds[draft.draftId]);

          return (
            <div
              key={draft.draftId}
              className={`rounded-xl border p-4 transition-colors ${
                !selected || action === 'skip'
                  ? 'border-[#2B3D57]/70 bg-[#131F32]/65 opacity-80'
                  : errors.length > 0
                    ? 'border-[#E47B88]/60 bg-[#131F32]'
                    : isProtected
                      ? 'border-[#E4B65F]/55 bg-[#131F32]'
                      : 'border-[#2B3D57] bg-[#131F32]'
              }`}
            >
              {/* 卡片頂部：勾選、編號、比對狀態徽章、動作選擇與移除 */}
              <div className="flex flex-col gap-3 border-b border-[#2B3D57]/70 pb-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleSelect(draft.draftId)}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-[#EDF3FC] hover:text-[#55B9CC] transition-colors"
                  >
                    {selected ? (
                      <CheckSquare className="h-4 w-4 shrink-0 text-[#55B9CC]" />
                    ) : (
                      <Square className="h-4 w-4 shrink-0 text-[#9AABC2]" />
                    )}
                    <span>草稿 #{idx + 1}</span>
                  </button>

                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${confidenceInfo.className}`}
                  >
                    {confidenceInfo.label}
                  </span>

                  {match.matchStatus === 'new' && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#55BBA7]/40 bg-[#55BBA7]/15 px-2 py-0.5 text-[11px] font-medium text-[#55BBA7]">
                      <CheckCircle2 className="h-3 w-3" />
                      無重複・新活動
                    </span>
                  )}

                  {isUpdateAvailable && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#8294F5]/45 bg-[#8294F5]/15 px-2 py-0.5 text-[11px] font-medium text-[#8294F5]">
                      <GitCompare className="h-3 w-3" />
                      偵測重複（相似度 {Math.round(match.similarity * 100)}%）
                    </span>
                  )}

                  {isProtected && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#E4B65F]/60 bg-[#E4B65F]/20 px-2 py-0.5 text-[11px] font-semibold text-[#E4B65F]">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      已手動修改保護（預設略過）
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <label className="sr-only" htmlFor={`action-${draft.draftId}`}>
                    匯入動作
                  </label>
                  <select
                    id={`action-${draft.draftId}`}
                    value={action}
                    onChange={(e) =>
                      onChangeAction(
                        draft.draftId,
                        e.target.value as ImportAction
                      )
                    }
                    className="rounded-lg border border-[#2B3D57] bg-[#0E1625] px-2.5 py-1.5 text-xs font-medium text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
                  >
                    {match.matchedEvent ? (
                      <>
                        <option value="update">
                          {isProtected
                            ? '覆蓋更新（解除手動保護）'
                            : '更新既有活動'}
                        </option>
                        <option value="create">改為新增獨立活動</option>
                        <option value="skip">略過此筆</option>
                      </>
                    ) : (
                      <>
                        <option value="create">新增活動</option>
                        <option value="skip">略過此筆</option>
                      </>
                    )}
                  </select>

                  <button
                    type="button"
                    onClick={() => onRemoveDraft(draft.draftId)}
                    className="rounded-lg border border-[#2B3D57] bg-[#0E1625] p-1.5 text-[#9AABC2] hover:border-[#E47B88]/50 hover:text-[#E47B88] transition-colors"
                    title="從預覽清單移除"
                    aria-label="從預覽清單移除"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* 手動修改保護警告與既有活動差異摘要 */}
              {match.matchedEvent && (
                <div
                  className={`mt-3 rounded-xl border p-3 text-xs ${
                    isProtected
                      ? 'border-[#E4B65F]/45 bg-[#E4B65F]/10'
                      : 'border-[#8294F5]/35 bg-[#8294F5]/8'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-medium text-[#EDF3FC]">
                      比對到同遊戲既有活動：「{match.matchedEvent.name}」
                    </div>
                    <span className="text-[11px] text-[#9AABC2]">
                      名稱相似度 {Math.round(match.similarity * 100)}%
                    </span>
                  </div>

                  {isProtected && (
                    <p className="mt-1 leading-relaxed text-[#E4B65F]">
                      此活動曾由你手動編輯過（isManuallyEdited = true），系統預設「略過」以防誤蓋；若確認要以本次公告覆寫，可手動切換為「覆蓋更新」或「改為新增」。
                    </p>
                  )}

                  {match.diffs.length > 0 ? (
                    <div className="mt-2 space-y-1.5 border-t border-[#2B3D57]/60 pt-2">
                      <div className="text-[11px] font-medium text-[#9AABC2]">
                        更新前後關鍵欄位差異：
                      </div>
                      {match.diffs.map((diff) => (
                        <div
                          key={diff.field}
                          className="flex flex-wrap items-center gap-1.5 text-[11px]"
                        >
                          <span className="rounded bg-[#0E1625] px-1.5 py-0.5 font-medium text-[#9AABC2]">
                            {diff.label}
                          </span>
                          <span className="text-[#9AABC2] line-through">
                            {diff.before}
                          </span>
                          <ArrowRight className="h-3 w-3 shrink-0 text-[#55B9CC]" />
                          <span className="font-medium text-[#EDF3FC]">
                            {diff.after}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-1.5 text-[11px] text-[#9AABC2]">
                      本次解析內容與既有活動關鍵欄位一致。
                    </div>
                  )}
                </div>
              )}

              {/* 解析提示訊息 */}
              {draft.warnings.length > 0 && (
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#E4B65F]/35 bg-[#E4B65F]/8 px-3 py-2 text-xs text-[#E4B65F]">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <ul className="space-y-0.5">
                    {draft.warnings.map((warning) => (
                      <li key={warning}>{warning}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* 行內編輯欄位 */}
              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-12">
                {/* 活動名稱 */}
                <div className="md:col-span-6">
                  <label
                    htmlFor={`name-${draft.draftId}`}
                    className="mb-1 block text-xs font-medium text-[#9AABC2]"
                  >
                    活動名稱
                  </label>
                  <input
                    id={`name-${draft.draftId}`}
                    type="text"
                    value={draft.name}
                    onChange={(e) =>
                      onUpdateDraft(draft.draftId, (prev) => ({
                        ...prev,
                        name: e.target.value,
                      }))
                    }
                    placeholder="請輸入活動名稱"
                    className="w-full rounded-lg border border-[#2B3D57] bg-[#0E1625] px-3 py-2 text-sm text-[#EDF3FC] placeholder:text-[#9AABC2]/50 focus:border-[#8294F5] focus:outline-none"
                  />
                </div>

                {/* 活動類型 */}
                <div className="md:col-span-3">
                  <label
                    htmlFor={`type-${draft.draftId}`}
                    className="mb-1 block text-xs font-medium text-[#9AABC2]"
                  >
                    活動類型
                  </label>
                  <select
                    id={`type-${draft.draftId}`}
                    value={draft.type}
                    onChange={(e) =>
                      onUpdateDraft(draft.draftId, (prev) => ({
                        ...prev,
                        type: e.target.value as GameEventType,
                      }))
                    }
                    className="w-full rounded-lg border border-[#2B3D57] bg-[#0E1625] px-2.5 py-2 text-sm text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
                  >
                    {EVENT_TYPE_LIST.map((eventType) => (
                      <option key={eventType} value={eventType}>
                        {EVENT_TYPE_LABELS[eventType]}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 活動狀態 */}
                <div className="md:col-span-3">
                  <label
                    htmlFor={`status-${draft.draftId}`}
                    className="mb-1 block text-xs font-medium text-[#9AABC2]"
                  >
                    狀態標記
                  </label>
                  <select
                    id={`status-${draft.draftId}`}
                    value={draft.status}
                    onChange={(e) =>
                      onUpdateDraft(draft.draftId, (prev) => ({
                        ...prev,
                        status: e.target.value as GameEventStatus,
                      }))
                    }
                    className="w-full rounded-lg border border-[#2B3D57] bg-[#0E1625] px-2.5 py-2 text-sm text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
                  >
                    {EVENT_STATUS_LIST.map((st) => (
                      <option key={st} value={st}>
                        {EVENT_STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 開始時間編輯區 */}
                <div className="rounded-xl border border-[#2B3D57]/80 bg-[#0E1625]/70 p-3 md:col-span-6">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#EDF3FC]">
                      開始時間（{draft.startAt.timezone}）
                    </span>
                    <select
                      aria-label="開始時間精度"
                      value={draft.startAt.precision}
                      onChange={(e) =>
                        onUpdateDraft(draft.draftId, (prev) => ({
                          ...prev,
                          startAt: updateDatePointPrecision(
                            prev.startAt,
                            e.target.value as EventDatePrecision
                          ),
                        }))
                      }
                      className="rounded-md border border-[#2B3D57] bg-[#131F32] px-2 py-1 text-[11px] text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
                    >
                      {PRECISION_LIST.map((prec) => (
                        <option key={prec} value={prec}>
                          {DATE_PRECISION_LABELS[prec]}
                        </option>
                      ))}
                    </select>
                  </div>

                  {draft.startAt.precision === 'unknown' ? (
                    <div className="rounded-lg border border-dashed border-[#2B3D57] px-3 py-2 text-xs text-[#E4B65F]">
                      開始日期尚未公布（維持 null，不填假日期）
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="date"
                        aria-label="開始日期"
                        value={draft.startAt.date ?? ''}
                        onChange={(e) =>
                          onUpdateDraft(draft.draftId, (prev) => ({
                            ...prev,
                            startAt: {
                              ...prev.startAt,
                              date: e.target.value || null,
                            },
                          }))
                        }
                        className="w-full rounded-lg border border-[#2B3D57] bg-[#131F32] px-2.5 py-1.5 text-xs text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
                      />
                      {draft.startAt.precision === 'datetime' && (
                        <input
                          type="time"
                          aria-label="開始時分"
                          value={draft.startAt.time ?? ''}
                          onChange={(e) =>
                            onUpdateDraft(draft.draftId, (prev) => ({
                              ...prev,
                              startAt: {
                                ...prev.startAt,
                                time: e.target.value || null,
                              },
                            }))
                          }
                          className="w-full rounded-lg border border-[#2B3D57] bg-[#131F32] px-2.5 py-1.5 text-xs text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
                        />
                      )}
                    </div>
                  )}
                </div>

                {/* 結束時間編輯區 */}
                <div className="rounded-xl border border-[#2B3D57]/80 bg-[#0E1625]/70 p-3 md:col-span-6">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#EDF3FC]">
                      結束時間（{draft.endAt.timezone}）
                    </span>
                    <select
                      aria-label="結束時間精度"
                      value={draft.endAt.precision}
                      onChange={(e) =>
                        onUpdateDraft(draft.draftId, (prev) => ({
                          ...prev,
                          endAt: updateDatePointPrecision(
                            prev.endAt,
                            e.target.value as EventDatePrecision
                          ),
                        }))
                      }
                      className="rounded-md border border-[#2B3D57] bg-[#131F32] px-2 py-1 text-[11px] text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
                    >
                      {PRECISION_LIST.map((prec) => (
                        <option key={prec} value={prec}>
                          {DATE_PRECISION_LABELS[prec]}
                        </option>
                      ))}
                    </select>
                  </div>

                  {draft.endAt.precision === 'unknown' ? (
                    <div className="rounded-lg border border-dashed border-[#2B3D57] px-3 py-2 text-xs text-[#E4B65F]">
                      結束日期尚未公布（維持 null，不填假日期）
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="date"
                        aria-label="結束日期"
                        value={draft.endAt.date ?? ''}
                        onChange={(e) =>
                          onUpdateDraft(draft.draftId, (prev) => ({
                            ...prev,
                            endAt: {
                              ...prev.endAt,
                              date: e.target.value || null,
                            },
                          }))
                        }
                        className="w-full rounded-lg border border-[#2B3D57] bg-[#131F32] px-2.5 py-1.5 text-xs text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
                      />
                      {draft.endAt.precision === 'datetime' && (
                        <input
                          type="time"
                          aria-label="結束時分"
                          value={draft.endAt.time ?? ''}
                          onChange={(e) =>
                            onUpdateDraft(draft.draftId, (prev) => ({
                              ...prev,
                              endAt: {
                                ...prev.endAt,
                                time: e.target.value || null,
                              },
                            }))
                          }
                          className="w-full rounded-lg border border-[#2B3D57] bg-[#131F32] px-2.5 py-1.5 text-xs text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
                        />
                      )}
                    </div>
                  )}
                </div>

                {/* 備註 */}
                <div className="md:col-span-12">
                  <label
                    htmlFor={`notes-${draft.draftId}`}
                    className="mb-1 block text-xs font-medium text-[#9AABC2]"
                  >
                    活動備註（選填）
                  </label>
                  <textarea
                    id={`notes-${draft.draftId}`}
                    rows={2}
                    value={draft.notes}
                    onChange={(e) =>
                      onUpdateDraft(draft.draftId, (prev) => ({
                        ...prev,
                        notes: e.target.value,
                      }))
                    }
                    placeholder="可補充卡池重點、獎勵或注意事項..."
                    className="w-full rounded-lg border border-[#2B3D57] bg-[#0E1625] px-3 py-2 text-xs text-[#EDF3FC] placeholder:text-[#9AABC2]/50 focus:border-[#8294F5] focus:outline-none"
                  />
                </div>
              </div>

              {/* 即時驗證錯誤提示 */}
              {errors.length > 0 && (
                <div
                  className={`mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
                    isActiveWrite
                      ? 'border-[#E47B88]/50 bg-[#E47B88]/12 text-[#E47B88]'
                      : 'border-[#2B3D57] bg-[#0E1625] text-[#9AABC2]'
                  }`}
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <ul className="space-y-0.5">
                    {errors.map((err) => (
                      <li key={err}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* 展開原始公告段落 */}
              <div className="mt-3 border-t border-[#2B3D57]/60 pt-2.5">
                <button
                  type="button"
                  onClick={() => toggleRawSegment(draft.draftId)}
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#9AABC2] hover:text-[#55B9CC] transition-colors"
                >
                  <FileText className="h-3.5 w-3.5" />
                  {isRawExpanded ? '收合原始對應段落' : '檢視原始對應段落'}
                  {isRawExpanded ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
                {isRawExpanded && (
                  <pre className="mt-2 max-h-36 overflow-auto whitespace-pre-wrap rounded-lg border border-[#2B3D57] bg-[#0E1625] p-2.5 font-mono text-[11px] leading-relaxed text-[#9AABC2]">
                    {draft.rawSegment}
                  </pre>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* 底部確認匯入操作列 */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#2B3D57] bg-[#131F32] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-xs text-[#9AABC2]">
          {!targetGame ? (
            <span className="text-[#E47B88]">請先在上方選擇目標遊戲再匯入。</span>
          ) : summary.invalidActiveCount > 0 ? (
            <span className="text-[#E47B88]">
              尚有 {summary.invalidActiveCount}{' '}
              筆已勾選草稿未通過日期或欄位驗證，請修正或取消勾選。
            </span>
          ) : summary.createCount + summary.updateCount === 0 ? (
            <span>目前沒有可寫入的項目（全數略過或未勾選）。</span>
          ) : (
            <span>
              確認後將於單一資料庫交易中：
              <strong className="text-[#55BBA7]">
                {' '}
                新增 {summary.createCount} 筆
              </strong>
              、
              <strong className="text-[#8294F5]">
                更新 {summary.updateCount} 筆
              </strong>
              ，並略過 {summary.skipCount} 筆，同時寫入匯入歷史紀錄。
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => void onConfirmImport()}
          disabled={!canConfirm}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#8294F5] px-5 py-2.5 text-sm font-semibold text-[#0E1625] hover:bg-[#93A3F8] transition-colors disabled:cursor-not-allowed disabled:opacity-45"
        >
          <CheckCircle2 className="h-4 w-4" />
          {isExecuting ? '正在寫入本機資料庫...' : '確認匯入至本機資料庫'}
        </button>
      </div>
    </section>
  );
}