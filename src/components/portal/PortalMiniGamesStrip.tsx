import React from 'react';
import { Sparkles, Zap, ScrollText, ChevronRight } from 'lucide-react';

interface PortalMiniGamesStripProps {
  onOpenContract: () => void;
  onOpenQuickChoice: () => void;
  onOpenDailyDraw: () => void;
}

/**
 * 首页紧凑横滑小游戏入口条（高度 ~44px，不挤占首屏主路径）。
 */
export const PortalMiniGamesStrip: React.FC<PortalMiniGamesStripProps> = ({
  onOpenContract,
  onOpenQuickChoice,
  onOpenDailyDraw,
}) => {
  return (
    <div
      aria-label="潜意识小游戏入口"
      className="ie-tab-bar my-2.5 justify-start gap-2 pb-1"
    >
      <button
        type="button"
        onClick={onOpenContract}
        className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[#dfc08a]/50 bg-gradient-to-r from-[#282018]/95 to-[#1b151e]/90 px-3.5 py-2 text-[0.73rem] font-semibold text-[#f3dfb8] shadow-[0_0_16px_rgba(223,192,138,0.16)] backdrop-blur-md transition-all hover:border-[#dfc08a]/85 hover:shadow-[0_0_20px_rgba(223,192,138,0.28)] active:scale-95"
      >
        <ScrollText size={13} color="#dfc08a" strokeWidth={1.8} />
        <span>今夜契约</span>
        <span className="rounded bg-[#dfc08a]/18 px-1 py-[1px] text-[0.58rem] font-bold tracking-[0.06em] text-[#dfc08a]">
          NEW
        </span>
        <ChevronRight size={12} className="text-[#dfc08a]/75" />
      </button>

      <button
        type="button"
        onClick={onOpenQuickChoice}
        className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[#e6b8a2]/28 bg-[#161318]/80 px-3.5 py-2 text-[0.73rem] font-semibold text-[var(--text-primary)] backdrop-blur-md transition-all hover:border-[#e6b8a2]/60 hover:bg-[#e6b8a2]/10 active:scale-95"
      >
        <Zap size={13} color="var(--accent-rose)" strokeWidth={1.7} />
        <span>3 秒二选一</span>
        <ChevronRight size={12} className="text-[var(--text-muted)]" />
      </button>

      <button
        type="button"
        onClick={onOpenDailyDraw}
        className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[#dfc08a]/28 bg-[#161318]/80 px-3.5 py-2 text-[0.73rem] font-semibold text-[var(--text-primary)] backdrop-blur-md transition-all hover:border-[#dfc08a]/60 hover:bg-[#dfc08a]/10 active:scale-95"
      >
        <Sparkles size={13} color="var(--accent-gold)" strokeWidth={1.7} />
        <span>午夜暗金抽签</span>
        <ChevronRight size={12} className="text-[var(--text-muted)]" />
      </button>
    </div>
  );
};
