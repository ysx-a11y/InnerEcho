import React, { useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Loader2,
  ShieldAlert,
  X,
} from 'lucide-react';
import { formatTime, interrogationApi } from '../adminApi';
import { getQuestionnaireName } from '../adminUtils';
import type {
  AccountLineageSummary,
  AdminInterrogationSessionDetail,
  AdminUserDetails,
} from '../adminTypes';
import { DictBadge } from './ui/DictBadge';
import { AccountLineageCard } from './users/AccountLineageCard';
import { adminNotify } from './ui/adminNotify';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from './ui/dialog';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { cn } from '../lib/utils';

interface UserProfileModalProps {
  userId: string | null;
  userDetails: AdminUserDetails | null;
  loading: boolean;
  onClose: () => void;
  onZoomImage?: (url: string) => void;
  onOpenDossier?: (dossierId: string) => void;
  onLineageUpdated?: (updated: AccountLineageSummary) => void;
}

const DEPTH_LABELS: Record<string, string> = {
  deep: '深度回响',
  medium: '中度剖析',
  shallow: '浅度探索',
};

const RISK_LABELS: Record<string, string> = {
  normal: '正常',
  low: '低风险',
  medium: '中风险',
  high: '高风险',
  blocked: '已封禁',
};

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  userId,
  userDetails,
  loading,
  onClose,
  onZoomImage,
  onOpenDossier,
  onLineageUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<'profile' | 'lineage'>('profile');
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [sessionDetail, setSessionDetail] = useState<AdminInterrogationSessionDetail | null>(null);
  const [sessionLoading, setSessionLoading] = useState(false);

  const handleOpenInterrogation = async (sessionId: string) => {
    setSessionLoading(true);
    try {
      const res = await interrogationApi.getSession(sessionId);
      if (res.success) {
        setSessionDetail({ session: res.session, messages: res.messages });
      }
    } catch (err) {
      adminNotify.error(err instanceof Error ? err.message : '读取审讯对话失败');
    } finally {
      setSessionLoading(false);
    }
  };

  if (!userId) return null;

  const email = userDetails?.user.email || '';
  const lineage = userDetails?.lineage ?? null;
  const generations = userDetails?.lineageGenerations ?? [];

  const handleCopyEmail = async () => {
    if (!email) return;
    try {
      await navigator.clipboard.writeText(email);
      setCopiedEmail(true);
      adminNotify.info('已复制用户邮箱');
      setTimeout(() => setCopiedEmail(false), 1600);
    } catch {
      adminNotify.error('复制失败，请手动选中复制');
    }
  };

  const basic =
    userDetails?.basicInfo ||
    (userDetails?.dossiers[0]
      ? {
          nickname: userDetails.dossiers[0].nickname,
          occupation: userDetails.dossiers[0].occupation,
          personaTrait: userDetails.dossiers[0].personaTrait,
        }
      : null);

  const hasBasic = Boolean(basic && (basic.nickname || basic.occupation));
  const basicPhotos = basic
    ? basic.avatarUrls && basic.avatarUrls.length > 0
      ? basic.avatarUrls
      : basic.avatarUrl
        ? [basic.avatarUrl]
        : []
    : [];

  return (
    <Dialog open={Boolean(userId)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        hideCloseButton
        className="w-[calc(100%-1.5rem)] max-w-7xl h-[92svh] overflow-hidden flex flex-col p-0 gap-0 bg-background border-border text-foreground shadow-2xl"
      >
        <DialogDescription className="sr-only">
          查看用户基础档案、名下卷宗、多维贡献、关联设备与跨世代血缘风控配置。
        </DialogDescription>

        {/* 单行极简头部 */}
        <header className="px-4 sm:px-5 py-3 border-b border-border/70 bg-background shrink-0 flex items-center justify-between gap-3 min-w-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border/70 bg-muted/40 text-foreground text-xs font-semibold">
              {(email || 'U').slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <DialogTitle className="text-sm font-semibold tracking-tight text-foreground">
                  用户全维画像
                </DialogTitle>
                {email && (
                  <button
                    type="button"
                    onClick={() => void handleCopyEmail()}
                    title="点击复制邮箱"
                    className="inline-flex items-center gap-1 rounded border border-border/70 bg-muted/30 px-1.5 py-0.5 font-mono text-[11px] text-foreground hover:bg-muted/60 transition-colors cursor-pointer max-w-[260px]"
                  >
                    <span className="truncate">{email}</span>
                    {copiedEmail ? (
                      <Check className="size-2.5 text-emerald-500 shrink-0" />
                    ) : (
                      <Copy className="size-2.5 text-muted-foreground shrink-0" />
                    )}
                  </button>
                )}
              </div>
              <p className="font-mono text-[10px] text-muted-foreground truncate mt-0.5">
                {userId}
              </p>
            </div>
          </div>

          <Button
            variant="ghost"
            size="icon"
            className="size-7 text-muted-foreground hover:text-foreground shrink-0"
            onClick={onClose}
            aria-label="关闭"
          >
            <X className="size-4" />
          </Button>
        </header>

        {/* 单一整体滚动区：正文与右侧检查器同步滑动 */}
        <div className="flex-1 min-h-0 overflow-y-auto">
          {loading ? (
            <div className="h-72 flex flex-col items-center justify-center gap-2 text-muted-foreground">
              <Loader2 className="size-5 animate-spin text-primary" />
              <span className="text-xs">正在加载用户画像...</span>
            </div>
          ) : userDetails ? (
            <div className="flex flex-col lg:flex-row min-h-full">
              {/* 主内容列 */}
              <div className="flex-1 min-w-0 flex flex-col">
                {/* 吸顶下划线 Tabs */}
                <div className="sticky top-0 z-10 px-4 sm:px-6 pt-2 border-b border-border/60 bg-background/95 backdrop-blur-xs flex items-center justify-between gap-3">
                  <nav className="flex items-center gap-5 -mb-px overflow-x-auto" aria-label="用户画像视图">
                    <button
                      type="button"
                      onClick={() => setActiveTab('profile')}
                      className={cn(
                        'pb-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                        activeTab === 'profile'
                          ? 'border-foreground text-foreground'
                          : 'border-transparent text-muted-foreground hover:text-foreground'
                      )}
                    >
                      档案与贡献
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('lineage')}
                      className={cn(
                        'pb-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5',
                        activeTab === 'lineage'
                          ? 'border-foreground text-foreground'
                          : 'border-transparent text-muted-foreground hover:text-foreground'
                      )}
                    >
                      <span>血缘与风控</span>
                      {lineage && (
                        <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                          {lineage.totalGenerations}代
                        </span>
                      )}
                      {lineage?.isBlocked === 1 && (
                        <ShieldAlert className="size-3 text-destructive" />
                      )}
                    </button>
                  </nav>
                </div>

                <div className="px-4 sm:px-6 py-5 space-y-7 flex-1">
                  {activeTab === 'profile' ? (
                    <>
                      {/* 1. 基础档案与表里自白 */}
                      <section className="space-y-3">
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-border/60">
                          <h3 className="text-xs font-semibold text-foreground">
                            基础档案与表里自白
                          </h3>
                          <span className="text-[11px] text-muted-foreground">
                            {userDetails.basicInfo ? '已登记第一章' : '暂未登记基础资料'}
                          </span>
                        </div>

                        {hasBasic && basic ? (
                          <div className="space-y-4">
                            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-3 text-xs">
                              <div className="min-w-0">
                                <dt className="text-[11px] text-muted-foreground mb-0.5">自白昵称</dt>
                                <dd className="font-medium text-foreground truncate">{basic.nickname || '未填'}</dd>
                              </div>
                              <div className="min-w-0">
                                <dt className="text-[11px] text-muted-foreground mb-0.5">真实职业</dt>
                                <dd className="font-medium text-foreground truncate">{basic.occupation || '未填'}</dd>
                              </div>
                              <div className="min-w-0">
                                <dt className="text-[11px] text-muted-foreground mb-0.5">人前特质</dt>
                                <dd className="font-medium text-foreground truncate">
                                  {basic.personaTrait || (basic as { surfaceTrait?: string }).surfaceTrait || '未填'}
                                </dd>
                              </div>
                              <div className="min-w-0">
                                <dt className="text-[11px] text-muted-foreground mb-0.5">性别 / 年龄 / 情感</dt>
                                <dd className="text-foreground truncate">
                                  {basic.gender || '保密'} · {basic.age ? `${basic.age}岁` : '保密'} ·{' '}
                                  {basic.maritalStatus || ((basic as { hasBoyfriend?: boolean | string }).hasBoyfriend ? '有伴侣' : '单身')}
                                </dd>
                              </div>
                            </dl>

                            {(basic as { innerDesire?: string }).innerDesire && (
                              <blockquote className="pl-3.5 border-l-2 border-l-rose-500/75 space-y-1">
                                <span className="text-[11px] font-medium text-muted-foreground block">
                                  隐秘渴望自白
                                </span>
                                <p className="text-[13px] text-foreground/90 leading-relaxed whitespace-pre-wrap">
                                  {(basic as { innerDesire?: string }).innerDesire}
                                </p>
                              </blockquote>
                            )}

                            {basicPhotos.length > 0 && (
                              <div className="flex flex-wrap gap-2 pt-1">
                                {basicPhotos.map((url, idx) => (
                                  <button
                                    key={idx}
                                    type="button"
                                    onClick={() => onZoomImage?.(url)}
                                    className="size-14 rounded-md overflow-hidden border border-border/70 hover:ring-2 hover:ring-primary transition-all cursor-zoom-in shrink-0"
                                    title="点击放大查看照片"
                                  >
                                    <img
                                      src={url}
                                      alt={`自白照片 ${idx + 1}`}
                                      className="w-full h-full object-cover"
                                    />
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            该用户尚未登记基础昵称与职业信息。
                          </p>
                        )}
                      </section>

                      {/* 2. 名下测评卷宗 */}
                      <section className="space-y-1">
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-border/60">
                          <h3 className="text-xs font-semibold text-foreground">名下测评卷宗</h3>
                          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                            {userDetails.dossiers.length} 份
                          </span>
                        </div>

                        {userDetails.dossiers.length === 0 ? (
                          <p className="py-4 text-xs text-muted-foreground">
                            暂无卷宗记录，用户已完成注册但尚未参与测评。
                          </p>
                        ) : (
                          <ul className="divide-y divide-border/50">
                            {userDetails.dossiers.map((dos) => (
                              <li
                                key={dos.id}
                                className="py-3 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <div className="text-xs font-medium text-foreground truncate">
                                    {getQuestionnaireName(dos, userDetails.bankNames)}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                                    <span className="font-mono tabular-nums">
                                      {formatTime(dos.createdAt).slice(0, 16)}
                                    </span>
                                    <span>·</span>
                                    <span>{DEPTH_LABELS[dos.depthRating] || dos.depthRating || '中度'}</span>
                                    {dos.selectedShadowTags && dos.selectedShadowTags.length > 0 && (
                                      <>
                                        <span>·</span>
                                        <span className="truncate max-w-[240px]">
                                          {dos.selectedShadowTags.join('、')}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>
                                {onOpenDossier && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => onOpenDossier(dos.id)}
                                    className="h-7 text-xs px-2.5 gap-1 shrink-0"
                                  >
                                    <span>查阅卷宗</span>
                                    <ArrowUpRight className="size-3" />
                                  </Button>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                      </section>

                      {/* 3. 审讯室会话与直觉二选一记录 */}
                      {((userDetails.interrogationSessions?.length ?? 0) > 0 ||
                        (userDetails.gameRecords?.length ?? 0) > 0) && (
                        <section className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-border/60">
                          <div className="space-y-2">
                            <div className="flex items-center justify-between text-xs">
                              <h3 className="font-semibold text-foreground">审讯室记录</h3>
                              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                                {userDetails.interrogationSessions?.length ?? 0} 场
                              </span>
                            </div>
                            {!userDetails.interrogationSessions?.length ? (
                              <p className="text-xs text-muted-foreground">暂无审讯记录</p>
                            ) : (
                              <ul className="divide-y divide-border/50">
                                {userDetails.interrogationSessions.map((s) => (
                                  <li key={s.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                                    <div className="min-w-0 space-y-0.5">
                                      <div className="font-mono text-[11px] text-foreground tabular-nums">
                                        {s.turnCount} 轮 · {s.hasSummary ? '含总结' : s.status}
                                      </div>
                                      <div className="font-mono text-[10px] text-muted-foreground tabular-nums">
                                        {formatTime(s.createdAt).slice(0, 16)}
                                      </div>
                                    </div>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      disabled={sessionLoading}
                                      onClick={() => void handleOpenInterrogation(s.id)}
                                      className="h-6.5 text-[11px] px-2 gap-1 shrink-0"
                                    >
                                      <span>查阅对话</span>
                                      <ArrowUpRight className="size-3" />
                                    </Button>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>

                          <div className="space-y-2">
                            <div className="flex items-center justify-between text-xs">
                              <h3 className="font-semibold text-foreground">直觉二选一记录</h3>
                              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                                {userDetails.gameRecords?.length ?? 0} 局
                              </span>
                            </div>
                            {!userDetails.gameRecords?.length ? (
                              <p className="text-xs text-muted-foreground">暂无完赛记录</p>
                            ) : (
                              <ul className="divide-y divide-border/50">
                                {userDetails.gameRecords.map((g) => (
                                  <li key={g.id} className="py-2 text-xs space-y-0.5">
                                    <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                                      <span className="text-foreground">均 {(g.avgElapsedMs / 1000).toFixed(2)}s · 越界 {g.rightCount}</span>
                                      <span className="text-muted-foreground text-[10px]">{formatTime(g.createdAt).slice(5, 16)}</span>
                                    </div>
                                    <p className="text-[11px] text-muted-foreground line-clamp-1">{g.verdict}</p>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </section>
                      )}

                      {/* 4. 多维贡献（三栏细线列表，零嵌套卡片） */}
                      <section className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-1 border-t border-border/60">
                        <div className="space-y-2 pt-4">
                          <div className="flex items-center justify-between text-xs">
                            <h3 className="font-semibold text-foreground">自建题库</h3>
                            <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                              {userDetails.banks?.length ?? 0}
                            </span>
                          </div>
                          {!userDetails.banks || userDetails.banks.length === 0 ? (
                            <p className="text-xs text-muted-foreground">无自建题库</p>
                          ) : (
                            <ul className="divide-y divide-border/50">
                              {userDetails.banks.map((b) => (
                                <li key={b.id} className="py-2 text-xs space-y-0.5">
                                  <div className="font-medium text-foreground truncate">{b.title}</div>
                                  <div className="font-mono text-[10px] text-muted-foreground flex justify-between tabular-nums">
                                    <span>{b.questionCount} 题</span>
                                    <span>{b.auditStatus}</span>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        <div className="space-y-2 pt-4">
                          <div className="flex items-center justify-between text-xs">
                            <h3 className="font-semibold text-foreground">接取任务</h3>
                            <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                              {userDetails.tasks?.length ?? 0}
                            </span>
                          </div>
                          {!userDetails.tasks || userDetails.tasks.length === 0 ? (
                            <p className="text-xs text-muted-foreground">无接取任务</p>
                          ) : (
                            <ul className="divide-y divide-border/50">
                              {userDetails.tasks.map((t) => (
                                <li key={t.id} className="py-2 text-xs space-y-0.5">
                                  <div className="font-mono text-foreground truncate">{t.taskId}</div>
                                  <div className="text-[10px] text-muted-foreground flex items-center justify-between">
                                    <DictBadge dictCode="task_progress_status" value={t.status} size="xs" />
                                    <span className="font-mono tabular-nums">
                                      {formatTime(t.acceptedAt).slice(5, 16)}
                                    </span>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        <div className="space-y-2 pt-4">
                          <div className="flex items-center justify-between text-xs">
                            <h3 className="font-semibold text-foreground">深夜回响</h3>
                            <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                              {userDetails.echoes?.length ?? 0}
                            </span>
                          </div>
                          {!userDetails.echoes || userDetails.echoes.length === 0 ? (
                            <p className="text-xs text-muted-foreground">未投掷回响</p>
                          ) : (
                            <ul className="divide-y divide-border/50">
                              {userDetails.echoes.map((e) => (
                                <li key={e.id} className="py-2 text-xs space-y-0.5">
                                  <div className="text-foreground leading-relaxed line-clamp-2">
                                    “{e.shadowDesire}”
                                  </div>
                                  <div className="text-[10px] text-muted-foreground flex justify-between font-mono tabular-nums">
                                    <span className="truncate">#{e.shadowTag}</span>
                                    <span>{e.echoCount} 共鸣</span>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </section>
                    </>
                  ) : (
                    <AccountLineageCard
                      currentUserId={userId}
                      lineage={lineage}
                      generations={generations}
                      onLineageUpdated={onLineageUpdated}
                    />
                  )}
                </div>
              </div>

              {/* 右侧检查器 Inspector：随主区滑动时固定在右侧视口 */}
              <aside className="w-full lg:w-[288px] shrink-0 border-t lg:border-t-0 lg:border-l border-border/60 bg-muted/15 divide-y divide-border/60 flex flex-col lg:sticky lg:top-0 lg:self-start">
                <section className="p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      账号概览
                    </h3>
                    <DictBadge
                      dictCode="user_account_status"
                      value={
                        userDetails.user.accountStatus ||
                        (userDetails.user.deletedAt ? 'deleted' : 'active')
                      }
                      size="xs"
                    />
                  </div>
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-xs">
                    <div>
                      <dt className="text-[10px] text-muted-foreground">注册代次</dt>
                      <dd className="font-mono font-medium tabular-nums text-foreground">
                        第 {userDetails.user.generation} 代
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-muted-foreground">血缘风控</dt>
                      <dd className="font-medium text-foreground">
                        {lineage
                          ? lineage.isBlocked === 1
                            ? '已硬封禁'
                            : RISK_LABELS[lineage.riskLevel] || lineage.riskLevel
                          : '无记录'}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-[10px] text-muted-foreground">注册时间</dt>
                      <dd className="font-mono text-[11px] tabular-nums text-foreground">
                        {formatTime(userDetails.user.createdAt)}
                      </dd>
                    </div>
                    {userDetails.user.deletedAt && (
                      <div className="col-span-2">
                        <dt className="text-[10px] text-destructive">注销时间</dt>
                        <dd className="font-mono text-[11px] tabular-nums text-destructive">
                          {formatTime(userDetails.user.deletedAt)}
                        </dd>
                      </div>
                    )}
                  </dl>
                  {activeTab !== 'lineage' && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full h-7.5 text-xs"
                      onClick={() => setActiveTab('lineage')}
                    >
                      管理血缘与风控
                    </Button>
                  )}
                </section>

                <section className="p-4 space-y-3">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    贡献统计
                  </h3>
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-xs">
                    <div>
                      <dt className="text-[10px] text-muted-foreground">测评卷宗</dt>
                      <dd className="font-mono font-semibold tabular-nums text-foreground">
                        {userDetails.dossiers.length}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-muted-foreground">自建题库</dt>
                      <dd className="font-mono font-semibold tabular-nums text-foreground">
                        {userDetails.banks?.length ?? 0}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-muted-foreground">接取任务</dt>
                      <dd className="font-mono font-semibold tabular-nums text-foreground">
                        {userDetails.tasks?.length ?? 0}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-muted-foreground">深夜回响</dt>
                      <dd className="font-mono font-semibold tabular-nums text-foreground">
                        {userDetails.echoes?.length ?? 0}
                      </dd>
                    </div>
                  </dl>
                </section>

                <section className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      关联设备
                    </h3>
                    <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                      {userDetails.devices.length} 台
                    </span>
                  </div>
                  {userDetails.devices.length === 0 ? (
                    <p className="text-[11px] text-muted-foreground">暂无设备指纹记录</p>
                  ) : (
                    <ul className="divide-y divide-border/50">
                      {userDetails.devices.map((d, i) => (
                        <li key={i} className="py-1.5 flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono text-foreground truncate">{d.deviceId}</span>
                          <span className="font-mono text-[10px] text-muted-foreground shrink-0 tabular-nums">
                            {formatTime(d.lastLoginAt).slice(0, 10)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </aside>
            </div>
          ) : null}
        </div>
      </DialogContent>

      {/* 单场审讯对话查阅弹窗（受审计日志记录） */}
      {sessionDetail && (
        <Dialog open={Boolean(sessionDetail)} onOpenChange={(open) => !open && setSessionDetail(null)}>
          <DialogContent layer="critical" className="w-[calc(100%-1.5rem)] max-w-2xl max-h-[85svh] overflow-hidden flex flex-col p-0 gap-0">
            <div className="px-5 py-3.5 pe-14 border-b border-border/70 shrink-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <DialogTitle className="text-sm font-semibold text-foreground">审讯对话详情</DialogTitle>
                <Badge variant="outline" className="text-[10px] font-normal px-1.5 py-0 h-4.5 border-emerald-500/35 text-emerald-700 dark:text-emerald-300">
                  已记录查阅审计
                </Badge>
              </div>
              <DialogDescription className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {sessionDetail.session.email || sessionDetail.session.userId} · {sessionDetail.session.turnCount} 轮 · {formatTime(sessionDetail.session.createdAt)}
              </DialogDescription>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {sessionDetail.session.summary && (
                <div className="pl-3.5 border-l-2 border-l-emerald-500/80 space-y-1">
                  <div className="text-[11px] font-semibold text-foreground">AI 总结</div>
                  <p className="text-xs leading-6 text-foreground/90 whitespace-pre-wrap">{sessionDetail.session.summary}</p>
                </div>
              )}
              <div className="space-y-2.5">
                {sessionDetail.messages.map((m) => (
                  <div
                    key={m.id}
                    className={cn(
                      'rounded-md border px-3 py-2 text-xs leading-relaxed space-y-0.5',
                      m.role === 'assistant'
                        ? 'bg-muted/35 border-border/70 border-l-2 border-l-rose-500/75 mr-6'
                        : 'bg-background border-border/60 ml-6'
                    )}
                  >
                    <div className="flex items-center justify-between text-[10px] text-muted-foreground font-mono">
                      <span className="font-sans font-medium">{m.role === 'assistant' ? '主审官' : '被审人'}</span>
                      <span>{formatTime(m.createdAt)}</span>
                    </div>
                    <p className="text-foreground whitespace-pre-wrap break-words">{m.content}</p>
                  </div>
                ))}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </Dialog>
  );
};
export default UserProfileModal;
