import React from 'react';
import { createPortal } from 'react-dom';
import { EyeOff, X } from 'lucide-react';
import { Z_LAYER } from '../utils/zLayers';

interface InterrogationClosedModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * 暗室审讯室暂时关闭时的提示弹窗（黑曜 · 绯红天鹅绒风格）。
 */
export const InterrogationClosedModal: React.FC<InterrogationClosedModalProps> = ({
  isOpen,
  onClose,
}) => {
  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 flex items-center justify-center p-5 box-border bg-[#0b0a0d]/86 backdrop-blur-md animate-fade-in"
      style={{ zIndex: Z_LAYER.userModal }}
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="暂未开启"
        className="relative w-full max-w-[300px] rounded-[20px] border border-[#c88a8c]/30 bg-gradient-to-br from-[#171317]/97 to-[#0b0a0d]/99 px-5 pt-7 pb-5 text-center shadow-[0_24px_56px_rgba(0,0,0,0.9),0_0_28px_rgba(158,58,68,0.16)] box-border animate-scale-up"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="absolute top-3 right-3 flex size-[26px] items-center justify-center rounded-full border-0 bg-white/8 text-white/60 cursor-pointer transition-colors hover:bg-white/14 hover:text-white"
        >
          <X size={13} />
        </button>

        <div className="mx-auto flex size-12 items-center justify-center rounded-full border border-[#c88a8c]/38 bg-gradient-to-br from-[#9e3a44]/28 to-[#120e12]/95 text-[#dfc0c0]">
          <EyeOff size={20} strokeWidth={1.7} />
        </div>

        <div className="mt-3.5 text-[1rem] font-bold tracking-[0.06em] text-[#f3ecea]">
          暂未开启
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-xl border border-[#c88a8c]/40 bg-gradient-to-r from-[#8f313b] to-[#5e1f28] px-4 py-2.5 text-[0.83rem] font-semibold tracking-[0.06em] text-[#f7efef] cursor-pointer shadow-[0_6px_18px_rgba(94,31,40,0.4)] transition-all hover:from-[#a63d48] hover:to-[#6e2530]"
        >
          知道了
        </button>
      </div>
    </div>,
    document.body
  );
};
