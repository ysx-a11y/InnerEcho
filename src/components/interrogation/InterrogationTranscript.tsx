import React from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import type { InterrogationMessageContract } from '../../../shared/apiContracts';
import {
  detectEvasion,
  evasionLabel,
  resolveInterrogationPhase,
  type InterrogationPhase,
} from './interrogationPhase';

interface InterrogationTranscriptProps {
  messages: InterrogationMessageContract[];
  maxTurns: number;
  phase: InterrogationPhase;
  statusLine: string;
  sending: boolean;
  bottomRef: React.RefObject<HTMLDivElement | null>;
}

export const InterrogationTranscript: React.FC<InterrogationTranscriptProps> = ({
  messages,
  maxTurns,
  phase,
  statusLine,
  sending,
  bottomRef,
}) => {
  let interrogatorIndex = 0;
  let suspectIndex = 0;

  return (
    <>
      <div className="ir-status-strip">
        <span className="ir-status-chip">
          <span className="ir-pulse-dot" aria-hidden="true" />
          <span>{phase.statusHint}</span>
        </span>

        {statusLine && (
          <span className="ir-status-chip">
            {`阶段 ${phase.roman} · ${statusLine}`}
          </span>
        )}
      </div>

      <div className="ir-transcript">
        <div
          style={{ flex: 1, minHeight: messages.length === 0 ? '24vh' : '4vh' }}
          aria-hidden="true"
        />

        <article className="ir-entry ir-entry--examiner">
          <div className="ir-entry-meta">
            <span>Q.00</span>
            <span>·</span>
            <span>主审 · 初讯</span>
          </div>
          <p className="ir-entry-lead">
            铁门在身后落锁，顶灯压低成一道冷光。单向玻璃后的人没有自我介绍，直接摊开你的底牌，只抛出第一项质询：
          </p>
          <blockquote className="ir-entry-quote m-0">
            「你最近一次对别人说真话，是什么时候？别拿体面话糊弄我。」
          </blockquote>
        </article>

        {messages.map((message) => {
          const isUser = message.role === 'user';
          if (isUser) {
            suspectIndex += 1;
          } else {
            interrogatorIndex += 1;
          }
          const turnNo = String(isUser ? suspectIndex : interrogatorIndex).padStart(2, '0');
          const turnPhase = !isUser
            ? resolveInterrogationPhase(interrogatorIndex, maxTurns, false)
            : null;
          const evasion = isUser ? detectEvasion(message.content) : null;

          return (
            <article
              key={message.id}
              className={isUser ? 'ir-entry ir-entry--suspect' : 'ir-entry ir-entry--examiner'}
            >
              <div className="ir-entry-meta">
                <span>{isUser ? `A.${turnNo}` : `Q.${turnNo}`}</span>
                <span>·</span>
                <span>{isUser ? '供词' : (turnPhase?.examinerTag ?? '主审 · 追问')}</span>
              </div>
              <div className="ir-entry-body">{message.content}</div>
              {evasion && (
                <div className="ir-evasion-flag">
                  <AlertTriangle size={10} />
                  <span>{evasionLabel(evasion)}</span>
                </div>
              )}
            </article>
          );
        })}

        {sending && (
          <div className="ir-pending">
            <Loader2 size={13} className="animate-spin" />
            <span>主审官正在比对你的档案与刚才那句话…</span>
          </div>
        )}

        <div ref={bottomRef} />
      </div>
    </>
  );
};
