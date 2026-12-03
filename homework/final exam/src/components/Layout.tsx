import { useState, type ReactNode } from 'react';
import {
  Calendar,
  Download,
  Gamepad2,
  History,
  Home,
  ListTodo,
  Menu,
  Settings,
  Sparkles,
  Timer,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { NavPageId } from '../core/types';

interface NavItem {
  id: NavPageId;
  label: string;
  icon: LucideIcon;
  phaseHint?: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: '首頁總覽', icon: Home },
  { id: 'calendar', label: '活動日曆', icon: Calendar },
  { id: 'events', label: '活動列表', icon: ListTodo },
  { id: 'analytics', label: '倒數與肝度分析', icon: Timer },
  { id: 'import', label: '公告匯入中心', icon: Download },
  { id: 'games', label: '遊戲管理', icon: Gamepad2 },
  { id: 'versions', label: '版本歷史', icon: History },
  { id: 'settings', label: '設定與資料管理', icon: Settings },
];

interface LayoutProps {
  activePage: NavPageId;
  onNavigate: (page: NavPageId) => void;
  ongoingCount: number;
  endingSoonCount: number;
  children: ReactNode;
}

export function Layout({
  activePage,
  onNavigate,
  ongoingCount,
  endingSoonCount,
  children,
}: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activeNav = NAV_ITEMS.find((item) => item.id === activePage);

  const handleSelectPage = (page: NavPageId) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#131F32] border-r border-[#2B3D57]">
      {/* 品牌抬頭 */}
      <div className="flex items-center justify-between px-5 py-5 border-b border-[#2B3D57]/80">
        <button
          type="button"
          onClick={() => handleSelectPage('home')}
          className="flex items-center gap-3 text-left group"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#8294F5] to-[#55B9CC] text-[#0E1625] shadow-md shadow-[#8294F5]/20">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="text-base font-bold tracking-tight text-[#EDF3FC] group-hover:text-[#55B9CC] transition-colors">
              GameTime
            </div>
            <div className="text-[11px] text-[#9AABC2]">
              多遊戲活動期限管理
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="rounded-lg p-1.5 text-[#9AABC2] hover:bg-[#1A2940] hover:text-[#EDF3FC] lg:hidden"
          aria-label="關閉選單"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* 導覽選單（8 項精簡統一命名） */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = item.id === activePage;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectPage(item.id)}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                isActive
                  ? 'bg-[#8294F5]/18 text-[#EDF3FC] border border-[#8294F5]/45 shadow-sm'
                  : 'text-[#9AABC2] border border-transparent hover:bg-[#1A2940] hover:text-[#EDF3FC]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-[#55B9CC]' : 'text-[#9AABC2]/75'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>

              {item.phaseHint && (
                <span className="ml-2 shrink-0 rounded-md border border-[#2B3D57] bg-[#0E1625]/70 px-1.5 py-0.5 text-[10px] font-medium text-[#9AABC2]">
                  {item.phaseHint}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* 底部本機狀態摘要 */}
      <div className="border-t border-[#2B3D57]/80 p-4">
        <div className="rounded-xl border border-[#2B3D57] bg-[#0E1625]/80 p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#9AABC2]">進行中（未清完）</span>
            <span className="font-semibold text-[#55BBA7]">{ongoingCount}</span>
          </div>
          <div className="mt-1.5 flex items-center justify-between text-xs">
            <span className="text-[#9AABC2]">72 小時內待清</span>
            <span
              className={`font-semibold ${
                endingSoonCount > 0 ? 'text-[#E47B88]' : 'text-[#9AABC2]'
              }`}
            >
              {endingSoonCount}
            </span>
          </div>
          <div className="mt-2.5 border-t border-[#2B3D57]/70 pt-2 text-[11px] text-[#9AABC2]/75">
            Local-First 本機 IndexedDB 儲存
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0E1625] text-[#EDF3FC] flex">
      {/* 桌面版固定側邊欄 */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {sidebarContent}
      </aside>

      {/* 手機版抽屜遮罩 */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/65 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* 手機版側邊欄 */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 transform transition-transform duration-200 ease-out lg:hidden ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* 主內容區 */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        {/* 手機版頂部列 */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[#2B3D57] bg-[#131F32]/95 px-4 py-3 backdrop-blur-md lg:hidden">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="rounded-lg border border-[#2B3D57] bg-[#1A2940] p-2 text-[#EDF3FC] hover:bg-[#22334D]"
            aria-label="開啟導覽選單"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="text-sm font-semibold text-[#EDF3FC]">
            {activeNav?.label ?? 'GameTime'}
          </div>
          <div className="w-9" />
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto max-w-[1440px]">{children}</div>
        </main>
      </div>
    </div>
  );
}