import React, { useState, useEffect, useRef } from 'react';
import { X, Zap, RotateCcw, Sparkles, ArrowRight } from 'lucide-react';
import { trackEvent, saveGameRecord } from '../../utils/trackEvent';

interface ChoicePair {
  left: string;
  leftTag: string;
  right: string;
  rightTag: string;
  axis: string;
}

const CHOICE_PAIRS: ChoicePair[] = [
  { left: '掌控', leftTag: '主导', right: '失控', rightTag: '交付', axis: '权责本能' },
  { left: '体面', leftTag: '秩序', right: '坠落', rightTag: '越界', axis: '面具裂痕' },
  { left: '克制', leftTag: '冷静', right: '沉沦', rightTag: '感官', axis: '情绪阈值' },
  { left: '被看见', leftTag: '暴露', right: '被隐藏', rightTag: '私密', axis: '视线张力' },
  { left: '清醒', leftTag: '自持', right: '沦陷', rightTag: '放任', axis: '防备强度' },
  { left: '命令', leftTag: '规训', right: '顺从', rightTag: '臣服', axis: '关系姿态' },
  { left: '温柔', leftTag: '庇护', right: '凌厉', rightTag: '张力', axis: '互动温度' },
  { left: '保留', leftTag: '防御', right: '坦白', rightTag: '敞开', axis: '信任边界' },
];

const ROUND_MS = 3000;

interface RoundRecord {
  pair: ChoicePair;
  picked: string | null;
  side: 'left' | 'right' | 'timeout';
  elapsedMs: number;
}

interface QuickChoiceGameModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExploreBanks?: () => void;
}

export const QuickChoiceGameModal: React.FC<QuickChoiceGameModalProps> = ({
  isOpen,
  onClose,
  onExploreBanks,
}) => {
  const [phase, setPhase] = useState<'intro' | 'playing' | 'result'>('intro');
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState(1);
  const [records, setRecords] = useState<RoundRecord[]>([]);
  const roundStartRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);
  const trackedOpenRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    if (!isOpen) {
      clearTimer();
      trackedOpenRef.current = false;
      setPhase('intro');
      setIndex(0);
      setRecords([]);
      setProgress(1);
    } else if (!trackedOpenRef.current) {
      trackedOpenRef.current = true;
      trackEvent('game_quick_choice_open');
    }
    return clearTimer;
  }, [isOpen]);

  const commitChoice = (side: 'left' | 'right' | 'timeout') => {
    clearTimer();
    const pair = CHOICE_PAIRS[index];
    const elapsedMs = Math.min(ROUND_MS, Math.max(80, Math.round(performance.now() - roundStartRef.current)));
    const picked = side === 'left' ? pair.left : side === 'right' ? pair.right : null;
    const nextRecords = [...records, { pair, picked, side, elapsedMs }];
    setRecords(nextRecords);

    if (index + 1 >= CHOICE_PAIRS.length) {
      setPhase('result');
      trackEvent('game_quick_choice_complete');
      const doneAnswered = nextRecords.filter((r) => r.side !== 'timeout');
      const avgElapsedMs = doneAnswered.length > 0
        ? Math.round(doneAnswered.reduce((s, r) => s + r.elapsedMs, 0) / doneAnswered.length)
        : ROUND_MS;
      const doneRight = nextRecords.filter((r) => r.side === 'right').length;
      const doneVerdict =
        doneRight >= 5
          ? '你的直觉更偏爱失控、越界与感官的引力。'
          : doneRight <= 2
            ? '你的本能牢牢守住秩序与清醒，但越克制往往越暗藏反差。'
            : '你在秩序与越界之间保持着危险而迷人的平衡。';
      saveGameRecord({
        gameType: 'quick_choice',
        avgElapsedMs,
        rightCount: doneRight,
        verdict: doneVerdict,
        choices: nextRecords.map((r) => ({
          axis: r.pair.axis,
          left: r.pair.left,
          right: r.pair.right,
          picked: r.picked,
          side: r.side,
          elapsedMs: r.elapsedMs,
        })),
      });
      return;
    }
    setIndex((prev) => prev + 1);
  };

  useEffect(() => {
    if (!isOpen || phase !== 'playing') return;
    roundStartRef.current = performance.now();
    setProgress(1);

    timerRef.current = window.setInterval(() => {
      const elapsed = performance.now() - roundStartRef.current;
      const ratio = Math.max(0, 1 - elapsed / ROUND_MS);
      setProgress(ratio);
      if (ratio <= 0) {
        commitChoice('timeout');
      }
    }, 30);

    return clearTimer;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, phase, index]);

  if (!isOpen) return null;

  const startGame = () => {
    setRecords([]);
    setIndex(0);
    setPhase('playing');
  };

  const current = CHOICE_PAIRS[index];

  // 计算直觉结果摘要
  const answered = records.filter((r) => r.side !== 'timeout');
  const avgSec = answered.length > 0
    ? (answered.reduce((s, r) => s + r.elapsedMs, 0) / answered.length / 1000).toFixed(2)
    : '3.00';
  const fastest = answered.length > 0
    ? answered.reduce((a, b) => (a.elapsedMs <= b.elapsedMs ? a : b))
    : null;
  const slowest = records.length > 0
    ? records.reduce((a, b) => (a.elapsedMs >= b.elapsedMs ? a : b))
    : null;
  const rightCount = records.filter((r) => r.side === 'right').length;
  const verdict =
    rightCount >= 5
      ? '你的直觉更偏爱失控、越界与感官的引力。'
      : rightCount <= 2
        ? '你的本能牢牢守住秩序与清醒，但越克制往往越暗藏反差。'
        : '你在秩序与越界之间保持着危险而迷人的平衡。';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="3 秒潜意识二选一"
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

        {phase === 'intro' && (
          <div className="py-3 text-center">
            <div className="badge mb-4">
              <Zap size={12} className="mr-1" strokeWidth={1.7} />
              QUICK INTUITION · 3S
            </div>
            <h3 className="text-gradient mb-2 text-[1.45rem] font-bold tracking-[0.04em]">
              潜意识二选一
            </h3>
            <p className="mx-auto mb-7 max-w-[290px] text-[0.84rem] leading-relaxed text-[var(--text-secondary)]">
              连续 8 组反差词汇，每组仅限 3 秒。不要思考，让第一瞬间的直觉替你落子。
            </p>
            <button type="button" onClick={startGame} className="btn-glow w-full py-3 text-[0.9rem]">
              <span>开始直觉快闪</span>
              <ArrowRight size={15} />
            </button>
          </div>
        )}

        {phase === 'playing' && current && (
          <div className="pt-1">
            <div className="mb-3 flex items-center justify-between text-[0.72rem] tracking-[0.08em] text-[var(--text-muted)]">
              <span>{current.axis}</span>
              <span className="font-mono text-[var(--accent-gold)]">
                {String(index + 1).padStart(2, '0')} / {String(CHOICE_PAIRS.length).padStart(2, '0')}
              </span>
            </div>

            {/* 3 秒倒计时细线 */}
            <div className="mb-7 h-[2px] w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#d4968a] to-[#dfc08a] transition-[width] duration-75 ease-linear"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>

            <div className="mb-4 text-center text-[0.75rem] tracking-[0.12em] text-[var(--text-muted)] uppercase">
              Follow Your First Instinct
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => commitChoice('left')}
                className="group flex min-h-[152px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-[#e8ceac]/18 bg-white/[0.03] px-3 py-6 transition-all duration-200 hover:border-[#dfc08a]/55 hover:bg-[#dfc08a]/10 active:scale-95"
              >
                <span className="font-[var(--font-heading)] text-[1.4rem] font-bold text-[var(--text-primary)] transition-colors group-hover:text-[var(--accent-gold)]">
                  {current.left}
                </span>
                <span className="text-[0.68rem] tracking-[0.12em] text-[var(--text-muted)]">
                  {current.leftTag}
                </span>
              </button>

              <button
                type="button"
                onClick={() => commitChoice('right')}
                className="group flex min-h-[152px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-[#e6b8a2]/18 bg-white/[0.03] px-3 py-6 transition-all duration-200 hover:border-[#e6b8a2]/55 hover:bg-[#e6b8a2]/10 active:scale-95"
              >
                <span className="font-[var(--font-heading)] text-[1.4rem] font-bold text-[var(--text-primary)] transition-colors group-hover:text-[var(--accent-rose)]">
                  {current.right}
                </span>
                <span className="text-[0.68rem] tracking-[0.12em] text-[var(--text-muted)]">
                  {current.rightTag}
                </span>
              </button>
            </div>
          </div>
        )}

        {phase === 'result' && (
          <div className="pt-1">
            <div className="mb-3 flex justify-center">
              <span className="badge">
                <Sparkles size={11} className="mr-1" strokeWidth={1.7} />
                INTUITION SPECTRUM
              </span>
            </div>
            <h3 className="text-gradient mb-2 text-center text-[1.32rem] font-bold">
              直觉光谱已生成
            </h3>
            <p className="mb-5 text-center text-[0.82rem] leading-relaxed text-[var(--text-secondary)]">
              {verdict}
            </p>

            <div className="mb-5 grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-white/10 bg-white/[0.03] px-2 py-3 text-center">
                <div className="mb-1 text-[0.62rem] text-[var(--text-muted)]">平均反应</div>
                <div className="font-mono text-[0.95rem] font-bold text-[var(--accent-gold)]">{avgSec}s</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] px-2 py-3 text-center">
                <div className="mb-1 text-[0.62rem] text-[var(--text-muted)]">最果断</div>
                <div className="text-[0.9rem] font-bold text-[var(--text-primary)]">
                  {fastest?.picked ?? '超时'}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] px-2 py-3 text-center">
                <div className="mb-1 text-[0.62rem] text-[var(--text-muted)]">最犹豫</div>
                <div className="text-[0.9rem] font-bold text-[var(--accent-rose)]">
                  {slowest ? `${slowest.pair.left}/${slowest.pair.right}` : '-'}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              {onExploreBanks && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onExploreBanks();
                  }}
                  className="btn-glow w-full py-2.5 text-[0.86rem]"
                >
                  <span>进入正式卷宗深挖</span>
                  <ArrowRight size={14} />
                </button>
              )}
              <button type="button" onClick={startGame} className="btn-secondary w-full py-2.5 text-[0.82rem]">
                <RotateCcw size={13} />
                <span>再来一局</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
