import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, Copy, Loader2, Search, ShieldCheck, X } from 'lucide-react';
import { formatTime, interrogationApi } from '../../adminApi';
import type {
  AdminInterrogationSession,
  AdminInterrogationSessionDetail,
} from '../../adminTypes';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { adminNotify } from '../ui/adminNotify';
import { cn } from '../../lib/utils';

const STATUS_LABEL: Record<string, string> = {
  active: '审讯中',
  exhausted: '已问完',
  summarized: '已总结',
};

const STATUS_BADGE_CLASS: Record<string, string> = {
  active: 'bg-primary/10 text-primary border-primary/35',
  exhausted: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/35',
  summarized: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/35',
};

interface InterrogationSessionsPanelProps {
  sessions: AdminInterrogationSession[];
  initialSessionId?: string | null;
}

/**
 * 审讯室会话分栏阅卷器（复用卷宗的「左列表 + 右阅读」体验）。
 * 每次打开单场对话详情都会触发后端 security_events 查阅审计记录。
 */
export const InterrogationSessionsPanel: React.FC<InterrogationSessionsPanelProps> = ({
  sessions,
  initialSessionId = null,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'exhausted' | 'summarized'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(initialSessionId);
  const [detail, setDetail] = useState<AdminInterrogationSessionDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sessions.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (s.email || '').toLowerCase().includes(q) ||
        s.userId.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q)
      );
    });
  }, [sessions, search, statusFilter]);

  const openSession = useCallback(async (id: string) => {
    setSelectedId(id);
    setLoadingDetail(true);
    try {
      const res = await interrogationApi.getSession(id);
      if (res.success) {
        setDetail({ session: res.session, messages: res.messages });
      }
    } catch (err) {
      adminNotify.error(err instanceof Error ? err.message : '读取审讯对话失败');
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    if (initialSessionId) {
      void openSession(initialSessionId);
    }
  }, [initialSessionId, openSession]);

  const handleCopyId = async () => {
    if (!detail) return;
    try {
      await navigator.clipboard.writeText(detail.session.id);
      setCopiedId(true);
      adminNotify.info('已复制会话 ID');
      setTimeout(() => setCopiedId(false), 1600);
    } catch {
      adminNotify.error('复制失败，请手动选中复制');
    }
  };

  return (
    <div className="flex-1 min-h-[380px] rounded-lg border border-border/70 bg-background overflow-hidden flex flex-col lg:flex-row">
      {/* 左栏：紧凑会话队列 */}
      <aside
        className={cn(
          'w-full lg:w-72 xl:w-80 shrink-0 flex-col border-b lg:border-b-0 lg:border-r border-border/70 bg-muted/10 min-h-0',
          selectedId ? 'hidden lg:flex' : 'flex flex-1 lg:flex-none'
        )}
      >
        <div className="p-2.5 border-b border-border/60 space-y-2 shrink-0">
          <div className="relative">
            <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索邮箱、用户 ID 或会话 ID..."
              className="h-7.5 pl-8 pr-7 text-xs bg-background"
            />
            {search && (
              <button
                type="button"
                aria-label="清空搜索"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="size-3" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 overflow-x-auto">
            {[
              { key: 'all' as const, label: '全部' },
              { key: 'summarized' as const, label: '已总结' },
              { key: 'exhausted' as const, label: '已问完' },
              { key: 'active' as const, label: '审讯中' },
            ].map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setStatusFilter(opt.key)}
                className={cn(
                  'h-6 rounded px-2 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                  statusFilter === opt.key
                    ? 'bg-foreground text-background'
                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-border/50">
          {filtered.length === 0 ? (
            <div className="h-44 flex items-center justify-center text-xs text-muted-foreground px-4 text-center">
              暂无符合条件的审讯会话
            </div>
          ) : (
            filtered.map((s) => {
              const active = s.id === selectedId;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => void openSession(s.id)}
                  className={cn(
                    'w-full px-3 py-2.5 text-start transition-colors flex flex-col gap-1 cursor-pointer border-l-2',
                    active
                      ? 'bg-accent/70 border-l-primary'
                      : 'border-l-transparent hover:bg-muted/40'
                  )}
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <span className="text-xs font-medium text-foreground truncate">
                      {s.email || s.userId}
                    </span>
                    <Badge
                      variant="outline"
                      className={cn(
                        'text-[10px] px-1.5 py-0 h-4 shrink-0 font-normal',
                        STATUS_BADGE_CLASS[s.status] || 'text-muted-foreground'
                      )}
                    >
                      {STATUS_LABEL[s.status] || s.status}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground font-mono tabular-nums">
                    <span>
                      {s.turnCount} 轮{s.hasSummary ? ' · 含总结' : ''}
                    </span>
                    <span>{formatTime(s.createdAt).slice(5, 16)}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* 右栏：单场对话与 AI 总结阅读区 */}
      <section
        className={cn(
          'flex-1 min-w-0 min-h-0 flex-col bg-background',
          selectedId ? 'flex' : 'hidden lg:flex'
        )}
      >
        {!selectedId ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-1.5 text-xs text-muted-foreground p-6 text-center">
            <span>从左侧选择一场审讯会话以查阅完整对话与总结</span>
            <span className="text-[11px] text-muted-foreground/75 inline-flex items-center gap-1">
              <ShieldCheck className="size-3.5 text-emerald-500" />
              每次查阅会自动写入安全审计链
            </span>
          </div>
        ) : loadingDetail && !detail ? (
          <div className="flex-1 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-4 animate-spin text-primary" />
            <span>正在读取审讯对话...</span>
          </div>
        ) : detail ? (
          <>
            <header className="px-4 py-2.5 border-b border-border/60 bg-background shrink-0 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSelectedId(null);
                    setDetail(null);
                  }}
                  className="h-7 px-2 text-xs gap-1 lg:hidden"
                >
                  <ArrowLeft className="size-3.5" />
                  <span>返回</span>
                </Button>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-foreground truncate">
                      {detail.session.email || detail.session.userId}
                    </h3>
                    <button
                      type="button"
                      onClick={() => void handleCopyId()}
                      className="inline-flex items-center gap-1 rounded border border-border/70 bg-muted/30 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <span>#{detail.session.id.slice(-8)}</span>
                      {copiedId ? <Check className="size-2.5 text-emerald-500" /> : <Copy className="size-2.5" />}
                    </button>
                    <Badge
                      variant="outline"
                      className={cn(
                        'text-[10px] px-1.5 py-0 h-4.5 font-normal',
                        STATUS_BADGE_CLASS[detail.session.status] || 'text-muted-foreground'
                      )}
                    >
                      {STATUS_LABEL[detail.session.status] || detail.session.status}
                    </Badge>
                  </div>
                  <p className="font-mono text-[10px] text-muted-foreground tabular-nums mt-0.5">
                    {formatTime(detail.session.createdAt)} · 共 {detail.session.turnCount} 轮 / {detail.messages.length} 条消息
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-700 dark:text-emerald-300 shrink-0">
                <ShieldCheck className="size-3" />
                已记录查阅审计
              </span>
            </header>

            <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5 space-y-6">
              {/* 总结块 */}
              {detail.session.summary && (
                <section className="pl-4 border-l-2 border-l-emerald-500/80 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold text-foreground">审讯室 AI 总结</h4>
                    {detail.session.summaryGeneratedAt && (
                      <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                        {formatTime(detail.session.summaryGeneratedAt)}
                      </span>
                    )}
                  </div>
                  <p className="text-[13.5px] leading-7 text-foreground/90 whitespace-pre-wrap break-words">
                    {detail.session.summary}
                  </p>
                </section>
              )}

              {/* 对话记录 */}
              <section className="space-y-4">
                <h4 className="text-xs font-semibold text-foreground pb-2 border-b border-border/60">
                  完整审讯对话 ({detail.messages.length})
                </h4>
                {detail.messages.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4">该会话尚未产生对话消息。</p>
                ) : (
                  <div className="space-y-3.5">
                    {detail.messages.map((m) => {
                      const isAssistant = m.role === 'assistant';
                      return (
                        <div
                          key={m.id}
                          className={cn(
                            'rounded-lg px-4 py-3 border text-[13px] leading-relaxed space-y-1',
                            isAssistant
                              ? 'bg-muted/35 border-border/70 border-l-2 border-l-rose-500/75 mr-0 sm:mr-10'
                              : 'bg-background border-border/60 ml-0 sm:ml-10'
                          )}
                        >
                          <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-muted-foreground">
                            <span className={cn('font-semibold font-sans', isAssistant ? 'text-rose-600 dark:text-rose-400' : 'text-foreground')}>
                              {isAssistant ? '主审官' : '被审人'}
                            </span>
                            <span className="tabular-nums">{formatTime(m.createdAt)}</span>
                          </div>
                          <p className="text-foreground whitespace-pre-wrap break-words">
                            {m.content}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </>
        ) : null}
      </section>
    </div>
  );
};

export default InterrogationSessionsPanel;
