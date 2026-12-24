import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  X,
  Check,
  SlidersHorizontal,
  Ban,
  Feather,
  RotateCcw,
  Copy,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  ScrollText,
} from 'lucide-react';
import {
  CONTRACT_PARTNERS,
  CONTRACT_CLAUSES,
  ROUND_META,
  SAFE_WORD_PRESETS,
  applyDecisionStats,
  evaluateContract,
  type ContractPartner,
  type ContractStats,
  type ContractDecisionRecord,
  type DecisionType,
} from './contract/contractData';
import './contract/contractStyles.css';

interface MidnightContractModalProps {
  isOpen: boolean;
  onClose: () => void;
  userNickname?: string;
}

type Stage = 'select' | 'negotiate' | 'seal' | 'archive';

const STAT_META: Array<{ key: keyof ContractStats; label: string; color: string }> = [
  { key: 'submission', label: '交付', color: '#dfc08a' },
  { key: 'tension', label: '张力', color: '#d48a94' },
  { key: 'trust', label: '信任', color: '#8ab8a8' },
  { key: 'guard', label: '防备', color: '#9c92a6' },
];

const HOLD_DURATION_MS = 950;
const RING_RADIUS = 48;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export const MidnightContractModal: React.FC<MidnightContractModalProps> = ({
  isOpen,
  onClose,
  userNickname,
}) => {
  const [stage, setStage] = useState<Stage>('select');
  const [partner, setPartner] = useState<ContractPartner>(CONTRACT_PARTNERS[0]);
  const [clauseIdx, setClauseIdx] = useState(0);
  const [stats, setStats] = useState<ContractStats>(CONTRACT_PARTNERS[0].baseStats);
  const [records, setRecords] = useState<ContractDecisionRecord[]>([]);
  const [currentDecision, setCurrentDecision] = useState<DecisionType | null>(null);
  const [safeWord, setSafeWord] = useState<string>(SAFE_WORD_PRESETS[0]);
  const [customWord, setCustomWord] = useState('');
  const [holdProgress, setHoldProgress] = useState(0);
  const [isHolding, setIsHolding] = useState(false);
  const [showLedger, setShowLedger] = useState(false);
  const [copied, setCopied] = useState(false);

  const holdRafRef = useRef<number | null>(null);
  const holdStartRef = useRef<number>(0);

  const cancelHold = () => {
    if (holdRafRef.current !== null) {
      cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
    setIsHolding(false);
    setHoldProgress(0);
  };

  const resetAll = () => {
    cancelHold();
    setStage('select');
    setPartner(CONTRACT_PARTNERS[0]);
    setClauseIdx(0);
    setStats(CONTRACT_PARTNERS[0].baseStats);
    setRecords([]);
    setCurrentDecision(null);
    setSafeWord(SAFE_WORD_PRESETS[0]);
    setCustomWord('');
    setShowLedger(false);
    setCopied(false);
  };

  useEffect(() => {
    if (!isOpen) {
      resetAll();
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      cancelHold();
    };
  }, [isOpen, onClose]);

  const currentClause = CONTRACT_CLAUSES[clauseIdx];
  const currentRoundMeta = currentClause ? ROUND_META[currentClause.round] : ROUND_META[1];
  const effectiveSafeWord = (customWord.trim() || safeWord).slice(0, 8) || SAFE_WORD_PRESETS[0];

  const evaluation = useMemo(
    () => evaluateContract(partner, records, stats, effectiveSafeWord),
    [partner, records, stats, effectiveSafeWord]
  );

  if (!isOpen) return null;

  const handleStartWithPartner = (selected: ContractPartner) => {
    setPartner(selected);
    setStats(selected.baseStats);
    setClauseIdx(0);
    setRecords([]);
    setCurrentDecision(null);
    setStage('negotiate');
  };

  const handleDecision = (decision: DecisionType) => {
    if (currentDecision !== null || !currentClause) return;
    setCurrentDecision(decision);
    const outcome = currentClause.outcomes[decision];
    setStats((prev) => applyDecisionStats(prev, outcome.delta));
    setRecords((prev) => [...prev, { clauseId: currentClause.id, decision }]);
  };

  const handleNextClause = () => {
    if (clauseIdx + 1 < CONTRACT_CLAUSES.length) {
      setClauseIdx((i) => i + 1);
      setCurrentDecision(null);
    } else {
      setStage('seal');
    }
  };

  const startHold = () => {
    if (isHolding) return;
    setIsHolding(true);
    holdStartRef.current = performance.now();

    const tick = (now: number) => {
      const ratio = Math.min(1, (now - holdStartRef.current) / HOLD_DURATION_MS);
      setHoldProgress(ratio);
      if (ratio >= 1) {
        holdRafRef.current = null;
        setIsHolding(false);
        setStage('archive');
      } else {
        holdRafRef.current = requestAnimationFrame(tick);
      }
    };
    holdRafRef.current = requestAnimationFrame(tick);
  };

  const handleCopySummary = async () => {
    const lines = [
      `《今夜契约》 · ${evaluation.serialCode}`,
      `缔约人：${userNickname || '匿名访客'} × ${partner.name}`,
      `结果称号：${evaluation.archetype}`,
      `条款统计：签下 ${evaluation.acceptCount} · 修订 ${evaluation.negotiateCount} · 划掉 ${evaluation.refuseCount}`,
      `安全词：${effectiveSafeWord}`,
      `对方批注：「${evaluation.annotation}」`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const dynamicStyle = {
    '--contract-accent': partner.accentHex,
    '--contract-aura': partner.softBgHex,
  } as React.CSSProperties;

  const currentOutcome = currentDecision ? currentClause.outcomes[currentDecision] : null;
  const activeDelta = currentOutcome?.delta ?? null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="今夜契约"
      className="contract-overlay animate-fade-in"
      style={dynamicStyle}
    >
      <div className="contract-shell">
        {/* 顶部极简标题栏 */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/[0.07] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <ScrollText size={15} color={partner.accentHex} strokeWidth={1.7} />
            <span className="whitespace-nowrap text-[0.82rem] font-semibold tracking-[0.08em] text-[var(--text-primary)]">
              今夜契约
            </span>
            {stage === 'negotiate' && (
              <span
                className="whitespace-nowrap rounded-full px-2 py-0.5 text-[0.65rem] font-medium"
                style={{
                  background: partner.softBgHex,
                  color: partner.accentHex,
                  border: `1px solid ${partner.accentHex}40`,
                }}
              >
                {clauseIdx + 1} / {CONTRACT_CLAUSES.length}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-[var(--text-muted)] transition-colors hover:border-white/25 hover:text-[var(--text-primary)]"
          >
            <X size={15} />
          </button>
        </div>

        {/* 谈判进度细条 */}
        {stage === 'negotiate' && (
          <div className="h-[2px] w-full shrink-0 bg-white/[0.06]">
            <div
              className="h-full transition-all duration-300"
              style={{
                width: `${((clauseIdx + (currentDecision ? 1 : 0)) / CONTRACT_CLAUSES.length) * 100}%`,
                background: partner.accentHex,
                boxShadow: `0 0 10px ${partner.accentHex}90`,
              }}
            />
          </div>
        )}

        {/* 主内容滚动区 */}
        <div className="contract-scroll-area flex-1 px-4 py-4">
          {/* STAGE 1: 选择对象 */}
          {stage === 'select' && (
            <div className="flex flex-col gap-4">
              <div className="relative overflow-hidden rounded-2xl border border-[#dfc08a]/25 bg-[#0c0a0e] px-4 py-5 text-left">
                <img
                  src="/images/cover-contract.webp"
                  alt=""
                  aria-hidden="true"
                  loading="eager"
                  decoding="async"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right opacity-70"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(95deg, rgba(12,10,14,0.95) 0%, rgba(12,10,14,0.78) 56%, rgba(12,10,14,0.28) 100%)',
                  }}
                />
                <div className="relative z-10 max-w-[280px]">
                  <p className="text-[0.64rem] uppercase tracking-[0.2em] text-[#dfc08a]/85">
                    Midnight Negotiation
                  </p>
                  <h2 className="contract-shimmer-gold mt-1 font-serif text-[1.4rem] font-bold tracking-[0.06em]">
                    选择今夜的缔约对象
                  </h2>
                  <p className="mt-1.5 text-[0.74rem] leading-relaxed text-[var(--text-secondary)]">
                    三轮 · 十五条递进条款。你可以签下、折中改写或直接划掉——最后由火漆落印，封存一份只属于今晚的契约书。
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2.5">
                {CONTRACT_PARTNERS.map((item) => {
                  const selected = partner.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setPartner(item)}
                      className="group relative w-full cursor-pointer rounded-2xl border p-3.5 text-left transition-all"
                      style={{
                        borderColor: selected ? `${item.accentHex}85` : 'rgba(255,255,255,0.09)',
                        background: selected
                          ? `linear-gradient(135deg, ${item.softBgHex}, rgba(18,15,20,0.88))`
                          : 'rgba(255,255,255,0.025)',
                      }}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border font-serif text-[1.05rem] font-bold"
                          style={{
                            borderColor: `${item.accentHex}55`,
                            background: item.softBgHex,
                            color: item.accentHex,
                          }}
                        >
                          {item.sealMark}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <span className="text-[0.95rem] font-semibold text-[var(--text-primary)]">
                              {item.name}
                            </span>
                            <span
                              className="text-[0.68rem] tracking-[0.04em]"
                              style={{ color: item.accentHex }}
                            >
                              {item.role}
                            </span>
                          </div>
                          <p className="mt-1 text-[0.75rem] leading-relaxed text-[var(--text-secondary)]">
                            {item.tagline}
                          </p>
                        </div>
                      </div>
                      {selected && (
                        <div
                          className="mt-2.5 rounded-xl border px-3 py-2 text-[0.74rem] italic leading-relaxed"
                          style={{
                            borderColor: `${item.accentHex}28`,
                            background: 'rgba(8,6,10,0.45)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          「{item.openingLine}」
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => handleStartWithPartner(partner)}
                className="btn-glow mt-1 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl py-3 text-[0.86rem] font-semibold tracking-[0.06em]"
              >
                <Feather size={15} />
                <span>与 {partner.name} 开启谈判</span>
              </button>
            </div>
          )}

          {/* STAGE 2: 逐条谈判 */}
          {stage === 'negotiate' && currentClause && (
            <div className="flex flex-col gap-3.5">
              {/* 实时四维张力条 */}
              <div className="grid grid-cols-4 gap-2 rounded-xl border border-white/[0.07] bg-black/25 px-3 py-2.5">
                {STAT_META.map((m) => {
                  const deltaVal = activeDelta?.[m.key] ?? 0;
                  return (
                    <div key={m.key} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between text-[0.65rem]">
                        <span className="text-[var(--text-muted)]">{m.label}</span>
                        <span className="font-mono text-[var(--text-secondary)]">
                          {stats[m.key]}
                          {deltaVal !== 0 && (
                            <span
                              className="ml-0.5 font-semibold"
                              style={{ color: deltaVal > 0 ? m.color : '#a99ca8' }}
                            >
                              {deltaVal > 0 ? `+${deltaVal}` : deltaVal}
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/[0.08]">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${stats[m.key]}%`, background: m.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 轮次徽标 */}
              <div className="flex items-center justify-between px-0.5">
                <div className="flex items-center gap-2">
                  <span
                    className="whitespace-nowrap rounded-full border px-2.5 py-0.5 font-serif text-[0.68rem] tracking-[0.08em]"
                    style={{
                      borderColor: `${partner.accentHex}45`,
                      color: partner.accentHex,
                      background: partner.softBgHex,
                    }}
                  >
                    第 {currentRoundMeta.roman} 轮 · {currentRoundMeta.title}
                  </span>
                </div>
                <span className="text-[0.68rem] text-[var(--text-muted)]">
                  {partner.name} 审视中
                </span>
              </div>

              {/* 黑曜烫金条款卡 */}
              <div key={currentClause.id} className="contract-vellum-frame contract-clause-card p-5">
                <span className="contract-corner tl" />
                <span className="contract-corner tr" />
                <span className="contract-corner bl" />
                <span className="contract-corner br" />

                <div className="flex items-center justify-between">
                  <span
                    className="font-mono text-[0.68rem] tracking-[0.16em]"
                    style={{ color: partner.accentHex }}
                  >
                    {currentClause.code}
                  </span>
                  {currentDecision && (
                    <span
                      className="contract-stamp-pop whitespace-nowrap rounded border px-2 py-0.5 text-[0.64rem] font-bold tracking-[0.12em]"
                      style={{
                        borderColor:
                          currentDecision === 'accept'
                            ? '#dfc08a'
                            : currentDecision === 'negotiate'
                              ? '#e6b8a2'
                              : '#d48a94',
                        color:
                          currentDecision === 'accept'
                            ? '#dfc08a'
                            : currentDecision === 'negotiate'
                              ? '#e6b8a2'
                              : '#d48a94',
                        background: 'rgba(10,8,12,0.75)',
                      }}
                    >
                      {currentDecision === 'accept'
                        ? '已签下'
                        : currentDecision === 'negotiate'
                          ? '已修订'
                          : '已划掉'}
                    </span>
                  )}
                </div>

                <h3 className="mt-2 font-serif text-[1.15rem] font-semibold tracking-[0.04em] text-[var(--text-primary)]">
                  {currentClause.title}
                </h3>

                <p
                  className={`mt-2.5 text-[0.86rem] leading-[1.72] transition-opacity ${
                    currentDecision === 'refuse'
                      ? 'contract-strike-line text-[var(--text-muted)] opacity-65'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {currentClause.text}
                </p>

                {currentOutcome && (
                  <p
                    className="mt-3 border-t border-white/[0.08] pt-2.5 text-[0.75rem] leading-relaxed"
                    style={{
                      color:
                        currentDecision === 'accept'
                          ? '#f0d7a7'
                          : currentDecision === 'negotiate'
                            ? '#ecc9b7'
                            : '#e4aeb6',
                    }}
                  >
                    {currentOutcome.clauseNote}
                  </p>
                )}
              </div>

              {/* 决策按钮 / 对方即时回应 */}
              {!currentDecision ? (
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => handleDecision('accept')}
                    className="contract-decision-btn accept"
                  >
                    <Check size={16} strokeWidth={2} />
                    <span>签下</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDecision('negotiate')}
                    className="contract-decision-btn negotiate"
                  >
                    <SlidersHorizontal size={15} strokeWidth={1.8} />
                    <span>折中改写</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDecision('refuse')}
                    className="contract-decision-btn refuse"
                  >
                    <Ban size={15} strokeWidth={1.8} />
                    <span>划掉</span>
                  </button>
                </div>
              ) : (
                <div className="contract-reaction-in flex flex-col gap-3">
                  <div
                    className="rounded-xl border px-3.5 py-3"
                    style={{
                      borderColor: `${partner.accentHex}30`,
                      background: 'rgba(12,10,15,0.75)',
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-flex h-5 w-5 items-center justify-center rounded-full font-serif text-[0.65rem] font-bold"
                        style={{ background: partner.softBgHex, color: partner.accentHex }}
                      >
                        {partner.sealMark}
                      </span>
                      <span className="text-[0.7rem] font-medium" style={{ color: partner.accentHex }}>
                        {partner.name} 的回应
                      </span>
                    </div>
                    <p className="mt-1.5 text-[0.82rem] leading-relaxed text-[var(--text-primary)]">
                      「{currentOutcome?.reactions[partner.id]}」
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleNextClause}
                    className="btn-glow flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl py-3 text-[0.84rem] font-semibold"
                  >
                    <span>
                      {clauseIdx + 1 < CONTRACT_CLAUSES.length ? '下一条细则' : '进入安全词与落印'}
                    </span>
                    <ArrowRight size={15} />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* STAGE 3: 安全词与按住火漆落印 */}
          {stage === 'seal' && (
            <div className="flex flex-col items-center gap-4 text-center">
              <div>
                <p className="text-[0.66rem] uppercase tracking-[0.2em] text-[var(--text-muted)]">
                  Final Oath &amp; Seal
                </p>
                <h2 className="contract-shimmer-gold mt-1 font-serif text-[1.35rem] font-bold">
                  写下你的安全词并落印
                </h2>
                <p className="mt-1 text-[0.76rem] text-[var(--text-secondary)]">
                  已签下 <strong className="text-[#f0d7a7]">{evaluation.acceptCount}</strong> · 修订{' '}
                  <strong className="text-[#ecc9b7]">{evaluation.negotiateCount}</strong> · 划掉{' '}
                  <strong className="text-[#e4aeb6]">{evaluation.refuseCount}</strong>
                </p>
              </div>

              <div className="w-full rounded-2xl border border-white/[0.08] bg-black/25 p-4 text-left">
                <div className="flex items-center gap-1.5 text-[0.74rem] font-medium text-[var(--text-primary)]">
                  <ShieldCheck size={14} color="#8ab8a8" />
                  <span>唯一安全词（最高优先级，说出即停）</span>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {SAFE_WORD_PRESETS.map((word) => {
                    const active = !customWord.trim() && safeWord === word;
                    return (
                      <button
                        key={word}
                        type="button"
                        onClick={() => {
                          setSafeWord(word);
                          setCustomWord('');
                        }}
                        className="cursor-pointer rounded-full border px-3 py-1.5 text-[0.74rem] font-medium transition-all"
                        style={{
                          borderColor: active ? partner.accentHex : 'rgba(255,255,255,0.12)',
                          background: active ? partner.softBgHex : 'rgba(255,255,255,0.03)',
                          color: active ? partner.accentHex : 'var(--text-secondary)',
                        }}
                      >
                        {word}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  maxLength={8}
                  value={customWord}
                  onChange={(e) => setCustomWord(e.target.value)}
                  placeholder="或输入你的自定义安全词（最多 8 字）"
                  className="ie-input mt-3 w-full text-[0.8rem]"
                />
              </div>

              <div className="mt-1 flex flex-col items-center gap-2">
                <button
                  type="button"
                  onPointerDown={startHold}
                  onPointerUp={cancelHold}
                  onPointerLeave={cancelHold}
                  onPointerCancel={cancelHold}
                  aria-label="按住落印封存契约"
                  className="contract-hold-btn"
                >
                  <svg
                    width="112"
                    height="112"
                    viewBox="0 0 112 112"
                    className="pointer-events-none absolute inset-0 -rotate-90"
                  >
                    <circle
                      cx="56"
                      cy="56"
                      r={RING_RADIUS}
                      fill="none"
                      stroke="rgba(223,192,138,0.18)"
                      strokeWidth="3"
                    />
                    <circle
                      cx="56"
                      cy="56"
                      r={RING_RADIUS}
                      fill="none"
                      stroke={partner.accentHex}
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      strokeDasharray={RING_CIRCUMFERENCE}
                      strokeDashoffset={RING_CIRCUMFERENCE * (1 - holdProgress)}
                    />
                  </svg>
                  <span className="contract-wax-seal">{partner.sealMark}</span>
                </button>
                <p className="text-[0.75rem] text-[var(--text-secondary)]">
                  {isHolding ? '火漆凝固中…保持按住' : '长按火漆印章 1 秒，封存今晚契约'}
                </p>
                <button
                  type="button"
                  onClick={() => setStage('archive')}
                  className="cursor-pointer border-none bg-transparent text-[0.7rem] text-[var(--text-muted)] underline underline-offset-4 hover:text-[var(--text-secondary)]"
                >
                  轻点直接落印
                </button>
              </div>
            </div>
          )}

          {/* STAGE 4: 绝密黑曜烫金契约书 */}
          {stage === 'archive' && (
            <div className="flex flex-col gap-3.5">
              <div className="contract-vellum-frame contract-clause-card p-5">
                <span className="contract-corner tl" />
                <span className="contract-corner tr" />
                <span className="contract-corner bl" />
                <span className="contract-corner br" />

                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p
                      className="font-mono text-[0.65rem] tracking-[0.16em]"
                      style={{ color: partner.accentHex }}
                    >
                      {evaluation.serialCode}
                    </p>
                    <h2 className="contract-shimmer-gold mt-1 font-serif text-[1.35rem] font-bold">
                      今夜契约书
                    </h2>
                    <p className="mt-0.5 text-[0.72rem] text-[var(--text-muted)]">
                      {userNickname || '匿名访客'} × {partner.name}
                    </p>
                  </div>
                  <div className="contract-wax-seal contract-stamp-pop shrink-0" style={{ width: 54, height: 54, fontSize: '1.1rem' }}>
                    {partner.sealMark}
                  </div>
                </div>

                <div className="mt-4 border-y border-white/[0.08] py-3 text-center">
                  <p className="text-[0.66rem] uppercase tracking-[0.16em] text-[var(--text-muted)]">
                    契约判词
                  </p>
                  <p className="mt-1 font-serif text-[1.18rem] font-bold tracking-[0.04em] text-[var(--text-primary)]">
                    {evaluation.archetype}
                  </p>
                  <p className="mt-1 text-[0.73rem] text-[var(--text-secondary)]">
                    {evaluation.subtitle}
                  </p>
                </div>

                {/* 统计胶囊 */}
                <div className="mt-3 grid grid-cols-4 gap-2 text-center">
                  <div className="rounded-lg border border-[#dfc08a]/25 bg-[#dfc08a]/[0.07] py-2">
                    <div className="font-mono text-[0.95rem] font-bold text-[#f0d7a7]">
                      {evaluation.acceptCount}
                    </div>
                    <div className="text-[0.62rem] text-[var(--text-muted)]">签下</div>
                  </div>
                  <div className="rounded-lg border border-[#e6b8a2]/25 bg-[#e6b8a2]/[0.07] py-2">
                    <div className="font-mono text-[0.95rem] font-bold text-[#ecc9b7]">
                      {evaluation.negotiateCount}
                    </div>
                    <div className="text-[0.62rem] text-[var(--text-muted)]">修订</div>
                  </div>
                  <div className="rounded-lg border border-[#d48a94]/25 bg-[#d48a94]/[0.07] py-2">
                    <div className="font-mono text-[0.95rem] font-bold text-[#e4aeb6]">
                      {evaluation.refuseCount}
                    </div>
                    <div className="text-[0.62rem] text-[var(--text-muted)]">划掉</div>
                  </div>
                  <div className="rounded-lg border border-[#8ab8a8]/28 bg-[#8ab8a8]/[0.08] py-2">
                    <div className="truncate px-1 text-[0.8rem] font-bold text-[#b4d6ca]">
                      {effectiveSafeWord}
                    </div>
                    <div className="text-[0.62rem] text-[var(--text-muted)]">安全词</div>
                  </div>
                </div>

                {/* 终局四维条 */}
                <div className="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-2">
                  {STAT_META.map((m) => (
                    <div key={m.key} className="flex flex-col gap-1">
                      <div className="flex justify-between text-[0.68rem]">
                        <span className="text-[var(--text-muted)]">{m.label}</span>
                        <span className="font-mono font-semibold" style={{ color: m.color }}>
                          {stats[m.key]}
                        </span>
                      </div>
                      <div className="h-[4px] overflow-hidden rounded-full bg-white/[0.08]">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${stats[m.key]}%`, background: m.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* 对方专属批注 */}
                <div
                  className="mt-4 rounded-xl border p-3"
                  style={{
                    borderColor: `${partner.accentHex}32`,
                    background: 'rgba(9,7,11,0.58)',
                  }}
                >
                  <p
                    className="text-[0.68rem] font-semibold tracking-[0.06em]"
                    style={{ color: partner.accentHex }}
                  >
                    {partner.name} 的私密批注
                  </p>
                  <p className="mt-1.5 text-[0.78rem] leading-[1.7] text-[var(--text-primary)]">
                    「{evaluation.annotation}」
                  </p>
                </div>
              </div>

              {/* 可展开的十五条明细 */}
              <button
                type="button"
                onClick={() => setShowLedger((v) => !v)}
                className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-white/[0.09] bg-white/[0.03] px-3.5 py-2.5 text-[0.76rem] text-[var(--text-secondary)] hover:border-white/20"
              >
                <span>查看十五条缔约明细</span>
                {showLedger ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </button>

              {showLedger && (
                <div className="flex flex-col gap-1.5 rounded-xl border border-white/[0.07] bg-black/25 p-3">
                  {CONTRACT_CLAUSES.map((clause) => {
                    const rec = records.find((r) => r.clauseId === clause.id);
                    const dec = rec?.decision ?? 'refuse';
                    return (
                      <div
                        key={clause.id}
                        className="flex items-center justify-between gap-2 border-b border-white/[0.05] py-1.5 last:border-b-0"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="mr-1.5 font-mono text-[0.62rem] text-[var(--text-muted)]">
                            {clause.code}
                          </span>
                          <span className="text-[0.74rem] text-[var(--text-primary)]">
                            {clause.title}
                          </span>
                        </div>
                        <span
                          className="shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[0.62rem] font-medium"
                          style={{
                            color:
                              dec === 'accept'
                                ? '#f0d7a7'
                                : dec === 'negotiate'
                                  ? '#ecc9b7'
                                  : '#e4aeb6',
                            background: 'rgba(255,255,255,0.05)',
                          }}
                        >
                          {dec === 'accept' ? '签下' : dec === 'negotiate' ? '修订' : '划掉'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 底部操作按钮 */}
              <div className="grid grid-cols-2 gap-2.5 pb-1">
                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="btn-secondary flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2.5 text-[0.8rem] font-medium"
                >
                  <Copy size={14} />
                  <span>{copied ? '已复制摘要' : '复制契约摘要'}</span>
                </button>
                <button
                  type="button"
                  onClick={resetAll}
                  className="btn-glow flex cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2.5 text-[0.8rem] font-semibold"
                >
                  <RotateCcw size={14} />
                  <span>换对象重签</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
