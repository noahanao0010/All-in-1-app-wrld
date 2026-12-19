import type { ReactNode } from 'react';
import {
  Archive,
  Bot,
  Box,
  FolderKanban,
  Globe,
  Hammer,
  HelpCircle,
  Home,
  Plus,
  Rocket,
  Search,
  Settings,
  Telescope,
} from 'lucide-react';
import type { NavSection } from '../lib/types';
import { WORLD_IMAGES, WorldImage } from './WorldAssets';

const NAV_ITEMS: {
  id: NavSection;
  label: string;
  hint: string;
  icon: typeof Home;
}[] = [
  { id: 'home', label: 'Home', hint: 'My World', icon: Home },
  { id: 'apps', label: 'My Apps', hint: 'Your Projects', icon: FolderKanban },
  { id: 'workshop', label: 'Workshop', hint: 'Create Project', icon: Hammer },
  { id: 'launch', label: 'Launch Station', hint: 'Publish', icon: Rocket },
  { id: 'domains', label: 'Domain Town', hint: 'Web Addresses', icon: Globe },
  { id: 'observatory', label: 'Observatory', hint: 'System Health', icon: Telescope },
  { id: 'archive', label: 'Archive House', hint: 'Backups & Shelf', icon: Archive },
  { id: 'helper', label: 'Helper Bot', hint: 'Get Help', icon: Bot },
  { id: 'settings', label: 'Settings', hint: 'Preferences', icon: Settings },
];

export function WorldLayout({
  activeNav,
  breadcrumb,
  displayName,
  primaryDomain,
  reducedMotion,
  onNavigate,
  onQuickAdd,
  onOpenSearch,
  onOpenHelp,
  onViewPublicWorld,
  children,
}: {
  activeNav: NavSection;
  breadcrumb: string;
  displayName: string;
  primaryDomain: string;
  reducedMotion: boolean;
  onNavigate: (section: NavSection) => void;
  onQuickAdd: () => void;
  onOpenSearch: () => void;
  onOpenHelp: () => void;
  onViewPublicWorld?: () => void;
  children: ReactNode;
}) {
  return (
    <div className={`min-h-screen bg-[#F4F1EA] text-[#1E2430] ${reducedMotion ? 'reduced-motion' : ''}`}>
      <div className="flex min-h-screen">
        {/* Desktop Sidebar */}
        <aside className="hidden w-64 shrink-0 flex-col border-r border-[#DFD8C8] bg-[#EFECE3] md:flex">
          <div className="flex h-16 items-center gap-3 border-b border-[#DFD8C8] px-5">
            <WorldImage
              src={WORLD_IMAGES.mascot}
              alt="NAO ONE mascot"
              className="h-9 w-9 shrink-0 rounded-lg border border-[#DFD8C8] bg-[#F4F1EA]"
            />
            <div className="min-w-0">
              <div className="font-pixel text-sm leading-none text-[#1E2430] truncate">
                NAO ONE
              </div>
              <div className="mt-1 text-[11px] text-[#5C6474] truncate">{primaryDomain}</div>
            </div>
          </div>

          <nav className="flex-1 space-y-0.5 overflow-y-auto p-3" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                    isActive
                      ? 'bg-[#FFFFFF] text-[#1E2430] border border-[#DFD8C8] shadow-[0_2px_0_rgba(30,36,48,0.05)]'
                      : 'text-[#5C6474] border border-transparent hover:bg-[#E6E1D5] hover:text-[#1E2430]'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-[#257A4B]' : 'text-[#5C6474]'
                    }`}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold leading-tight truncate">
                      {item.label}
                    </span>
                    <span className="block text-[11px] text-[#5C6474] truncate">
                      {item.hint}
                    </span>
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center justify-between gap-2 border-t border-[#DFD8C8] p-4">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#1E2430] truncate">{displayName}</div>
              <div className="mt-0.5 text-[11px] text-[#5C6474]">Owner workspace</div>
            </div>
            <button
              type="button"
              onClick={onOpenHelp}
              aria-label="Open quick help guide"
              className="rounded-lg p-2 text-[#5C6474] hover:bg-[#E6E1D5] hover:text-[#1E2430]"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
          </div>
        </aside>

        {/* Main Viewport */}
        <div className="flex min-w-0 flex-1 flex-col pb-20 md:pb-0">
          {/* Top Bar */}
          <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-[#DFD8C8] bg-[#F4F1EA]/95 px-4 backdrop-blur-sm md:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <span className="font-pixel text-sm text-[#1E2430] md:hidden whitespace-nowrap shrink-0">
                NAO ONE
              </span>
              <span className="text-sm font-medium text-[#5C6474] truncate">
                {breadcrumb}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onViewPublicWorld && (
                <button
                  type="button"
                  onClick={onViewPublicWorld}
                  aria-label="Open public 3D world view"
                  className="world-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0"
                >
                  <Box className="h-3.5 w-3.5 text-[#1D5BD6]" />
                  <span className="hidden lg:inline">3D World</span>
                </button>
              )}
              <button
                type="button"
                onClick={onOpenSearch}
                aria-label="Search workspace"
                className="world-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0"
              >
                <Search className="h-3.5 w-3.5 text-[#5C6474]" />
                <span className="hidden sm:inline">Search</span>
              </button>
              <button
                type="button"
                onClick={onQuickAdd}
                className="world-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 sm:text-sm"
              >
                <Plus className="h-4 w-4" />
                <span>Add Project</span>
              </button>
            </div>
          </header>

          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:px-8 md:py-8">
            {children}
          </main>
        </div>
      </div>

      {/* Mobile Bottom Navigation (compact <= 64px to stay under 15% cap) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 flex h-16 items-center justify-around border-t border-[#DFD8C8] bg-[#EFECE3]/95 px-1 backdrop-blur-sm md:hidden"
      >
        {(
          [
            { id: 'home', label: 'Home', icon: Home },
            { id: 'apps', label: 'Apps', icon: FolderKanban },
            { id: 'workshop', label: 'Build', icon: Hammer },
            { id: 'launch', label: 'Launch', icon: Rocket },
            { id: 'domains', label: 'Domains', icon: Globe },
            { id: 'observatory', label: 'Health', icon: Telescope },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const isActive = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex min-h-[44px] min-w-[48px] flex-col items-center justify-center rounded-lg px-1 text-[10px] font-semibold ${
                isActive ? 'text-[#257A4B]' : 'text-[#5C6474]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="mt-1 whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
