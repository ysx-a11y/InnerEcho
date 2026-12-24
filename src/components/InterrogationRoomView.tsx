import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DoorOpen, Loader2 } from 'lucide-react';
import type {
  InterrogationMessageContract,
  InterrogationSessionContract,
  InterrogationStateResponse,
  InterrogationSummaryResponse,
  InterrogationTurnResponse,
  SessionUser,
} from '../../shared/apiContracts';
import interrogationChamberBg from '../assets/interrogation-chamber-bg.webp';
import { ApiError, apiGet, apiPost } from '../utils/api';
import { InterrogationFooter } from './interrogation/InterrogationFooter';
import { InterrogationHeader } from './interrogation/InterrogationHeader';
import { InterrogationTranscript } from './interrogation/InterrogationTranscript';
import { detectEvasion, resolveInterrogationPhase } from './interrogation/interrogationPhase';
import './interrogation/interrogation.css';

interface InterrogationRoomViewProps {
  user: SessionUser | null;
  onBack: () => void;
  onGoBanks: () => void;
  onSessionExpired?: () => void;
}

function statusText(
  session: InterrogationSessionContract | null,
  remaining: number,
  maxTurns: number
): string {
  if (!session || session.turnCount === 0 || session.summary || remaining <= 0) return '';
  return `第 ${session.turnCount}/${maxTurns} 轮 · 余 ${remaining}`;
}

/**
 * 暗室审讯室（黑曜 · 绯红天鹅绒）。
 *
 * 采用低饱和暗酒红与黑曜石逐字笔录排版，取代早期高饱和警报红对话气泡。
 */
export const InterrogationRoomView: React.FC<InterrogationRoomViewProps> = ({
  user,
  onBack,
  onGoBanks,
  onSessionExpired,
}) => {
  const isLocalPreview = import.meta.env.DEV && !user;
  const [state, setState] = useState<InterrogationStateResponse | null>(null);
  const [messages, setMessages] = useState<InterrogationMessageContract[]>([]);
  const [session, setSession] = useState<InterrogationSessionContract | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const handleUnauthorized = useCallback(() => {
    onSessionExpired?.();
  }, [onSessionExpired]);

  const loadState = useCallback(async () => {
    setLoading(true);
    setError(null);
    if (isLocalPreview) {
      const now = new Date().toISOString();
      const mockSession: InterrogationSessionContract = {
        id: 'dev_preview_session',
        status: 'active',
        turnCount: 1,
        summary: null,
        summaryGeneratedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      setState({
        success: true,
        hasDossier: true,
        config: { maxTurns: 5, maxInputTokens: 2000, maxOutputTokens: 1000 },
        session: mockSession,
        messages: [],
        remainingTurns: 4,
      });
      setMessages([
        {
          id: 'dev_msg_u1',
          role: 'user',
          content: '昨天朋友问我过得好不好，我笑着说挺好的，其实我一整晚都没睡着。',
          createdAt: now,
        },
        {
          id: 'dev_msg_a1',
          role: 'assistant',
          content:
            '你张口就是「挺好的」，连装都懒得换个词。白昼里把所有人都伺候舒服了，关上门连自己的失眠都要藏起来。\n\n别绕弯子——如果现在把你那层体面壳剥掉，不准解释、不准讲道理，你最想对谁彻底服软？',
          createdAt: now,
        },
      ]);
      setSession(mockSession);
      setRemaining(4);
      setSummary(null);
      setLoading(false);
      return;
    }
    try {
      const { data } = await apiGet<InterrogationStateResponse>('/api/interrogation/state', {
        onUnauthorized: handleUnauthorized,
      });
      setState(data);
      setMessages(data.messages ?? []);
      setSession(data.session);
      setRemaining(data.remainingTurns ?? 0);
      setSummary(data.session?.summary ?? null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      setError(err instanceof Error ? err.message : '审讯室暂时无法进入');
    } finally {
      setLoading(false);
    }
  }, [handleUnauthorized, isLocalPreview]);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, summary, notice]);

  const locked = session !== null && (session.status !== 'active' || remaining <= 0);
  const hasDossier = state?.hasDossier ?? false;
  const maxTurns = state?.config.maxTurns ?? 5;
  const currentTurns = session?.turnCount ?? 0;
  const statusLine = statusText(session, remaining, maxTurns);
  const phase = resolveInterrogationPhase(currentTurns, maxTurns, locked);
  const evasionCount = messages.filter(
    (msg) => msg.role === 'user' && detectEvasion(msg.content) !== null
  ).length;
  const canSend = !sending && !locked && input.trim().length > 0;

  const handleSend = async () => {
    if (!canSend) return;
    const text = input.trim();
    setSending(true);
    setNotice(null);
    if (isLocalPreview) {
      const now = new Date().toISOString();
      setMessages((prev) => [
        ...prev,
        { id: `local_user_${now}`, role: 'user', content: text, createdAt: now },
        {
          id: `local_assistant_${now}`,
          role: 'assistant',
          content: '（本地预览回复）你刚刚停顿了一下——这句话比你以为的更接近答案。',
          createdAt: now,
        },
      ]);
      const nextTurns = currentTurns + 1;
      const nextRemaining = Math.max(0, maxTurns - nextTurns);
      setSession((prev) =>
        prev
          ? {
              ...prev,
              turnCount: nextTurns,
              status: nextRemaining === 0 ? 'exhausted' : 'active',
            }
          : prev
      );
      setRemaining(nextRemaining);
      setInput('');
      setSending(false);
      return;
    }
    try {
      const { data } = await apiPost<InterrogationTurnResponse>(
        '/api/interrogation/messages',
        { message: text },
        { onUnauthorized: handleUnauthorized }
      );
      const now = new Date().toISOString();
      setMessages((prev) => [
        ...prev,
        { id: `local_user_${now}`, role: 'user', content: text, createdAt: now },
        {
          id: `local_assistant_${now}`,
          role: 'assistant',
          content: data.reply ?? '',
          createdAt: now,
        },
      ]);
      if (data.session) setSession(data.session);
      setRemaining(data.remainingTurns ?? 0);
      setInput('');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      if (err instanceof ApiError && err.status === 409) {
        const payload = err.payload as InterrogationTurnResponse | null;
        if (payload?.session) setSession(payload.session);
        setRemaining(0);
        setNotice(payload?.message ?? '本次提审已封存，请生成笔录总结。');
      } else {
        setNotice(err instanceof Error ? err.message : '审讯者暂时没有回应，请稍后再试。');
      }
    } finally {
      setSending(false);
    }
  };

  const handleSummary = async () => {
    if (summaryLoading) return;
    setSummaryLoading(true);
    setNotice(null);
    if (isLocalPreview) {
      setSummary(
        '【本地预览 · 审讯裁定书】\n你整场都在用「懂事」和「理性」当挡箭牌，嘴上承认疲惫，真正被问到想把控制权交给谁时，却立刻绕回了客套话。\n\n还没交代的那一句：如果今晚真有人不容你反驳地接管一切，你最先松开的，是哪条规矩？'
      );
      setSummaryLoading(false);
      return;
    }
    try {
      const { data } = await apiPost<InterrogationSummaryResponse>(
        '/api/interrogation/summary',
        {},
        { onUnauthorized: handleUnauthorized }
      );
      setSummary(data.summary ?? null);
      if (data.session) setSession(data.session);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      setNotice(err instanceof Error ? err.message : '总结生成失败，请稍后再试。');
    } finally {
      setSummaryLoading(false);
    }
  };

  return (
    <div className="ir-root animate-fade-in">
      <InterrogationHeader
        showProgress={!loading && !error && hasDossier}
        currentTurns={currentTurns}
        maxTurns={maxTurns}
        phase={phase}
        onBack={onBack}
      />

      <section className={`ir-chamber ir-chamber--${phase.key}`}>
        <div
          className="ir-chamber-bg"
          style={{ backgroundImage: `url(${interrogationChamberBg})` }}
          aria-hidden="true"
        />
        <div className="ir-chamber-vignette" aria-hidden="true" />
        <div className="ir-chamber-sweep" aria-hidden="true" />

        <div className="ir-stage-inner">
          {loading && (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 text-[#dfc0c0]">
              <Loader2 size={22} className="animate-spin text-[#c88a8c]" />
              <span className="text-[0.82rem] font-medium tracking-[0.12em]">
                正在推开暗室门扉…
              </span>
            </div>
          )}

          {!loading && error && (
            <div className="flex flex-1 items-center justify-center px-2">
              <div className="ir-gate-card">
                <p className="text-[0.84rem] text-[#dfc0c0] leading-relaxed m-0">{error}</p>
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => void loadState()}
                    className="ir-action-btn"
                  >
                    <span>再试一次</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {!loading && !error && !hasDossier && (
            <div className="flex flex-1 flex-col items-center justify-end pb-6 px-2">
              <div className="ir-gate-card">
                <div className="ir-gate-icon">
                  <DoorOpen size={24} strokeWidth={1.6} />
                </div>
                <h2 className="text-[1.04rem] font-bold text-[#f3ecea] tracking-[0.06em] mb-1.5 m-0">
                  门还没为你打开
                </h2>
                <p className="text-[0.78rem] text-[#b8a9ac] leading-relaxed mb-5 mt-0">
                  暗室审讯只对完成过一次自白的来访者开放。
                </p>
                <button type="button" onClick={onGoBanks} className="ir-action-btn">
                  <span>去选一份卷宗</span>
                </button>
              </div>
            </div>
          )}

          {!loading && !error && hasDossier && (
            <>
              <InterrogationTranscript
                messages={messages}
                maxTurns={maxTurns}
                phase={phase}
                statusLine={statusLine}
                sending={sending}
                bottomRef={bottomRef}
              />
              <InterrogationFooter
                locked={locked}
                input={input}
                canSend={canSend}
                summary={summary}
                summaryLoading={summaryLoading}
                notice={notice}
                sessionId={session?.id}
                turnCount={currentTurns}
                maxTurns={maxTurns}
                evasionCount={evasionCount}
                onInputChange={(val) => {
                  setInput(val);
                  if (notice) setNotice(null);
                }}
                onSend={() => void handleSend()}
                onSummary={() => void handleSummary()}
              />
            </>
          )}
        </div>
      </section>
    </div>
  );
};
