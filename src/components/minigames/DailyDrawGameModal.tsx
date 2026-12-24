import React, { useState, useEffect, useRef } from 'react';
import { X, Sparkles, RotateCcw } from 'lucide-react';
import { trackEvent } from '../../utils/trackEvent';

interface OracleCard {
  numeral: string;
  title: string;
  whisper: string;
  ritual: string;
}

const ORACLE_CARDS: OracleCard[] = [
  {
    numeral: 'I',
    title: '微裂之镜',
    whisper: '你越想把人前的轮廓磨得完美，越会在无人处听见渴望松动的一声轻响。',
    ritual: '今晚独处时，允许自己说一句不需要得体的话。',
  },
  {
    numeral: 'II',
    title: '暗金之钥',
    whisper: '真正的放松往往不是逃离规则，而是亲手选定把钥匙交给谁的瞬间。',
    ritual: '写下一个你平时不敢提出、却隐约期待的小请求。',
  },
  {
    numeral: 'III',
    title: '丝绒帷幕',
    whisper: '沉默不是没有态度，而是你把最炽热的那一半，留在了幕布之后。',
    ritual: '关掉不必要的通知 30 分钟，只听一首让你慢下来的歌。',
  },
  {
    numeral: 'IV',
    title: '火漆封缄',
    whisper: '那些被你反复删掉的句子，通常比最终发出的更接近真实的你。',
    ritual: '把一句藏了很久的念头写进备忘录，不必发送。',
  },
  {
    numeral: 'V',
    title: '倒置沙漏',
    whisper: '白昼里的克制像细沙堆叠，夜幕降临时，它总要找到一个出口翻转。',
    ritual: '今晚放下一次“必须立刻回应”的习惯，把节奏交还给自己。',
  },
  {
    numeral: 'VI',
    title: '余光之影',
    whisper: '你真正抗拒的有时并非目光本身，而是被误读却无法辩解的脆弱。',
    ritual: '对着镜子停留十秒，只观察表情，不做评价。',
  },
];

interface DailyDrawGameModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DailyDrawGameModal: React.FC<DailyDrawGameModalProps> = ({ isOpen, onClose }) => {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [drawnCard, setDrawnCard] = useState<OracleCard | null>(null);
  const trackedOpenRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      trackedOpenRef.current = false;
      setSelectedIndex(null);
      setDrawnCard(null);
    } else if (!trackedOpenRef.current) {
      trackedOpenRef.current = true;
      trackEvent('game_daily_draw_open');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handlePick = (slotIndex: number) => {
    if (selectedIndex !== null) return;
    setSelectedIndex(slotIndex);
    const seed = new Date().getDate() + slotIndex * 7 + Math.floor(Math.random() * ORACLE_CARDS.length);
    setDrawnCard(ORACLE_CARDS[seed % ORACLE_CARDS.length]);
    trackEvent('game_daily_draw_draw');
  };

  const handleReset = () => {
    setSelectedIndex(null);
    setDrawnCard(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="午夜暗金抽签"
      className="animate-fade-in fixed inset-0 z-[9999] flex items-center justify-center bg-[#070609]/88 p-4 backdrop-blur-xl"
    >
      <div className="glass-card glass-card-glow relative w-full max-w-[420px] overflow-hidden px-6 py-7">
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="absolute right-4 top-4 cursor-pointer rounded-full border-0 bg-transparent p-1.5 text-[var(--text-muted)] transition-colors hover:bg-white/5 hover:text-[var(--text-primary)]"
        >
          <X size={18} strokeWidth={1.6} />
        </button>

        <div className="mb-5 text-center">
          <div className="badge mb-3">
            <Sparkles size={11} className="mr-1" strokeWidth={1.7} />
            MIDNIGHT DRAW
          </div>
          <h3 className="text-gradient mb-1.5 text-[1.35rem] font-bold tracking-[0.04em]">
            午夜暗金抽签
          </h3>
          <p className="text-[0.8rem] text-[var(--text-secondary)]">
            {drawnCard ? '你已启封今日的一枚暗面印记' : '轻触一枚暗金签牌，窥见今日的潜意识低语'}
          </p>
        </div>

        {!drawnCard ? (
          <div className="grid grid-cols-3 gap-2.5 py-2">
            {[0, 1, 2].map((slot) => (
              <button
                key={slot}
                type="button"
                onClick={() => handlePick(slot)}
                className="group relative flex aspect-[2/3] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-[#dfc08a]/30 bg-gradient-to-b from-[#1e1a1f] via-[#131015] to-[#1a1518] p-2 shadow-[0_12px_28px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,244,224,0.12)] transition-all duration-300 hover:-translate-y-1.5 hover:border-[#dfc08a]/65 active:scale-95"
              >
                <div className="absolute inset-2 rounded-lg border border-[#dfc08a]/18 transition-colors group-hover:border-[#dfc08a]/40" />
                <div className="mb-2 flex size-9 items-center justify-center rounded-full border border-[#dfc08a]/35 text-[0.72rem] font-semibold tracking-[0.12em] text-[var(--accent-gold)] transition-transform duration-300 group-hover:scale-110">
                  {['I', 'II', 'III'][slot]}
                </div>
                <span className="text-[0.6rem] tracking-[0.16em] text-[var(--text-muted)] uppercase">
                  Echo
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="animate-fade-in">
            <div className="mb-5 rounded-2xl border border-[#dfc08a]/35 bg-gradient-to-b from-[#1f1a18] to-[#121014] px-5 py-6 text-center shadow-[inset_0_1px_0_rgba(255,244,224,0.16)]">
              <div className="mb-2 font-[var(--font-heading)] text-[0.75rem] tracking-[0.25em] text-[var(--accent-gold)]">
                ARCHIVE · {drawnCard.numeral}
              </div>
              <h4 className="mb-3 font-[var(--font-heading)] text-[1.28rem] font-bold tracking-[0.06em] text-[var(--text-primary)]">
                {drawnCard.title}
              </h4>
              <p className="mb-4 font-serif text-[0.88rem] leading-[1.7] text-[var(--text-primary)]/90">
                “{drawnCard.whisper}”
              </p>
              <div className="border-t border-[#e8ceac]/12 pt-3 text-[0.75rem] leading-relaxed text-[var(--text-secondary)]">
                <span className="mr-1 font-semibold text-[var(--accent-gold)]">微小仪式 ·</span>
                {drawnCard.ritual}
              </div>
            </div>

            <div className="flex gap-2.5">
              <button type="button" onClick={handleReset} className="btn-secondary flex-1 py-2.5 text-[0.82rem]">
                <RotateCcw size={13} />
                <span>重抽一签</span>
              </button>
              <button type="button" onClick={onClose} className="btn-glow flex-1 py-2.5 text-[0.82rem]">
                <span>收下印记</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
