import { useEffect, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Download,
  Flame,
  Sparkles,
  X,
} from 'lucide-react';

interface WelcomeModalProps {
  isOpen: boolean;
  onClose: (dontShowAgain: boolean) => void;
}

const FEATURES = [
  {
    icon: CalendarDays,
    color: 'text-[#8294F5]',
    bg: 'bg-[#8294F5]/15 border-[#8294F5]/30',
    title: '雙週時間軸與全寬月曆',
    desc: '一站統整多款遊戲的卡池、限時活動與高難檔期，跨時區自動換算本地時間。',
  },
  {
    icon: CheckCircle2,
    color: 'text-[#55BBA7]',
    bg: 'bg-[#55BBA7]/15 border-[#55BBA7]/30',
    title: '個人進度打勾（消除警告疲勞）',
    desc: '一鍵標記「已清完」或「已跳過」，立即解除紅黃倒數警示。',
  },
  {
    icon: Flame,
    color: 'text-[#E47B88]',
    bg: 'bg-[#E47B88]/15 border-[#E47B88]/30',
    title: '未來 30 天真實肝度分析',
    desc: '自動排除卡池與已完成項目，標出最忙高峰日與同日多筆截止撞期。',
  },
  {
    icon: Download,
    color: 'text-[#55B9CC]',
    bg: 'bg-[#55B9CC]/15 border-[#55B9CC]/30',
    title: '純本機儲存與公告快速匯入',
    desc: '免登入、資料全存本機瀏覽器，支援貼上官方公告文字或截圖本機 OCR 入庫。',
  },
] as const;

export function WelcomeModal({ isOpen, onClose }: WelcomeModalProps) {
  const [dontShowAgain, setDontShowAgain] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose(dontShowAgain);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, dontShowAgain, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0E1625]/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-modal-title"
      onClick={() => onClose(dontShowAgain)}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#2B3D57] bg-[#1A2940] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 頂部色條 */}
        <div className="h-1.5 w-full bg-gradient-to-r from-[#8294F5] to-[#55B9CC]" />

        {/* 標題區 */}
        <div className="flex items-start justify-between gap-4 border-b border-[#2B3D57]/80 px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#8294F5] to-[#55B9CC] text-[#0E1625] shadow-md shadow-[#8294F5]/20">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="welcome-modal-title"
                className="text-lg font-bold tracking-tight text-[#EDF3FC]"
              >
                歡迎使用 GameTime
              </h2>
              <p className="mt-0.5 text-xs text-[#9AABC2]">
                多遊戲活動與期限管理工具（Local-First 本機優先）
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onClose(dontShowAgain)}
            className="rounded-lg p-1.5 text-[#9AABC2] hover:bg-[#131F32] hover:text-[#EDF3FC] transition-colors"
            aria-label="關閉歡迎視窗"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 核心功能精簡清單 */}
        <div className="space-y-3 p-6">
          {FEATURES.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="flex items-start gap-3 rounded-xl border border-[#2B3D57]/80 bg-[#131F32] p-3.5"
              >
                <span
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${item.bg} ${item.color}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#EDF3FC]">
                    {item.title}
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#9AABC2]">
                    {item.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* 底部操作列 */}
        <div className="flex flex-col gap-3 border-t border-[#2B3D57]/80 bg-[#131F32]/70 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#9AABC2] hover:text-[#EDF3FC]">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-[#2B3D57] bg-[#0E1625] accent-[#8294F5]"
            />
            下次開啟不再自動顯示
          </label>

          <button
            type="button"
            onClick={() => onClose(dontShowAgain)}
            className="rounded-xl bg-[#8294F5] px-5 py-2 text-sm font-semibold text-[#0E1625] shadow-md shadow-[#8294F5]/20 hover:bg-[#93A3F8] transition-colors"
          >
            開始使用
          </button>
        </div>
      </div>
    </div>
  );
}
