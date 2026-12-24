import React from 'react';
import { ArrowLeft, Eye } from 'lucide-react';
import type { InterrogationPhase } from './interrogationPhase';

interface InterrogationHeaderProps {
  showProgress: boolean;
  currentTurns: number;
  maxTurns: number;
  phase: InterrogationPhase;
  onBack: () => void;
}

export const InterrogationHeader: React.FC<InterrogationHeaderProps> = ({
  showProgress,
  currentTurns,
  maxTurns,
  phase,
  onBack,
}) => {
  const isHotPhase = phase.key === 'fracture' || phase.key === 'final';

  return (
    <header className="ir-topbar">
      <div className="flex items-center gap-2 min-w-0">
        <button type="button" onClick={onBack} className="ir-back-btn">
          <ArrowLeft size={13} />
          <span>离开</span>
        </button>

        <span className="ir-emblem" aria-hidden="true">
          <Eye size={13} strokeWidth={1.8} />
        </span>

        <span className="ir-title">暗室审讯</span>

        <span className="ir-tag">测试</span>
      </div>

      {showProgress && (
        <div className="ir-progress-pill" title={`提审进度：${currentTurns} / ${maxTurns}`}>
          <span
            className={
              isHotPhase
                ? `ir-phase-badge ir-phase-badge--${phase.key}`
                : 'ir-phase-badge'
            }
          >
            {phase.label}
          </span>
          <span className="ir-progress-label">
            {String(currentTurns).padStart(2, '0')}/{String(maxTurns).padStart(2, '0')}
          </span>
          <div className="inline-flex items-center gap-1" aria-hidden="true">
            {Array.from({ length: maxTurns }).map((_, idx) => {
              const used = idx < currentTurns;
              const pipClass = !used
                ? 'ir-pip'
                : isHotPhase
                  ? 'ir-pip ir-pip--hot'
                  : 'ir-pip ir-pip--used';
              return <span key={idx} className={pipClass} />;
            })}
          </div>
        </div>
      )}
    </header>
  );
};
