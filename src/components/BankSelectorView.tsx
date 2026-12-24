import React, { useState, useRef, useEffect, useMemo } from 'react';
import { QuestionBankMetadata, QuestionBankDefinition } from '../types/quizEngine';
import { ChapterOneData } from '../data/chapterStructure';
import { Sparkles, Loader2, ArrowRight, Clock, Edit3, Plus, FileText, ChevronLeft, Search, X } from 'lucide-react';
import { loadQuestionBankById } from '../utils/bankLoader';
import { fetchUserBanks, fetchPublicApprovedBanks, summaryToMetadata, type UserBankSummaryDTO } from '../utils/userBanks';
import { prioritizeBank, prioritizeBasicInfo, prioritizeQuizAndBank, queueBankJourney } from '../utils/journeyPreloads';
import { sortBanksByDisplayOrder } from '../data/questionBanks/bankRegistry';
import { normalizeAge } from '../utils/age';
import { BankCard } from './BankCard';
import { MyBankItem } from './MyBankItem';

interface BankSelectorViewProps {
  availableBanks: QuestionBankMetadata[];
  initialDossier?: ChapterOneData;
  onGoToBasicInfo: () => void;
  onStartQuizWithBankAndData: (selectedBank: QuestionBankDefinition, chapter1Data: ChapterOneData) => void;
  /** 支持统一极速测验链路（带渐进式门禁） */
  onStartBank?: (bankId: string) => void;
  user?: { id: string; email: string } | null;
  onCreateOrEditBank?: (bankId: string | null) => void;
  onRequireLogin?: () => void;
  bankRefreshKey?: number;
  onBack?: () => void;
  completedBankIds?: string[];
  /** 已完成题库的作答次数（来自轻量卷宗列表）。 */
  completedCounts?: Record<string, number>;
  /** 登录历史完成状态的同步状态；未知时不能按“未完成”渲染。 */
  completionStatus?: 'syncing' | 'ready' | 'stale' | 'error';
  /** 报告全文按需加载中的状态。 */
  reportLoading?: boolean;
  onViewResult?: (bankId: string) => void;
  /** 仅登录用户可用：打开"首次 vs 最近一次"复测对比。 */
  onOpenRetest?: (bankId: string, bankTitle: string) => void;
}

export const BankSelectorView: React.FC<BankSelectorViewProps> = ({
  availableBanks,
  initialDossier,
  onGoToBasicInfo,
  onStartQuizWithBankAndData,
  onStartBank,
  user,
  onCreateOrEditBank,
  onRequireLogin,
  bankRefreshKey = 0,
  onBack,
  completedBankIds = [],
  completedCounts,
  completionStatus = 'ready',
  reportLoading = false,
  onViewResult,
  onOpenRetest,
}) => {
  // 1. Derived values from initialDossier prop directly (fixes state-sync Issue 1)
  const nickname = initialDossier?.nickname || '';
  const gender = initialDossier?.gender || '';
  const age = normalizeAge(initialDossier?.age);
  const maritalStatus = initialDossier?.maritalStatus || '未婚';
  const hasBoyfriend = initialDossier?.maritalStatus === '已婚'
    ? undefined
    : (initialDossier?.hasBoyfriend || '单身');
  const occupation = initialDossier?.occupation || '';
  const avatarUrl = initialDossier?.avatarUrl || '';
  const surfaceTrait = initialDossier?.surfaceTrait || '';
  const innerDesire = initialDossier?.innerDesire || '';

  const isRegistered = Boolean(nickname.trim());

  // Custom hover state for Basic Info card to resolve Tailwind CSS inline override conflict

  // Loading state for fetching a specific bank's detailed definition
  const [loadingBankId, setLoadingBankId] = useState<string | null>(null);

  // Public approved community banks list (for all users and visitors)
  const [publicBanks, setPublicBanks] = useState<UserBankSummaryDTO[]>([]);

  // User-created bank list (logged in users only)
  const [userBanks, setUserBanks] = useState<UserBankSummaryDTO[]>([]);
  const [userBanksLoading, setUserBanksLoading] = useState(false);
  const [userBanksError, setUserBanksError] = useState<string | null>(null);

  // Fetch all approved public user banks (no auth required)
  useEffect(() => {
    let active = true;
    fetchPublicApprovedBanks()
      .then((banks) => {
        if (active) setPublicBanks(banks);
      })
      .catch((err) => {
        console.warn('[BankSelectorView] Fetching public banks failed:', err);
      });

    return () => {
      active = false;
    };
  }, [bankRefreshKey]);

  // Fetch user custom banks (Issue 2 Cleanup & Issue 3 Error Overwrite fixes)
  useEffect(() => {
    let active = true;
    if (!user) {
      setUserBanks([]);
      return;
    }
    setUserBanksLoading(true);
    setUserBanksError(null);
    fetchUserBanks(() => {
      if (active) setUserBanksError('登录已失效，请重新登录');
    })
      .then((banks) => {
        if (active) setUserBanks(banks);
      })
      .catch((err) => {
        if (active) {
          // If already set to '登录已失效，请重新登录' by the unauthorized callback, don't overwrite
          setUserBanksError((prev) => prev || (err instanceof Error ? err.message : '加载用户题库失败'));
        }
      })
      .finally(() => {
        if (active) setUserBanksLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user, bankRefreshKey]);

  // User published & approved banks - converted for quiz grid selection
  const publishedUserBankMetas: QuestionBankMetadata[] = useMemo(() => {
    const map = new Map<string, UserBankSummaryDTO>();
    for (const b of publicBanks) {
      if (b.isPublished) map.set(b.id, b);
    }
    for (const b of userBanks) {
      if (b.isPublished && b.auditStatus === 'approved') {
        map.set(b.id, b);
      }
    }
    return Array.from(map.values()).map(summaryToMetadata);
  }, [publicBanks, userBanks]);

  // Combine built-in available banks with community published banks (deduplicated by id)
  const allAnswerableBanks: QuestionBankMetadata[] = useMemo(() => {
    const map = new Map<string, QuestionBankMetadata>();
    for (const b of availableBanks) {
      map.set(b.id, b);
    }
    for (const b of publishedUserBankMetas) {
      map.set(b.id, b);
    }
    return sortBanksByDisplayOrder(Array.from(map.values()));
  }, [availableBanks, publishedUserBankMetas]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'scenario' | 'direct' | 'preference' | 'scientific'>('all');

  const normalizeBankCategory = (category?: string): 'scenario' | 'direct' | 'preference' | 'scientific' => {
    if (category === 'scenario') return 'scenario';
    if (category === 'direct') return 'direct';
    if (category === 'preference') return 'preference';
    if (category === 'scientific' || category === 'confession') return 'scientific';
    return 'scenario';
  };

  const categoryCounts = useMemo(() => {
    let scenario = 0;
    let direct = 0;
    let preference = 0;
    let scientific = 0;
    for (const b of allAnswerableBanks) {
      const cat = normalizeBankCategory(b.category);
      if (cat === 'scenario') scenario++;
      else if (cat === 'direct') direct++;
      else if (cat === 'preference') preference++;
      else if (cat === 'scientific') scientific++;
    }
    return {
      all: allAnswerableBanks.length,
      scenario,
      direct,
      preference,
      scientific,
    };
  }, [allAnswerableBanks]);

  const filteredBanks = useMemo(() => {
    return allAnswerableBanks.filter((bank) => {
      // 1. 分类筛选
      if (selectedCategory !== 'all') {
        const normCat = normalizeBankCategory(bank.category);
        if (normCat !== selectedCategory) return false;
      }
      // 2. 关键词模糊检索
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchTitle = bank.title.toLowerCase().includes(q);
        const matchSub = (bank.subtitle || '').toLowerCase().includes(q);
        const matchDesc = (bank.description || '').toLowerCase().includes(q);
        const matchBadge = (bank.badge || '').toLowerCase().includes(q);
        const matchDim = bank.dimensions?.some((d) => d.name.toLowerCase().includes(q)) ?? false;
        if (!matchTitle && !matchSub && !matchDesc && !matchBadge && !matchDim) {
          return false;
        }
      }
      return true;
    });
  }, [allAnswerableBanks, selectedCategory, searchQuery]);

  const answerableBankIds = useMemo(() => {
    return allAnswerableBanks.map((bank) => bank.id);
  }, [allAnswerableBanks]);

  // Preload journey IDs
  useEffect(() => {
    queueBankJourney(answerableBankIds);
  }, [answerableBankIds]);

  // 支持从 SEO 题库静态落地页（/?bank=<bankId>#/explore）一键直达开启对应题库
  const deepLinkHandledRef = useRef(false);
  useEffect(() => {
    if (deepLinkHandledRef.current || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const targetBankId = params.get('bank')?.trim();
    if (!targetBankId) return;
    deepLinkHandledRef.current = true;
    params.delete('bank');
    const nextSearch = params.toString();
    const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
    window.history.replaceState(window.history.state, '', cleanUrl);
    if (onStartBank) {
      onStartBank(targetBankId);
    }
  }, [onStartBank]);

  // Click card handler: 优先调用统一极速开测链路
  const handleBankCardClick = async (bankId: string) => {
    if (onStartBank) {
      onStartBank(bankId);
      return;
    }
    if (loadingBankId) return;

    setLoadingBankId(bankId);
    try {
      await prioritizeQuizAndBank(bankId);
      const bank = await loadQuestionBankById(bankId);
      if (bank) {
        onStartQuizWithBankAndData(bank, {
          nickname: nickname.trim(),
          gender: gender.trim(),
          occupation: occupation.trim(),
          avatarUrl,
          personaTrait: surfaceTrait.trim(),
          age: normalizeAge(age),
          maritalStatus,
          hasBoyfriend: maritalStatus === '已婚' ? undefined : hasBoyfriend,
          surfaceTrait: surfaceTrait.trim(),
          innerDesire: innerDesire.trim(),
        } as ChapterOneData);
      }
    } catch (err) {
      console.error('[BankSelectorView] Error loading bank:', err);
    } finally {
      setLoadingBankId(null);
    }
  };

  const handleBasicCardKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onGoToBasicInfo();
    }
  };

  return (
    <div className="ie-page animate-fade-in pb-14 pt-3">
      {/* Compact Header Section */}
      <div className="mb-3.5">
        <div className="mb-2 flex items-center justify-between">
          {onBack ? (
            <button type="button" onClick={onBack} className="ie-back-pill">
              <ChevronLeft size={14} className="shrink-0" />
              <span>返回</span>
            </button>
          ) : (
            <span />
          )}

          <div className="ie-pill-badge">
            <Sparkles size={12} className="shrink-0" />
            <span>选定维度 · 即刻测评</span>
          </div>
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-1.5 px-0.5">
          <h2 className="text-gradient m-0 text-[1.35rem] font-extrabold">
            选择探索题库
          </h2>
          <p className="m-0 text-[0.76rem] text-[var(--text-secondary)] opacity-85">
            ⚡ 挑选任意绝密卷宗，即刻开启潜意识测验
          </p>
        </div>
      </div>

      {/* ==================== Search & Category Filter Section ==================== */}
      <div className="mb-3.5 flex flex-col gap-2.5">
        {/* Search Box */}
        <div className="relative w-full">
          <Search
            size={14}
            color="var(--text-muted)"
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索题库标题、描述或心理维度..."
            className="ie-search-input"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="ie-search-clear"
              title="清除搜索"
            >
              <X size={13} />
            </button>
          )}
        </div>

        {/* Category Tabs (强制单行排布，绝不孤零零掉行) */}
        <div className="ie-tab-bar">
          {[
            { key: 'all', label: '全部', count: categoryCounts.all },
            { key: 'scenario', label: '情境切片', count: categoryCounts.scenario },
            { key: 'direct', label: '真实自白', count: categoryCounts.direct },
            { key: 'preference', label: '权责谱系', count: categoryCounts.preference },
            { key: 'scientific', label: '心相镜像', count: categoryCounts.scientific },
          ].map((cat) => {
            const isActive = selectedCategory === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                role="tab"
                data-testid={`category-tab-${cat.key}`}
                aria-selected={isActive}
                data-active={isActive}
                onClick={() => setSelectedCategory(cat.key as 'all' | 'scientific' | 'direct' | 'scenario' | 'preference')}
                className="ie-tab-pill"
              >
                <span>{cat.label}</span>
                <span className="text-[0.63rem] opacity-72">({cat.count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Grid containing Cards */}
      <div className="ie-card-grid">
        {/* ==================== 1. First Bar: Slim Persona Status Bar ==================== */}
        {(!searchQuery.trim() && selectedCategory === 'all') && (
          <div
            onClick={onGoToBasicInfo}
            onKeyDown={handleBasicCardKeyDown}
            data-registered={isRegistered}
            className="ie-persona-bar"
            role="button"
            tabIndex={0}
            aria-label={isRegistered ? `基础信息, 代号：${nickname}` : '身份与表里假面设定'}
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-nowrap items-center gap-2">
                <span
                  className={`shrink-0 whitespace-nowrap rounded-lg border px-2 py-0.5 text-[0.64rem] font-bold ${
                    isRegistered
                      ? 'border-[#d0b892]/40 bg-[#d0b892]/20 text-[var(--accent-purple)]'
                      : 'border-[#e6b8a2]/40 bg-[#e6b8a2]/20 text-[var(--accent-rose)]'
                  }`}
                >
                  {isRegistered ? '已录入 · 假面档案' : '表里假面设定'}
                </span>
                <h3 className="m-0 truncate whitespace-nowrap text-[0.88rem] font-extrabold text-white">
                  {isRegistered ? `代号：${nickname} · 假面档案` : '身份与表里假面档案'}
                </h3>
              </div>

              <p className="mt-1 truncate whitespace-nowrap text-[0.72rem] leading-tight text-[var(--text-secondary)]">
                {isRegistered
                  ? (occupation ? `职业：${occupation} · 点击查看或完善深度设定（特质与渴望）` : '已建档 · 点击完善真实职业与暗面渴望设定')
                  : '支持直接挑选题库极速开测，也可预先录入社交形象与真实职业'}
              </p>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void prioritizeBasicInfo();
                onGoToBasicInfo();
              }}
              onPointerDown={() => { void prioritizeBasicInfo(); }}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-3 py-1 text-[0.72rem] font-bold transition-colors ${
                isRegistered
                  ? 'border-[#d0b892]/45 bg-[#d0b892]/16 text-[#e6d3b3] hover:bg-[#d0b892]/24'
                  : 'border-[#dfc08a]/42 bg-[#dfc08a]/16 text-[#f0dfc0] hover:bg-[#dfc08a]/24'
              }`}
            >
              {isRegistered ? (
                <>
                  <Edit3 size={11} />
                  <span>修改信息</span>
                </>
              ) : (
                <>
                  <span>去登记</span>
                  <ArrowRight size={12} />
                </>
              )}
            </button>
          </div>
        )}

        {/* ==================== 2. Render filtered answerable quiz cards ==================== */}
        {filteredBanks.length === 0 ? (
          <div className="ie-empty">
            <Sparkles size={24} color="var(--accent-rose)" className="mx-auto mb-2 opacity-60" />
            <div className="mb-1 text-[0.88rem] font-bold text-white">
              未找到匹配题库
            </div>
            <p className="mb-3.5 text-[0.74rem] text-[var(--text-muted)]">
              尝试调整搜索词或切换其他分类
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
              }}
              className="btn-secondary rounded-xl px-3.5 py-1.5 text-[0.74rem]"
            >
              重置筛选
            </button>
          </div>
        ) : (
          filteredBanks.map((bank) => (
            <BankCard
              key={bank.id}
              bank={bank}
              isLocked={false}
              isLoading={loadingBankId === bank.id}
              isCompleted={completedBankIds.includes(bank.id)}
              completedCount={completedCounts?.[bank.id] ?? 0}
              completionStatus={completionStatus}
              reportLoading={reportLoading}
              onCardClick={handleBankCardClick}
              // 游客没有可读取的报告全文与复测记录：只给"已完成 / 未完成"标记，
              // 不渲染点了没反应的入口。
              onViewResult={user ? onViewResult : undefined}
              onOpenRetest={user && onOpenRetest ? (bankId) => onOpenRetest(bankId, bank.title) : undefined}
              onPreload={prioritizeQuizAndBank}
              onHoverPreload={prioritizeBank}
            />
          ))
        )}

        {/* ==================== 3. Custom Bank Creation Card (For logged-in users) ==================== */}
        {user && onCreateOrEditBank && (
          <div
            onClick={() => onCreateOrEditBank(null)}
            className="ie-dashed-cta ie-dashed-cta--purple"
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onCreateOrEditBank(null);
              }
            }}
          >
            <div className="mb-3.5 flex size-12 items-center justify-center rounded-full bg-gradient-to-br from-[var(--accent-rose)] to-[#b89c72] shadow-[0_0_20px_rgba(208,184,146,0.4)]">
              <Plus size={22} color="#fff" />
            </div>
            <h3 className="mb-1 text-[1rem] font-bold text-[var(--accent-purple)]">
              创建我的题库
            </h3>
            <p className="text-[0.78rem] leading-relaxed text-[var(--text-muted)]">
              支持单选 / 多选 / 文本框三种题型<br />自定义选项与必答设置
            </p>
          </div>
        )}

        {/* Guest Lock prompt for creating bank */}
        {!user && onRequireLogin && (
          <div
            onClick={onRequireLogin}
            className="ie-dashed-cta"
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onRequireLogin();
              }
            }}
          >
            <Plus size={28} color="var(--text-muted)" className="mb-2.5 opacity-50" />
            <h3 className="mb-1 text-[0.95rem] font-semibold text-[var(--text-secondary)]">
              登录后可创建题库
            </h3>
            <p className="text-[0.76rem] text-[var(--text-muted)]">
              点击登录以解锁创建功能
            </p>
          </div>
        )}
      </div>

      {/* ==================== 4. My custom banks dashboard (Logged-in users only) ==================== */}
      {user && (
        <div className="mt-10">
          <div className="mb-3.5 flex items-center justify-between border-b border-white/6 pb-2.5">
            <h3 className="flex items-center gap-2 text-[1rem] font-bold text-[var(--text-primary)]">
              <FileText size={16} color="var(--accent-purple)" />
              <span>我的题库</span>
              {userBanks.length > 0 && (
                <span className="rounded-lg bg-[#b89c72]/15 px-2 py-0.5 text-[0.7rem] font-semibold text-[var(--accent-purple)]">
                  {userBanks.length}
                </span>
              )}
            </h3>
            {onCreateOrEditBank && (
              <button
                type="button"
                onClick={() => onCreateOrEditBank(null)}
                className="ie-outline-purple-btn"
              >
                <Plus size={13} className="shrink-0" /> 新建
              </button>
            )}
          </div>

          {userBanksLoading ? (
            <div className="py-6 text-center text-[0.85rem] text-[var(--text-muted)]">
              <Loader2 size={20} className="mx-auto mb-2 animate-spin text-[var(--accent-purple)]" />
              <div>加载中...</div>
            </div>
          ) : userBanksError ? (
            <div className="rounded-[10px] border border-[#ef4444]/25 bg-[#ef4444]/8 px-4 py-3 text-[0.85rem] text-[#ef4444]">
              {userBanksError}
            </div>
          ) : userBanks.length === 0 ? (
            <div className="ie-empty ie-empty--compact">
              <FileText size={28} className="mx-auto mb-2 opacity-30" />
              <div>暂无自建题库</div>
              <div className="mt-1 text-[0.76rem] opacity-70">
                点击上方"新建"开始创建你的第一个题库
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {userBanks.map((b) => (
                <MyBankItem key={b.id} bank={b} onClick={onCreateOrEditBank || (() => {})} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
