import React from 'react';
import {
  Scissors,
  Layers,
  Images,
  Globe,
  Sun,
  Moon,
  Plus,
} from 'lucide-react';
import type { NavSection } from '../types';

interface BubbleNavProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
  darkMode: boolean;
  onToggleDark: () => void;
  batchCount: number;
  historyCount: number;
  onQuickUpload: () => void;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'studio', label: 'Studio', icon: Scissors },
  { id: 'batch', label: 'Batch', icon: Layers },
  { id: 'galeri', label: 'Galeri', icon: Images },
  { id: 'deploy', label: 'Deploy', icon: Globe },
];

export const BubbleNav: React.FC<BubbleNavProps> = ({
  active,
  onSelect,
  darkMode,
  onToggleDark,
  batchCount,
  historyCount,
  onQuickUpload,
}) => {
  return (
    <header className="sticky top-0 z-40 w-full px-3 sm:px-4 pt-3 pb-2.5 pointer-events-none">
      <div className="mx-auto max-w-[1280px] flex items-center justify-center">
        <nav
          aria-label="Navigasi utama"
          className="pointer-events-auto max-w-full inline-flex items-center gap-1 sm:gap-2 rounded-full bg-white dark:bg-[#141417] border border-[#E4E4E7] dark:border-[#27272A] p-1 sm:p-1.5 shadow-[0_8px_24px_rgba(17,17,19,0.06)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
        >
          {/* Quick Upload Bubble */}
          <button
            type="button"
            onClick={onQuickUpload}
            title="Unggah foto baru"
            aria-label="Unggah foto baru"
            className="h-10 w-10 rounded-full flex items-center justify-center bg-[#111113] dark:bg-[#F4F4F5] text-white dark:text-[#111113] hover:bg-[#2563EB] dark:hover:bg-[#2563EB] dark:hover:text-white transition-transform duration-150 active:scale-95 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
          >
            <Plus className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={2.2} />
          </button>

          <span
            aria-hidden="true"
            className="w-px h-5 bg-[#E4E4E7] dark:bg-[#27272A] mx-0.5 hidden sm:block"
          />

          {/* Primary Navigation Bubbles */}
          <div className="flex items-center gap-1 sm:gap-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = active === item.id;
              const count =
                item.id === 'batch'
                  ? batchCount
                  : item.id === 'galeri'
                    ? historyCount
                    : 0;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelect(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  aria-label={item.label}
                  className={`h-10 px-2.5 sm:px-4 rounded-full inline-flex items-center justify-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] active:scale-95 ${
                    isActive
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-[#F4F4F5] dark:bg-[#1E1E22] text-[#3F3F46] dark:text-[#D4D4D8] hover:bg-[#E4E4E7] dark:hover:bg-[#27272A] hover:text-[#111113] dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className={isActive ? 'inline' : 'hidden sm:inline'}>
                    {item.label}
                  </span>
                  {count > 0 && (
                    <span
                      className={`font-mono-num text-[11px] leading-none font-semibold ${
                        isActive
                          ? 'text-white/90'
                          : 'text-[#71717A] dark:text-[#A1A1AA]'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <span
            aria-hidden="true"
            className="w-px h-5 bg-[#E4E4E7] dark:bg-[#27272A] mx-0.5 hidden sm:block"
          />

          {/* Theme Toggle Bubble */}
          <button
            type="button"
            onClick={onToggleDark}
            title={darkMode ? 'Beralih ke mode terang' : 'Beralih ke mode gelap'}
            aria-label={darkMode ? 'Beralih ke mode terang' : 'Beralih ke mode gelap'}
            className="h-10 w-10 rounded-full flex items-center justify-center bg-[#F4F4F5] dark:bg-[#1E1E22] text-[#3F3F46] dark:text-[#E4E4E7] hover:bg-[#E4E4E7] dark:hover:bg-[#27272A] transition-transform duration-150 active:scale-95 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
          >
            {darkMode ? (
              <Sun className="w-4 h-4" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
        </nav>
      </div>
    </header>
  );
};
