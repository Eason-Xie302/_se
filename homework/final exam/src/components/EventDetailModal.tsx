import { useEffect, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Circle,
  Clock,
  CopyPlus,
  ExternalLink,
  Globe,
  History,
  Pencil,
  SkipForward,
  Timer,
  X,
} from 'lucide-react';
import {
  CYCLE_OFFSET_PRESETS,
  DATE_PRECISION_LABELS,
  USER_PROGRESS_LABELS,
} from '../core/constants';
import {
  formatDatePointWithLocal,
  formatElapsedDaysText,
  formatEventDateRange,
  formatIsoTimestamp,
  shiftEventDatePoint,
} from '../core/dateUtils';
import type {
  EnrichedGameEvent,
  GameEvent,
  UserEventProgress,
} from '../core/types';
import {
  CategoryGroupBadge,
  CountdownBadge,
  EventTypeBadge,
  GameBadge,
  StatusBadge,
} from './StatusBadge';

interface EventDetailModalProps {
  item: EnrichedGameEvent | null;
  onClose: () => void;
  onEdit: (event: GameEvent) => void;
  onChangeProgress?: (
    eventId: string,
    progress: UserEventProgress
  ) => Promise<void> | void;
  onDuplicateNextCycle?: (event: GameEvent, offsetDays: number) => void;
}

export function EventDetailModal({
  item,
  onClose,
  onEdit,
  onChangeProgress,
  onDuplicateNextCycle,
}: EventDetailModalProps) {
  const [showCyclePicker, setShowCyclePicker] = useState(false);
  const [selectedOffsetDays, setSelectedOffsetDays] = useState<number>(14);
  const [customDaysInput, setCustomDaysInput] = useState<string>('14');

  useEffect(() => {
    setShowCyclePicker(false);
    setSelectedOffsetDays(14);
    setCustomDaysInput('14');
  }, [item?.event.id]);

  if (!item) return null;

  const {
    event,
    game,
    version,
    categoryGroup,
    effectiveStatus,
    countdown,
    userProgress,
    isCompletedOrSkipped,
  } = item;
  const elapsedText = formatElapsedDaysText(countdown.elapsedDays);
  const startLocal = formatDatePointWithLocal(event.startAt);
  const endLocal = formatDatePointWithLocal(event.endAt);

  const previewNextStart = shiftEventDatePoint(
    event.startAt,
    selectedOffsetDays
  );
  const previewNextEnd = shiftEventDatePoint(event.endAt, selectedOffsetDays);

  const handleSelectCustomDays = (raw: string) => {
    setCustomDaysInput(raw);
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 365) {
      setSelectedOffsetDays(parsed);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0E1625]/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-detail-title"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#2B3D57] bg-[#1A2940] shadow-2xl">
        {/* 頂部色條與標題列 */}
        <div
          className="h-1.5 w-full"
          style={{
            backgroundColor: isCompletedOrSkipped
              ? '#8492A6'
              : (game?.color ?? '#8294F5'),
          }}
        />

        <div className="flex items-start justify-between gap-4 border-b border-[#2B3D57] px-6 py-4">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <GameBadge game={game} />
              <CategoryGroupBadge group={categoryGroup} />
              <EventTypeBadge type={event.type} />
              <StatusBadge
                status={effectiveStatus}
                isEndingSoon={countdown.isEndingSoon}
              />
              {isCompletedOrSkipped && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                    userProgress === 'done'
                      ? 'border-[#55BBA7]/45 bg-[#55BBA7]/15 text-[#55BBA7]'
                      : 'border-[#8492A6]/45 bg-[#8492A6]/15 text-[#9AABC2]'
                  }`}
                >
                  {USER_PROGRESS_LABELS[userProgress]}
                </span>
              )}
            </div>
            <h2
              id="event-detail-title"
              className={`text-lg font-bold break-words ${
                isCompletedOrSkipped
                  ? 'text-[#9AABC2] line-through'
                  : 'text-[#EDF3FC]'
              }`}
            >
              {event.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#9AABC2] hover:bg-[#131F32] hover:text-[#EDF3FC]"
            aria-label="關閉詳情"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {/* 一鍵切換個人處理進度（解決警報疲勞） */}
          {onChangeProgress && (
            <div className="rounded-xl border border-[#2B3D57] bg-[#131F32] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#EDF3FC]">
                  個人處理進度
                </span>
                <span className="text-[11px] text-[#9AABC2]">
                  {isCompletedOrSkipped
                    ? '已解除紅／黃緊迫倒數警示'
                    : '清完或決定跳過可一鍵靜音警示'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => void onChangeProgress(event.id, 'todo')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                    userProgress === 'todo'
                      ? 'border-[#8294F5] bg-[#8294F5]/20 text-[#EDF3FC]'
                      : 'border-[#2B3D57] bg-[#0E1625]/70 text-[#9AABC2] hover:text-[#EDF3FC]'
                  }`}
                >
                  <Circle className="h-3.5 w-3.5" />
                  未完成
                </button>
                <button
                  type="button"
                  onClick={() => void onChangeProgress(event.id, 'done')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                    userProgress === 'done'
                      ? 'border-[#55BBA7] bg-[#55BBA7]/20 text-[#55BBA7]'
                      : 'border-[#2B3D57] bg-[#0E1625]/70 text-[#9AABC2] hover:text-[#55BBA7]'
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  已清完
                </button>
                <button
                  type="button"
                  onClick={() => void onChangeProgress(event.id, 'skipped')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                    userProgress === 'skipped'
                      ? 'border-[#8492A6] bg-[#8492A6]/25 text-[#EDF3FC]'
                      : 'border-[#2B3D57] bg-[#0E1625]/70 text-[#9AABC2] hover:text-[#EDF3FC]'
                  }`}
                >
                  <SkipForward className="h-3.5 w-3.5" />
                  已跳過
                </button>
              </div>
            </div>
          )}

          {/* 精準倒數摘要卡 */}
          <div className="rounded-xl border border-[#2B3D57] bg-[#131F32] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9AABC2]">
                <Timer className="h-4 w-4 text-[#55B9CC]" />
                即時倒數與進度
              </span>
              <CountdownBadge
                text={
                  isCompletedOrSkipped
                    ? `${USER_PROGRESS_LABELS[userProgress]}（${countdown.primaryText}）`
                    : countdown.primaryText
                }
                urgency={countdown.urgency}
              />
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs">
              <div className="rounded-lg border border-[#2B3D57]/80 bg-[#0E1625]/70 px-3 py-2">
                <div className="text-[#9AABC2]/80">距離開始</div>
                <div className="mt-0.5 font-medium text-[#EDF3FC]">
                  {countdown.timeUntilStartText ??
                    (effectiveStatus === 'ongoing' ||
                    effectiveStatus === 'ended'
                      ? '已開始'
                      : '尚未公布')}
                </div>
              </div>

              <div className="rounded-lg border border-[#2B3D57]/80 bg-[#0E1625]/70 px-3 py-2">
                <div className="text-[#9AABC2]/80">距離結束</div>
                <div className="mt-0.5 font-medium text-[#EDF3FC]">
                  {countdown.timeUntilEndText ??
                    (effectiveStatus === 'ended' ? '已結束' : '尚未公布')}
                </div>
              </div>

              <div className="rounded-lg border border-[#2B3D57]/80 bg-[#0E1625]/70 px-3 py-2">
                <div className="text-[#9AABC2]/80">進行天數</div>
                <div className="mt-0.5 font-medium text-[#55BBA7]">
                  {elapsedText ?? '—'}
                </div>
              </div>
            </div>
          </div>

          {/* 精確起訖時間資訊（跨時區自動換算本地時間） */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
            <div className="rounded-xl border border-[#2B3D57] bg-[#131F32] p-3.5">
              <div className="flex items-center justify-between text-[#9AABC2]">
                <span className="inline-flex items-center gap-1">
                  <CalendarClock className="h-3.5 w-3.5 text-[#8294F5]" />
                  開始時間
                </span>
                <span className="rounded bg-[#0E1625] px-1.5 py-0.5 text-[10px]">
                  {DATE_PRECISION_LABELS[event.startAt.precision]}
                </span>
              </div>
              <div
                className={`mt-1.5 text-sm font-medium ${
                  event.startAt.precision === 'unknown'
                    ? 'text-[#E4B65F]'
                    : 'text-[#EDF3FC]'
                }`}
              >
                {startLocal.primaryText}
              </div>
              {startLocal.isConverted && startLocal.originalText && (
                <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#55B9CC]">
                  <Globe className="h-3 w-3 shrink-0" />
                  原伺服器：{startLocal.originalText}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[#2B3D57] bg-[#131F32] p-3.5">
              <div className="flex items-center justify-between text-[#9AABC2]">
                <span className="inline-flex items-center gap-1">
                  <CalendarClock className="h-3.5 w-3.5 text-[#E47B88]" />
                  結束時間
                </span>
                <span className="rounded bg-[#0E1625] px-1.5 py-0.5 text-[10px]">
                  {DATE_PRECISION_LABELS[event.endAt.precision]}
                </span>
              </div>
              <div
                className={`mt-1.5 text-sm font-medium ${
                  event.endAt.precision === 'unknown'
                    ? 'text-[#E4B65F]'
                    : 'text-[#EDF3FC]'
                }`}
              >
                {endLocal.primaryText}
              </div>
              {endLocal.isConverted && endLocal.originalText && (
                <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#55B9CC]">
                  <Globe className="h-3 w-3 shrink-0" />
                  原伺服器：{endLocal.originalText}
                </div>
              )}
            </div>
          </div>

          {/* 週期活動一鍵「複製至下期」選擇器 */}
          {onDuplicateNextCycle && showCyclePicker && (
            <div className="rounded-xl border border-[#55B9CC]/45 bg-[#55B9CC]/10 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#EDF3FC]">
                  <CopyPlus className="h-4 w-4 text-[#55B9CC]" />
                  選擇週期天數（自動平移起訖日期並重設進度）
                </span>
                <button
                  type="button"
                  onClick={() => setShowCyclePicker(false)}
                  className="text-xs text-[#9AABC2] hover:text-[#EDF3FC]"
                >
                  收合
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {CYCLE_OFFSET_PRESETS.map((preset) => (
                  <button
                    key={preset.days}
                    type="button"
                    onClick={() => {
                      setSelectedOffsetDays(preset.days);
                      setCustomDaysInput(String(preset.days));
                    }}
                    title={preset.hint}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      selectedOffsetDays === preset.days
                        ? 'border-[#55B9CC] bg-[#55B9CC] text-[#0E1625] font-semibold'
                        : 'border-[#2B3D57] bg-[#131F32] text-[#EDF3FC] hover:border-[#55B9CC]/60'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}

                <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#2B3D57] bg-[#131F32] px-2.5 py-1 text-xs">
                  <span className="text-[#9AABC2]">自訂</span>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={customDaysInput}
                    onChange={(e) => handleSelectCustomDays(e.target.value)}
                    aria-label="自訂平移天數"
                    className="w-14 bg-transparent text-center font-semibold text-[#EDF3FC] focus:outline-none"
                  />
                  <span className="text-[#9AABC2]">天</span>
                </div>
              </div>

              <div className="flex flex-col gap-2 rounded-lg border border-[#2B3D57]/80 bg-[#0E1625]/70 px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between">
                <div className="text-[#9AABC2]">
                  下期預覽：
                  <span className="ml-1 font-medium text-[#EDF3FC]">
                    {formatEventDateRange(previewNextStart, previewNextEnd)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onDuplicateNextCycle(event, selectedOffsetDays);
                  }}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#55B9CC] px-3 py-1.5 text-xs font-semibold text-[#0E1625] hover:bg-[#69C7D9] transition-colors"
                >
                  <CopyPlus className="h-3.5 w-3.5" />
                  開啟下期表單
                </button>
              </div>
            </div>
          )}

          {/* 所屬版本與公告連結 */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2B3D57] bg-[#131F32] px-4 py-3 text-xs">
            <div className="inline-flex items-center gap-2 text-[#9AABC2]">
              <History className="h-4 w-4 text-[#8294F5]" />
              <span>歸屬版本：</span>
              <strong className="text-[#EDF3FC]">
                {version ? version.name : '未歸屬特定版本'}
              </strong>
            </div>

            {event.officialUrl && (
              <a
                href={event.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-[#55B9CC]/40 bg-[#55B9CC]/10 px-2.5 py-1 text-xs font-medium text-[#55B9CC] hover:bg-[#55B9CC]/20"
              >
                開啟官方公告
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>

          {/* 備註 */}
          {event.notes && (
            <div className="rounded-xl border border-[#2B3D57] bg-[#131F32] p-4">
              <div className="text-xs font-semibold text-[#9AABC2]">備註</div>
              <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-[#EDF3FC]/90">
                {event.notes}
              </p>
            </div>
          )}

          {/* 底部更新時間與操作鈕 */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#2B3D57] pt-4">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-[#9AABC2]/80">
              <Clock className="h-3.5 w-3.5" />
              最後更新：{formatIsoTimestamp(event.updatedAt)}
            </span>

            <div className="flex flex-wrap items-center gap-2">
              {onDuplicateNextCycle && (
                <button
                  type="button"
                  onClick={() => setShowCyclePicker((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                    showCyclePicker
                      ? 'border-[#55B9CC] bg-[#55B9CC]/20 text-[#55B9CC]'
                      : 'border-[#2B3D57] bg-[#131F32] text-[#55B9CC] hover:border-[#55B9CC]/60'
                  }`}
                >
                  <CopyPlus className="h-3.5 w-3.5" />
                  複製至下期
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[#2B3D57] bg-[#131F32] px-4 py-2 text-sm font-medium text-[#EDF3FC] hover:border-[#8294F5]/60 transition-colors"
              >
                關閉
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(event);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#8294F5] px-4 py-2 text-sm font-semibold text-[#0E1625] hover:bg-[#93A3F8] transition-colors"
              >
                <Pencil className="h-4 w-4" />
                快速編輯
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}