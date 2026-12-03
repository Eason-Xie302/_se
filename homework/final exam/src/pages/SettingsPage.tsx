import { useMemo, useState } from 'react';
import {
  Database,
  HardDrive,
  Info,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  DashboardStats,
  EnrichedGameEvent,
  Game,
  ImportLog,
} from '../core/types';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface SettingsPageProps {
  games: Game[];
  enrichedEvents: EnrichedGameEvent[];
  importLogs: ImportLog[];
  stats: DashboardStats;
  onLoadSampleData: () => Promise<void>;
  onClearAllData: () => Promise<void>;
  isLoadingSample: boolean;
}

export function SettingsPage({
  games,
  enrichedEvents,
  importLogs,
  stats,
  onLoadSampleData,
  onClearAllData,
  isLoadingSample,
}: SettingsPageProps) {
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

  const importLogBreakdown = useMemo(() => {
    let textCount = 0;
    let ocrCount = 0;
    for (const log of importLogs) {
      if (log.sourceMode === 'ocr') {
        ocrCount += 1;
      } else {
        textCount += 1;
      }
    }
    return { textCount, ocrCount };
  }, [importLogs]);

  const handleConfirmClear = async () => {
    setIsClearing(true);
    try {
      await onClearAllData();
      setConfirmClearOpen(false);
    } finally {
      setIsClearing(false);
    }
  };

  const hasAnyData =
    games.length > 0 || enrichedEvents.length > 0 || importLogs.length > 0;

  return (
    <div className="space-y-6 max-w-4xl">
      {/* 標題 */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#EDF3FC]">
          設定與資料管理
        </h1>
        <p className="mt-1 text-sm text-[#9AABC2]">
          檢視本機 IndexedDB 資料統計、快速載入範例資料或重置資料庫。
        </p>
      </div>

      {/* 本機資料統計 */}
      <section className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-6">
        <div className="flex items-center gap-2.5 border-b border-[#2B3D57]/80 pb-4">
          <HardDrive className="h-5 w-5 text-[#55B9CC]" />
          <h2 className="text-base font-semibold text-[#EDF3FC]">
            目前本機資料統計
          </h2>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-xl border border-[#2B3D57] bg-[#131F32] p-4">
            <div className="text-xs text-[#9AABC2]">已建立遊戲</div>
            <div className="mt-1.5 text-2xl font-bold text-[#EDF3FC]">
              {stats.totalGames}
            </div>
            <div className="mt-1 text-[11px] text-[#9AABC2]/75">
              啟用 {stats.activeGames} / 隱藏{' '}
              {stats.totalGames - stats.activeGames}
            </div>
          </div>

          <div className="rounded-xl border border-[#2B3D57] bg-[#131F32] p-4">
            <div className="text-xs text-[#9AABC2]">活動總筆數</div>
            <div className="mt-1.5 text-2xl font-bold text-[#EDF3FC]">
              {stats.totalEvents}
            </div>
            <div className="mt-1 text-[11px] text-[#55BBA7]">
              進行中 {stats.ongoingCount} 筆
            </div>
          </div>

          <div className="rounded-xl border border-[#2B3D57] bg-[#131F32] p-4">
            <div className="text-xs text-[#9AABC2]">尚未公布日期</div>
            <div className="mt-1.5 text-2xl font-bold text-[#E4B65F]">
              {stats.unknownDateCount}
            </div>
            <div className="mt-1 text-[11px] text-[#9AABC2]/75">
              待官方公告後補齊
            </div>
          </div>

          <div className="rounded-xl border border-[#2B3D57] bg-[#131F32] p-4">
            <div className="text-xs text-[#9AABC2]">已結束活動</div>
            <div className="mt-1.5 text-2xl font-bold text-[#8492A6]">
              {stats.endedCount}
            </div>
            <div className="mt-1 text-[11px] text-[#E47B88]">
              72 小時內結束 {stats.endingSoonCount} 筆
            </div>
          </div>

          <div className="col-span-2 rounded-xl border border-[#2B3D57] bg-[#131F32] p-4 sm:col-span-1">
            <div className="text-xs text-[#9AABC2]">公告匯入紀錄</div>
            <div className="mt-1.5 text-2xl font-bold text-[#55B9CC]">
              {importLogs.length}
            </div>
            <div className="mt-1 text-[11px] text-[#9AABC2]/75">
              文字 {importLogBreakdown.textCount} / OCR{' '}
              {importLogBreakdown.ocrCount}
            </div>
          </div>
        </div>
      </section>

      {/* 資料操作（載入範例 / 清空全部） */}
      <section className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-6 space-y-4">
        <div className="flex items-center gap-2.5 border-b border-[#2B3D57]/80 pb-4">
          <Database className="h-5 w-5 text-[#8294F5]" />
          <h2 className="text-base font-semibold text-[#EDF3FC]">
            資料庫操作
          </h2>
        </div>

        {/* 載入範例資料 */}
        <div className="flex flex-col gap-3 rounded-xl border border-[#2B3D57] bg-[#131F32] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-sm font-semibold text-[#EDF3FC]">
              一鍵載入多遊戲範例資料
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#9AABC2]">
              新增 3 款遊戲與 10 筆涵蓋卡池、活動、高難挑戰三大分類、不同倒數急迫度（12 小時內紅／7 天內橘黃／超過 7 天一般色）及「日期未知」的範例資料。
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onLoadSampleData()}
            disabled={isLoadingSample}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#8294F5] px-4 py-2 text-sm font-semibold text-[#0E1625] hover:bg-[#93A3F8] transition-colors disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {isLoadingSample ? '載入中...' : '載入範例資料'}
          </button>
        </div>

        {/* 清空全部資料 */}
        <div className="flex flex-col gap-3 rounded-xl border border-[#E47B88]/35 bg-[#E47B88]/8 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-sm font-semibold text-[#E47B88]">
              清空全部本機資料
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#9AABC2]">
              永久移除本機 IndexedDB 中所有的遊戲（{games.length} 款）、活動（
              {enrichedEvents.length} 筆）與公告匯入紀錄（{importLogs.length}{' '}
              筆）。清除後無法復原。
            </p>
          </div>
          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            disabled={!hasAnyData}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-[#E47B88] bg-[#E47B88] px-4 py-2 text-sm font-semibold text-[#0E1625] hover:bg-[#EB8E9A] transition-colors disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 className="h-4 w-4" />
            清空全部資料
          </button>
        </div>
      </section>

      {/* Local-First 隱私與儲存說明 */}
      <section className="rounded-2xl border border-[#55B9CC]/30 bg-[#1A2940] p-6">
        <div className="flex items-center gap-2.5 border-b border-[#2B3D57]/80 pb-4">
          <ShieldCheck className="h-5 w-5 text-[#55B9CC]" />
          <h2 className="text-base font-semibold text-[#EDF3FC]">
            Local-First 本機隱私與儲存說明
          </h2>
        </div>

        <div className="mt-4 space-y-3 text-sm leading-relaxed text-[#EDF3FC]/90">
          <p>
            GameTime 採用 <strong>Local-First（本機優先）</strong> 架構設計，所有遊戲設定、活動與匯入紀錄皆直接儲存在你目前瀏覽器的{' '}
            <code className="rounded bg-[#131F32] px-1.5 py-0.5 text-xs text-[#55B9CC]">
              IndexedDB (GameTimeDB)
            </code>{' '}
            中。
          </p>
          <ul className="space-y-2 text-xs text-[#9AABC2]">
            <li className="flex items-start gap-2">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#55B9CC]" />
              <span>
                <strong>無需註冊登入、無後端伺服器：</strong>
                你的個人排程與截圖 OCR 皆完全在本機瀏覽器運算，不會上傳至第三方資料庫，也不呼叫付費 AI API。
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#55B9CC]" />
              <span>
                <strong>重整頁面不遺失：</strong>
                重新整理或關閉分頁後再次開啟，所有紀錄仍完整保留於本機瀏覽器。
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#55B9CC]" />
              <span>
                <strong>資料保存提醒：</strong>
                資料綁定於目前瀏覽器設定檔；若手動清除瀏覽器「網站資料 / IndexedDB」或使用無痕模式，本機紀錄將會被一併清除。未來階段將補充 JSON 匯出／匯入備份功能。
              </span>
            </li>
          </ul>
        </div>
      </section>

      {/* 清空確認視窗 */}
      <ConfirmDialog
        isOpen={confirmClearOpen}
        title="確定要清空全部本機資料嗎？"
        description={`即將永久刪除全部 ${games.length} 款遊戲、${enrichedEvents.length} 筆活動與 ${importLogs.length} 筆匯入歷史紀錄，資料庫將恢復為完全空白狀態。`}
        details="此操作無法復原。清空後你仍可隨時使用「一鍵載入範例資料」或重新手動建立資料。"
        confirmText="確認全部清空"
        cancelText="取消"
        variant="danger"
        isLoading={isClearing}
        onConfirm={() => void handleConfirmClear()}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
}