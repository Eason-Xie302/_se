import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  History,
  Image as ImageIcon,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { Game, GameEvent, GameVersion, ImportLog } from '../core/types';

interface ImportHistoryTabProps {
  importLogs: ImportLog[];
  games: Game[];
  versions: GameVersion[];
  events: GameEvent[];
  onDeleteLog: (logId: string, rollbackCreatedEvents: boolean) => Promise<void>;
}

interface RollbackStats {
  totalCreatedIds: number;
  existingCreatedCount: number;
  rollbackableCount: number;
  protectedManualCount: number;
}

function formatDateTimeLabel(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function ImportHistoryTab({
  importLogs,
  games,
  versions,
  events,
  onDeleteLog,
}: ImportHistoryTabProps) {
  const [expandedLogIds, setExpandedLogIds] = useState<Record<string, boolean>>(
    {}
  );
  const [deletingLog, setDeletingLog] = useState<ImportLog | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const gameMap = useMemo(
    () => new Map(games.map((g) => [g.id, g])),
    [games]
  );

  const versionMap = useMemo(
    () => new Map(versions.map((v) => [v.id, v])),
    [versions]
  );

  const eventMap = useMemo(
    () => new Map(events.map((ev) => [ev.id, ev])),
    [events]
  );

  const sortedLogs = useMemo(
    () =>
      [...importLogs].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [importLogs]
  );

  const computeRollbackStats = (log: ImportLog): RollbackStats => {
    let existingCreatedCount = 0;
    let rollbackableCount = 0;
    let protectedManualCount = 0;

    for (const eventId of log.createdEventIds) {
      const ev = eventMap.get(eventId);
      if (!ev) continue;
      existingCreatedCount += 1;
      if (ev.isManuallyEdited) {
        protectedManualCount += 1;
      } else {
        rollbackableCount += 1;
      }
    }

    return {
      totalCreatedIds: log.createdEventIds.length,
      existingCreatedCount,
      rollbackableCount,
      protectedManualCount,
    };
  };

  const toggleExpand = (logId: string) => {
    setExpandedLogIds((prev) => ({
      ...prev,
      [logId]: !prev[logId],
    }));
  };

  const handleExecuteDelete = async (rollbackCreatedEvents: boolean) => {
    if (!deletingLog) return;
    setIsDeleting(true);
    try {
      await onDeleteLog(deletingLog.id, rollbackCreatedEvents);
      setDeletingLog(null);
    } finally {
      setIsDeleting(false);
    }
  };

  if (sortedLogs.length === 0) {
    return (
      <div className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-10 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#2B3D57] bg-[#131F32] text-[#9AABC2]">
          <History className="h-6 w-6" />
        </div>
        <h3 className="mt-4 text-base font-semibold text-[#EDF3FC]">
          尚無公告匯入紀錄
        </h3>
        <p className="mt-1.5 text-xs text-[#9AABC2]">
          當你透過「純文字貼上」或「截圖本機 OCR」完成一次活動匯入後，系統會自動在此留存摘要與原文紀錄，並支援安全回滾新建活動。
        </p>
      </div>
    );
  }

  const deletingStats = deletingLog ? computeRollbackStats(deletingLog) : null;

  return (
    <div className="space-y-4">
      {sortedLogs.map((log) => {
        const game = gameMap.get(log.gameId);
        const version = log.versionId ? versionMap.get(log.versionId) : undefined;
        const stats = computeRollbackStats(log);
        const isExpanded = Boolean(expandedLogIds[log.id]);

        return (
          <article
            key={log.id}
            className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-5"
          >
            {/* 頂部資訊列 */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  {/* 來源模式徽章 */}
                  {log.sourceMode === 'ocr' ? (
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#55B9CC]/40 bg-[#55B9CC]/15 px-2 py-0.5 text-[11px] font-medium text-[#55B9CC]">
                      <ImageIcon className="h-3 w-3" />
                      截圖 OCR 匯入
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#8294F5]/40 bg-[#8294F5]/15 px-2 py-0.5 text-[11px] font-medium text-[#8294F5]">
                      <FileText className="h-3 w-3" />
                      純文字解析匯入
                    </span>
                  )}

                  {/* 目標遊戲 */}
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-[#2B3D57] bg-[#131F32] px-2.5 py-0.5 text-xs font-medium text-[#EDF3FC]">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: game?.color ?? '#8492A6' }}
                    />
                    {game?.name ?? '已移除的遊戲'}
                  </span>

                  {/* 歸屬版本 */}
                  {version && (
                    <span className="rounded-md border border-[#2B3D57] bg-[#0E1625] px-2 py-0.5 text-[11px] text-[#9AABC2]">
                      版本：{version.name}
                    </span>
                  )}

                  {/* 匯入時間 */}
                  <span className="inline-flex items-center gap-1 text-xs text-[#9AABC2]">
                    <Clock className="h-3.5 w-3.5" />
                    {formatDateTimeLabel(log.createdAt)}
                  </span>
                </div>

                {/* 匯入數量統計 */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-lg border border-[#55BBA7]/35 bg-[#55BBA7]/12 px-2.5 py-1 font-medium text-[#55BBA7]">
                    新增 {log.createdCount} 筆
                  </span>
                  <span className="rounded-lg border border-[#8294F5]/35 bg-[#8294F5]/12 px-2.5 py-1 font-medium text-[#8294F5]">
                    更新 {log.updatedCount} 筆
                  </span>
                  <span className="rounded-lg border border-[#2B3D57] bg-[#131F32] px-2.5 py-1 text-[#9AABC2]">
                    略過 {log.skippedCount} 筆
                  </span>
                  <span className="text-[11px] text-[#9AABC2]">
                    （目前仍存留新建活動 {stats.existingCreatedCount} 筆
                    {stats.protectedManualCount > 0
                      ? `，其中 ${stats.protectedManualCount} 筆已手動修改受保護`
                      : ''}
                    ）
                  </span>
                </div>
              </div>

              {/* 操作按鈕 */}
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleExpand(log.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B3D57] bg-[#131F32] px-3 py-1.5 text-xs font-medium text-[#EDF3FC] hover:border-[#55B9CC]/60 transition-colors"
                >
                  {isExpanded ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" />
                      收合原文
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" />
                      展開原文
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setDeletingLog(log)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E47B88]/40 bg-[#E47B88]/10 px-3 py-1.5 text-xs font-medium text-[#E47B88] hover:bg-[#E47B88]/20 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  刪除／回滾
                </button>
              </div>
            </div>

            {/* 展開的原始公告文字 */}
            {isExpanded && (
              <div className="mt-4 border-t border-[#2B3D57]/70 pt-3">
                <div className="mb-1.5 text-xs font-medium text-[#9AABC2]">
                  原始匯入文字內容：
                </div>
                <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-xl border border-[#2B3D57] bg-[#0E1625] p-3 font-mono text-xs leading-relaxed text-[#EDF3FC]/90">
                  {log.rawText || '（無文字內容）'}
                </pre>
              </div>
            )}
          </article>
        );
      })}

      {/* 刪除／安全回滾確認彈窗 */}
      {deletingLog && deletingStats && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-import-log-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#2B3D57]/80 pb-4">
              <div>
                <h3
                  id="delete-import-log-title"
                  className="text-base font-bold text-[#EDF3FC]"
                >
                  刪除匯入紀錄與回滾選項
                </h3>
                <p className="mt-1 text-xs text-[#9AABC2]">
                  匯入時間：{formatDateTimeLabel(deletingLog.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeletingLog(null)}
                disabled={isDeleting}
                className="rounded-lg p-1 text-[#9AABC2] hover:bg-[#131F32] hover:text-[#EDF3FC]"
                aria-label="關閉視窗"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs leading-relaxed text-[#EDF3FC]/90">
              <div className="rounded-xl border border-[#2B3D57] bg-[#131F32] p-3.5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[#9AABC2]">該次新建且可安全回滾活動</span>
                  <span className="font-semibold text-[#E47B88]">
                    {deletingStats.rollbackableCount} 筆
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#9AABC2]">
                    該次新建但已手動修改（受保護不刪）
                  </span>
                  <span className="font-semibold text-[#E4B65F]">
                    {deletingStats.protectedManualCount} 筆
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#9AABC2]">
                    該次更新之原有舊活動（絕對保留）
                  </span>
                  <span className="font-semibold text-[#55BBA7]">
                    {deletingLog.updatedCount} 筆
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-xl border border-[#55B9CC]/30 bg-[#55B9CC]/10 p-3 text-[#9AABC2]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#55B9CC]" />
                <span>
                  安全保護機制：即使選擇回滾，系統也只會刪除「本次新建且未曾手動編輯」的活動，絕不會誤刪原有舊活動或你事後手動微調過的排程。
                </span>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setDeletingLog(null)}
                disabled={isDeleting}
                className="rounded-xl border border-[#2B3D57] bg-[#131F32] px-4 py-2 text-xs font-medium text-[#EDF3FC] hover:bg-[#1E2F49] transition-colors disabled:opacity-50"
              >
                取消
              </button>

              <button
                type="button"
                onClick={() => void handleExecuteDelete(false)}
                disabled={isDeleting}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#8294F5]/50 bg-[#8294F5]/15 px-4 py-2 text-xs font-semibold text-[#8294F5] hover:bg-[#8294F5]/25 transition-colors disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                僅刪除紀錄（保留活動）
              </button>

              <button
                type="button"
                onClick={() => void handleExecuteDelete(true)}
                disabled={isDeleting || deletingStats.rollbackableCount === 0}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#E47B88] px-4 py-2 text-xs font-semibold text-[#0E1625] hover:bg-[#EB8E9A] transition-colors disabled:cursor-not-allowed disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {isDeleting
                  ? '處理中...'
                  : `刪除紀錄並回滾 ${deletingStats.rollbackableCount} 筆新建活動`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}