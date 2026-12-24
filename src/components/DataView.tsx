import React, { useState, useEffect, useCallback } from 'react';
import {
  Flame,
  Layers,
  Activity,
  Send,
  RefreshCw,
  Clock,
  Compass,
  AlertCircle,
  Lock,
  UserCheck,
  ChevronRight,
  ChevronLeft,
  Loader2,
  VenetianMask,
  Heart,
} from 'lucide-react';
import type {
  GlobalStatsContract,
  GlobalStatsResponse,
  EchoWhisperContract,
  EchoListResponse,
  CreateEchoResponse,
  ResonateEchoResponse,
  SessionUser,
} from '../../shared/apiContracts';
import type { FullDossierResult } from '../utils/calculator';
import { apiGet, apiPost } from '../utils/api';
import { getOrCreateDeviceId } from '../utils/deviceId';
import { EchoCastModal } from './data/EchoCastModal';
import { DataViewMetricsPanel } from './data/DataViewMetricsPanel';

interface DataViewProps {
  diagnosticResult?: FullDossierResult | null;
  user?: SessionUser | null;
  onStartQuiz?: () => void;
  onViewResult?: () => void;
  initialMainTab?: 'echoes' | 'metrics';
  onBack?: () => void;
}

type MainTab = 'echoes' | 'metrics';

const SHADOW_TAGS = [
  '全部',
  '支配渴求',
  '绝对臣服',
  '角色互换',
  '安全束缚',
  '反差情绪',
  '心理补偿',
];

export const DataView: React.FC<DataViewProps> = ({
  diagnosticResult,
  user,
  onStartQuiz,
  onViewResult,
  initialMainTab = 'echoes',
  onBack,
}) => {
  const [activeMainTab, setActiveMainTab] = useState<MainTab>(initialMainTab);
  const [selectedTag, setSelectedTag] = useState<string>('全部');

  // ==================== 回响池状态 ====================
  const [echoes, setEchoes] = useState<EchoWhisperContract[]>([]);
  const [myPendingEchoes, setMyPendingEchoes] = useState<EchoWhisperContract[]>([]);
  const [echoesLoading, setEchoesLoading] = useState(true);
  const [echoesError, setEchoesError] = useState<string | null>(null);

  // 投掷弹窗
  const [castModalOpen, setCastModalOpen] = useState(false);
  const [castRole, setCastRole] = useState(diagnosticResult?.dossierData?.chapter1?.occupation || '');
  const [castDesire, setCastDesire] = useState('');
  const [castTag, setCastTag] = useState(diagnosticResult?.dossierData?.selectedShadowTags?.[0] || '绝对臣服');
  const [castSubmitting, setCastSubmitting] = useState(false);
  const [castError, setCastError] = useState<string | null>(null);
  const [castSuccessMsg, setCastSuccessMsg] = useState<string | null>(null);

  // 点赞共鸣中状态 (防止连击)
  const [resonatingIds, setResonatingIds] = useState<Set<string>>(new Set());
  // +1 动效集合
  const [likedEffectIds, setLikedEffectIds] = useState<Set<string>>(new Set());

  // ==================== 全网大盘状态 ====================
  const [stats, setStats] = useState<GlobalStatsContract | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);

  // 拉取回响列表
  const fetchEchoes = useCallback(async () => {
    setEchoesLoading(true);
    setEchoesError(null);
    try {
      const tagParam = selectedTag === '全部' ? '' : `?tag=${encodeURIComponent(selectedTag)}`;
      const { data } = await apiGet<EchoListResponse>(`/api/echoes${tagParam}`, {
        headers: { 'X-Device-Id': getOrCreateDeviceId() },
      });
      if (data.success) {
        setEchoes(data.items || []);
        setMyPendingEchoes(data.myPendingEchoes || []);
      } else {
        setEchoesError(data.message || '获取回响列表失败');
      }
    } catch (err) {
      setEchoesError(err instanceof Error ? err.message : '网络异常，获取回响失败');
    } finally {
      setEchoesLoading(false);
    }
  }, [selectedTag]);

  // 拉取全网大盘数据
  const fetchStats = useCallback(async () => {
    setStatsLoading(true);
    setStatsError(null);
    try {
      const { data } = await apiGet<GlobalStatsResponse>('/api/stats/global');
      if (data.success && data.stats) {
        setStats(data.stats);
      } else {
        setStatsError(data.message || '获取统计数据失败');
      }
    } catch (err) {
      setStatsError(err instanceof Error ? err.message : '网络异常，获取数据大盘失败');
    } finally {
      setStatsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchEchoes();
  }, [fetchEchoes]);

  useEffect(() => {
    void fetchStats();
  }, [fetchStats]);

  // 点亮共鸣微光（游客 / 用户均可点赞）
  const handleResonate = async (echoId: string) => {
    if (resonatingIds.has(echoId)) return;
    setResonatingIds((prev) => new Set(prev).add(echoId));

    const currentItem = echoes.find((it) => it.id === echoId);
    const willBeResonated = !currentItem?.isResonated;

    // 仅在点赞时触发 +1 浮动动效
    if (willBeResonated) {
      setLikedEffectIds((prev) => new Set(prev).add(echoId));
      setTimeout(() => {
        setLikedEffectIds((prev) => {
          const next = new Set(prev);
          next.delete(echoId);
          return next;
        });
      }, 1000);
    }

    // 乐观更新 UI（点赞 +1 / 取消点赞 -1）
    setEchoes((prev) =>
      prev.map((item) => {
        if (item.id !== echoId) return item;
        const newCount = willBeResonated ? item.echoCount + 1 : Math.max(1, item.echoCount - 1);
        return {
          ...item,
          isResonated: willBeResonated,
          echoCount: newCount,
          fuzzedEchoes: `${newCount} 灵魂共鸣`,
        };
      })
    );

    try {
      const { data } = await apiPost<ResonateEchoResponse>(`/api/echoes/${encodeURIComponent(echoId)}/resonate`, {}, {
        headers: { 'X-Device-Id': getOrCreateDeviceId() },
      });
      if (data.success) {
        setEchoes((prev) =>
          prev.map((item) =>
            item.id === echoId
              ? {
                  ...item,
                  isResonated: data.isResonated ?? item.isResonated,
                  echoCount: data.echoCount ?? item.echoCount,
                  fuzzedEchoes: data.fuzzedEchoes ?? `${data.echoCount ?? item.echoCount} 灵魂共鸣`,
                }
              : item
          )
        );
      }
    } catch {
      // 失败时回滚
      setEchoes((prev) =>
        prev.map((item) => (item.id === echoId ? (currentItem ?? item) : item))
      );
    } finally {
      setResonatingIds((prev) => {
        const next = new Set(prev);
        next.delete(echoId);
        return next;
      });
    }
  };

  // 弹窗开启时锁定底层滚动
  useEffect(() => {
    if (castModalOpen) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }
  }, [castModalOpen]);

  // 提交投掷心声 (支持一次点击立即提交)
  const handleSubmitCast = async (e?: React.FormEvent | React.MouseEvent) => {
    if (e) e.preventDefault();
    if (castSubmitting) return;
    if (castRole.trim().length < 2) {
      setCastError('请填写人前社会面具或职业（至少2字）');
      return;
    }
    if (castDesire.trim().length < 10) {
      setCastError('自白心声至少需要10个字符');
      return;
    }
    setCastSubmitting(true);
    setCastError(null);
    try {
      const { data } = await apiPost<CreateEchoResponse>(
        '/api/echoes',
        {
          surfaceRole: castRole.trim(),
          shadowDesire: castDesire.trim(),
          shadowTag: castTag,
        },
        { headers: { 'X-Device-Id': getOrCreateDeviceId() } }
      );
      if (data.success) {
        setCastSuccessMsg(data.message || '心声已投掷成功');
        if (data.echo) {
          setMyPendingEchoes((prev) => [data.echo!, ...prev]);
        }
        setTimeout(() => {
          setCastModalOpen(false);
          setCastSuccessMsg(null);
          setCastDesire('');
        }, 1800);
      } else {
        setCastError(data.message || '投掷失败');
      }
    } catch (err) {
      setCastError(err instanceof Error ? err.message : '网络异常，投掷失败');
    } finally {
      setCastSubmitting(false);
    }
  };

  // 用户个人四维得分（若有当前测评）
  const userDimensions = diagnosticResult?.llmAnalysis
    ? {
        dominance: diagnosticResult.llmAnalysis.dominanceIndex ?? 50,
        submission: diagnosticResult.llmAnalysis.submissionIndex ?? 50,
        restraint: diagnosticResult.llmAnalysis.restraintIndex ?? 50,
        sensory: diagnosticResult.llmAnalysis.sensoryThreshold ?? 50,
      }
    : null;

  return (
    <div className="mx-auto box-border max-w-[720px] px-4 pb-12 pt-5 text-white break-words [overflow-wrap:break-word]">
      {/* 顶部返回导航 */}
      {onBack && (
        <div className="mb-2 flex w-full items-center px-0.5">
          <button type="button" onClick={onBack} className="ie-back-btn">
            <ChevronLeft size={16} />
            <span>返回主页</span>
          </button>
        </div>
      )}

      {/* 顶部极简 Header 与轻量 Tab 切换 */}
      <div className="mb-3.5 flex items-center justify-between px-0.5">
        <div className="flex items-center gap-2">
          <span className="inline-block size-[7px] rounded-full bg-[var(--accent-rose)] shadow-[0_0_10px_var(--accent-rose)]" />
          <h1 className="m-0 bg-gradient-to-br from-white via-[var(--accent-rose)] to-[var(--accent-gold)] bg-clip-text font-[var(--font-heading)] text-[1.15rem] font-extrabold tracking-[0.02em] text-transparent">
            {activeMainTab === 'echoes' ? '回声树洞' : '潜意识大盘'}
          </h1>
        </div>

        {/* 轻量微型 Tab 切换 */}
        <div
          role="tablist"
          className="flex rounded-xl border border-white/8 bg-white/4 p-0.5 backdrop-blur-md"
        >
          <button
            onClick={() => setActiveMainTab('echoes')}
            role="tab"
            aria-selected={activeMainTab === 'echoes'}
            className={`flex cursor-pointer items-center gap-1 rounded-[9px] border-0 px-2.5 py-1 text-[0.74rem] transition-all ${
              activeMainTab === 'echoes'
                ? 'bg-gradient-to-br from-[#e6b8a2]/28 to-[#c99d66]/22 font-bold text-[var(--accent-rose)]'
                : 'bg-transparent font-medium text-white/50 hover:text-white/80'
            }`}
          >
            <Flame size={12} />
            <span>回声树洞</span>
          </button>
          <button
            onClick={() => setActiveMainTab('metrics')}
            role="tab"
            aria-selected={activeMainTab === 'metrics'}
            className={`flex cursor-pointer items-center gap-1 rounded-[9px] border-0 px-2.5 py-1 text-[0.74rem] transition-all ${
              activeMainTab === 'metrics'
                ? 'bg-gradient-to-br from-[#8ab0a5]/28 to-[#9e8a9c]/22 font-bold text-[#9ec0b6]'
                : 'bg-transparent font-medium text-white/50 hover:text-white/80'
            }`}
          >
            <Activity size={12} />
            <span>大盘</span>
          </button>
        </div>
      </div>

      {/* ============================================================ */}
      {/* Tab 1: 回声树洞 */}
      {/* ============================================================ */}
      {activeMainTab === 'echoes' && (
        <div>
          {/* 极简轻量投掷心声行动条 */}
          <div className="glass-card mb-3 box-border flex items-center justify-between gap-2 rounded-[14px] border border-[#e6b8a2]/25 bg-gradient-to-br from-[#e6b8a2]/10 to-[#100f12]/80 px-3.5 py-2">
            <div className="flex min-w-0 items-center gap-2 overflow-hidden">
              <Flame size={14} color="var(--accent-gold)" className="shrink-0" />
              <span className="truncate whitespace-nowrap text-[0.75rem] text-[var(--text-secondary)]">
                完全匿名 · 倾诉你的隐秘渴望与自白
              </span>
            </div>

            <button
              onClick={() => {
                setCastError(null);
                setCastSuccessMsg(null);
                setCastModalOpen(true);
              }}
              className="btn-glow inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-[10px] px-3.5 py-1.5 text-[0.72rem] font-bold"
            >
              <Send size={11} />
              <span>倾诉自白心声</span>
            </button>
          </div>

          {/* 我投掷的心声 */}
          {myPendingEchoes.length > 0 && (
            <div className="mb-5">
              <div className="mb-2 flex items-center gap-1.5 text-[0.78rem] font-bold text-[var(--accent-gold)]">
                <Clock size={14} />
                <span>你投掷的心声</span>
              </div>
              <div className="flex flex-col gap-2.5">
                {myPendingEchoes.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-[14px] border border-dashed border-[#dfc08a]/35 bg-[#dfc08a]/5 px-4.5 py-3.5 text-[0.82rem]"
                  >
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 font-bold text-[var(--accent-gold)]">
                        <VenetianMask size={14} strokeWidth={1.6} />
                        {p.surfaceRole}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#dfc08a]/16 px-2 py-0.5 text-[0.7rem] text-[var(--accent-gold)]">
                        <Clock size={11} strokeWidth={1.7} />
                        已投掷
                      </span>
                    </div>
                    <p className="m-0 italic leading-relaxed text-white/80">
                      “{p.shadowDesire}”
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 阴影标签分类过滤条（单行横滑） */}
          <div className="ie-tab-bar mb-3.5 justify-start gap-1.5 pb-1.5">
            {SHADOW_TAGS.map((tag) => {
              const isActive = selectedTag === tag;
              return (
                <button
                  key={tag}
                  onClick={() => setSelectedTag(tag)}
                  className={`shrink-0 cursor-pointer whitespace-nowrap rounded-2xl border px-3 py-1 text-[0.72rem] transition-all ${
                    isActive
                      ? 'border-[var(--accent-rose)] bg-gradient-to-br from-[#e6b8a2]/30 to-[#c99d66]/25 font-bold text-[var(--accent-rose)] shadow-[0_0_10px_rgba(208,168,142,0.3)]'
                      : 'border-white/8 bg-white/4 font-medium text-white/65 hover:border-[#e6b8a2]/40 hover:text-white'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>

          {/* 回响卡片列表 */}
          {echoesLoading ? (
            <div className="py-12 text-center text-[var(--accent-rose)]">
              <Loader2 size={28} className="mx-auto mb-2.5 animate-spin" />
              <div className="text-[0.82rem]">正在进入回声树洞...</div>
            </div>
          ) : echoesError ? (
            <div className="rounded-[14px] bg-[#ff0000]/8 px-4 py-8 text-center">
              <AlertCircle size={24} color="var(--accent-rose)" className="mx-auto mb-2" />
              <div className="mb-3 text-[0.85rem] text-[#fed7aa]">{echoesError}</div>
              <button
                onClick={fetchEchoes}
                className="cursor-pointer rounded-lg border border-white/20 bg-white/10 px-4 py-1.5 text-[0.78rem] text-white transition-colors hover:bg-white/16"
              >
                重试加载
              </button>
            </div>
          ) : echoes.length === 0 ? (
            <div className="px-4 py-12 text-center text-white/40">
              <Flame size={32} className="mx-auto mb-2.5 opacity-50" />
              <div className="text-[0.88rem]">此分类下暂无回响，做第一个投掷心声的人吧</div>
            </div>
          ) : (
            <div className="flex flex-col gap-3.5">
              {echoes.map((echo) => (
                <div
                  key={echo.id}
                  className="flex flex-col gap-2.5 rounded-2xl border border-white/8 bg-[#100f12]/65 px-5 py-4.5 shadow-[0_6px_20px_rgba(0,0,0,0.25)] backdrop-blur-lg transition-all hover:border-[#e6b8a2]/28"
                >
                  {/* 顶部面具角色与标签 */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1.5 text-[0.82rem] font-semibold tracking-[0.02em] text-[var(--accent-gold)]">
                        <VenetianMask size={14} strokeWidth={1.5} className="opacity-85" />
                        {echo.surfaceRole}
                      </span>
                    </div>
                    <span className="rounded-[10px] border border-[#e6b8a2]/30 bg-[#e6b8a2]/15 px-2 py-0.5 text-[0.7rem] font-semibold text-[var(--accent-rose)]">
                      {echo.shadowTag}
                    </span>
                    {echo.isPreset && (
                      <span className="rounded-[10px] border border-[#9ec0b6]/30 bg-[#9ec0b6]/12 px-2 py-0.5 text-[0.68rem] font-semibold text-[#9ec0b6]">
                        预置回声
                      </span>
                    )}
                  </div>

                  {/* 暗面自白正文 */}
                  <p className="m-0 font-serif text-[0.88rem] leading-[1.6] tracking-[0.02em] text-white/90">
                    “{echo.shadowDesire}”
                  </p>

                  {/* 底栏共鸣与时间 */}
                  <div className="mt-1 flex items-center justify-between border-t border-white/5 pt-2">
                    <span className="text-[0.7rem] text-white/40">
                      来自深海的自白
                    </span>

                    <div className="relative">
                      {likedEffectIds.has(echo.id) && (
                        <span className="pointer-events-none absolute -top-6 right-3 inline-flex animate-[bounce_0.8s_ease-out_forwards] items-center gap-1 text-[0.8rem] font-semibold text-[var(--accent-gold)]">
                          +1 <Heart size={12} fill="currentColor" strokeWidth={1.6} />
                        </span>
                      )}
                      <button
                        onClick={() => handleResonate(echo.id)}
                        disabled={resonatingIds.has(echo.id)}
                        title={echo.isResonated ? '已点亮共鸣' : '点赞心声'}
                        className={`flex cursor-pointer items-center gap-1.5 rounded-[20px] border px-4 py-1.5 text-[0.76rem] font-bold transition-all active:scale-95 disabled:cursor-not-allowed ${
                          echo.isResonated
                            ? 'border-[var(--accent-rose)] bg-gradient-to-br from-[#e6b8a2]/25 to-[#c99d66]/20 text-[var(--accent-rose)] shadow-[0_0_14px_rgba(208,168,142,0.35)]'
                            : 'border-[#e6b8a2]/30 bg-white/5 text-[var(--accent-gold)] hover:border-[#e6b8a2]/60 hover:bg-[#e6b8a2]/10'
                        }`}
                      >
                        <Flame
                          size={14}
                          color={echo.isResonated ? 'var(--accent-rose)' : 'var(--accent-gold)'}
                          fill={echo.isResonated ? 'var(--accent-rose)' : 'none'}
                        />
                        <span>
                          {echo.isResonated
                            ? `已点赞 · ${echo.echoCount}`
                            : `点赞共鸣 · ${echo.echoCount}`}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* Tab 2: 潜意识大盘 */}
      {/* ============================================================ */}
      {activeMainTab === 'metrics' && (
        <DataViewMetricsPanel
          statsLoading={statsLoading}
          stats={stats}
          userDimensions={userDimensions}
          onStartQuiz={onStartQuiz}
        />
      )}

      <EchoCastModal
        isOpen={castModalOpen}
        onClose={() => setCastModalOpen(false)}
        successMessage={castSuccessMsg}
        role={castRole}
        onRoleChange={setCastRole}
        tag={castTag}
        onTagChange={setCastTag}
        desire={castDesire}
        onDesireChange={setCastDesire}
        error={castError}
        submitting={castSubmitting}
        onSubmit={handleSubmitCast}
        shadowTags={SHADOW_TAGS}
      />
    </div>
  );
};
