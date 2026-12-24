import React from 'react';
import { AlertTriangle, FileText, Loader2, Lock, Send, Sparkles } from 'lucide-react';
import { detectEvasion, evasionWarning } from './interrogationPhase';

interface InterrogationFooterProps {
  locked: boolean;
  input: string;
  canSend: boolean;
  summary: string | null;
  summaryLoading: boolean;
  notice: string | null;
  sessionId?: string | null;
  turnCount?: number;
  maxTurns?: number;
  evasionCount?: number;
  onInputChange: (value: string) => void;
  onSend: () => void;
  onSummary: () => void;
}

const INPUT_PLACEHOLDER = '写下你的供词…';

export const InterrogationFooter: React.FC<InterrogationFooterProps> = ({
  locked,
  input,
  canSend,
  summary,
  summaryLoading,
  notice,
  sessionId,
  turnCount = 0,
  maxTurns = 5,
  evasionCount = 0,
  onInputChange,
  onSend,
  onSummary,
}) => {
  const draftEvasion = !locked && input.trim().length > 0 ? detectEvasion(input) : null;
  const caseCode = sessionId ? sessionId.slice(-8).toUpperCase() : 'ARCHIVE';

  return (
    <>
      {!locked ? (
        <div>
          {draftEvasion && (
            <div className="ir-evasion-hint" role="alert">
              <AlertTriangle size={12} className="text-[#e0727a] shrink-0" />
              <span>{evasionWarning(draftEvasion)}</span>
            </div>
          )}
          <div className="ir-composer">
            <textarea
              value={input}
              onChange={(event) => onInputChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  onSend();
                }
              }}
              rows={2}
              maxLength={2000}
              placeholder={INPUT_PLACEHOLDER}
              className="ir-textarea"
            />
            <button
              type="button"
              onClick={onSend}
              disabled={!canSend}
              className={canSend ? 'ir-send-btn ir-send-btn--active' : 'ir-send-btn'}
            >
              <Send size={13} />
              <span>呈交</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="ir-sealed-panel">
          <div className="inline-flex items-center gap-1.5 text-[0.78rem] font-semibold text-[#dfc0c0] mb-3 tracking-wide">
            <Lock size={13} className="text-[#c88a8c]" />
            <span>本次提审已封存</span>
          </div>

          {summary ? (
            <div className="ir-verdict-card">
              <span className="ir-verdict-stamp" aria-hidden="true">
                SEALED
              </span>
              <div className="flex items-center gap-1.5 text-[#c88a8c] font-semibold text-[0.76rem] tracking-[0.08em] mb-1.5">
                <FileText size={13} />
                <span>审讯裁定书 · 封存笔录</span>
              </div>
              <div className="ir-verdict-meta">
                <span>卷宗号 #{caseCode}</span>
                <span>提审 {turnCount}/{maxTurns} 轮</span>
                <span>状态：归档封存</span>
              </div>
              <div className="ir-verdict-body">{summary}</div>
              <div className="ir-verdict-footer">
                <span>
                  {evasionCount > 0
                    ? `记录到 ${evasionCount} 次回避或反问标记`
                    : '全程正面作答 · 无回避标记'}
                </span>
                <span>INNER ECHO</span>
              </div>
            </div>
          ) : (
            <div>
              <button
                type="button"
                onClick={onSummary}
                disabled={summaryLoading}
                className="ir-action-btn"
              >
                {summaryLoading ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                <span>{summaryLoading ? '正在加盖封存印记…' : '生成笔录总结'}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {notice && (
        <div className="ir-notice" role="status">
          <AlertTriangle size={13} className="text-[#c88a8c] shrink-0" />
          <span>{notice}</span>
        </div>
      )}
    </>
  );
};
