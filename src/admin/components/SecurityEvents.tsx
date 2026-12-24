import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { adminApi, formatTime } from '../adminApi';
import type { AdminSecurityEvent, SecurityEventSeverity } from '../adminTypes';
import { HoneypotBansPanel } from './HoneypotBansPanel';
import { PageHeader } from './layout/PagePrimitives';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { adminNotify } from './ui/adminNotify';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select';
import { cn } from '../lib/utils';

const PAGE_SIZE = 30;

const EVENT_FILTERS: { value: string; label: string }[] = [
  { value: 'all', label: '全部事件' },
  { value: 'admin_new_source', label: '新管理来源' },
  { value: 'admin_auth_failure_burst', label: '登录失败突发' },
  { value: 'admin_read_burst', label: '敏感读取突发' },
  { value: 'honeypot_permanent_ban', label: '蜜罐永久封禁' },
  { value: 'honeypot_unban', label: '蜜罐解除封禁' },
  { value: 'interrogation_transcript_read', label: '审讯对话查阅' },
  { value: 'security_chain_reanchor', label: '审计链重锚' },
];

const SEVERITY_FILTERS: { value: string; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'critical', label: '严重' },
  { value: 'warning', label: '警告' },
  { value: 'info', label: '信息' },
];

const EVENT_LABELS: Record<string, string> = {
  admin_auth_success: '管理登录成功',
  admin_auth_failure: '管理登录失败',
  admin_access_denied: '管理访问被拒',
  admin_probe: '管理路径探测',
  admin_mutation: '管理数据变更',
  admin_sensitive_read: '敏感管理读取',
  admin_audit_read: '安全审计读取',
  admin_new_source: '新管理来源',
  admin_auth_failure_burst: '登录失败突发',
  admin_read_burst: '敏感读取突发',
  honeypot_permanent_ban: '蜜罐永久封禁',
  honeypot_unban: '蜜罐解除封禁',
  interrogation_transcript_read: '审讯对话查阅',
  security_chain_reanchor: '审计链重锚',
};

function severityLabel(severity: SecurityEventSeverity): string {
  return severity === 'critical' ? '严重' : severity === 'warning' ? '警告' : '信息';
}

function severityVariant(severity: SecurityEventSeverity): 'destructive' | 'secondary' | 'outline' {
  if (severity === 'critical') return 'destructive';
  return 'secondary';
}

interface SecurityEventsProps {
  refreshTrigger: number;
}

export const SecurityEvents: React.FC<SecurityEventsProps> = ({ refreshTrigger }) => {
  const [activeTab, setActiveTab] = useState<'events' | 'honeypot'>('events');
  const [events, setEvents] = useState<AdminSecurityEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [chainValid, setChainValid] = useState(true);
  const [eventType, setEventType] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [reanchoring, setReanchoring] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await adminApi.listSecurityEvents({
        eventType: eventType === 'all' ? undefined : eventType,
        severity: severity === 'all' ? undefined : (severity as SecurityEventSeverity),
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      });
      setEvents(result.events);
      setTotal(result.total);
      setChainValid(result.chainValid);
    } catch (err) {
      setError(err instanceof Error ? err.message : '安全事件加载失败');
    } finally {
      setLoading(false);
    }
  }, [eventType, severity, page]);

  useEffect(() => {
    void load();
  }, [load, refreshTrigger]);

  const handleReanchor = async () => {
    setReanchoring(true);
    try {
      const res = await adminApi.reanchorSecurityEvents();
      if (res.success && res.chainValid) {
        setChainValid(true);
        adminNotify.success('审计链哈希边界重锚成功，链条已验证为完整');
        void load();
      } else {
        adminNotify.error('重锚后哈希校验仍不匹配，请检查底层日志');
      }
    } catch (err) {
      adminNotify.error(err instanceof Error ? err.message : '重锚操作失败');
    } finally {
      setReanchoring(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const severityCounts = useMemo(
    () => ({
      critical: events.filter((event) => event.severity === 'critical').length,
      warning: events.filter((event) => event.severity === 'warning').length,
      info: events.filter((event) => event.severity === 'info').length,
    }),
    [events]
  );

  const changeEventType = (value: string) => {
    setEventType(value);
    setPage(0);
  };
  const changeSeverity = (value: string) => {
    setSeverity(value);
    setPage(0);
  };

  return (
    <div className="flex flex-col gap-4 w-full" aria-label="安全事件">
      <PageHeader
        title="安全审计链"
        description="管理端操作哈希链校验、异常事件流与蜜罐封禁管控"
        meta={
          <Badge
            variant={chainValid ? 'outline' : 'destructive'}
            className="flex items-center gap-1 h-5 px-2 font-normal text-[10px]"
          >
            {chainValid ? (
              <CheckCircle2 className="size-3 text-emerald-500" />
            ) : (
              <AlertTriangle className="size-3" />
            )}
            <span>{chainValid ? '审计链完整' : '审计链异常'}</span>
          </Badge>
        }
      />

      {/* 下划线子视图切换 */}
      <div
        role="tablist"
        aria-label="安全视图"
        className="flex items-center gap-5 border-b border-border/60 overflow-x-auto"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'events'}
          onClick={() => setActiveTab('events')}
          className={cn(
            'pb-2 text-xs font-medium border-b-2 -mb-px transition-colors whitespace-nowrap shrink-0 cursor-pointer',
            activeTab === 'events'
              ? 'border-foreground text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          )}
        >
          安全事件流
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'honeypot'}
          onClick={() => setActiveTab('honeypot')}
          className={cn(
            'pb-2 text-xs font-medium border-b-2 -mb-px transition-colors whitespace-nowrap shrink-0 cursor-pointer',
            activeTab === 'honeypot'
              ? 'border-foreground text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          )}
        >
          蜜罐封禁
        </button>
      </div>

      {activeTab === 'honeypot' ? (
        <HoneypotBansPanel refreshTrigger={refreshTrigger} />
      ) : (
        <>
          {/* 审计链异常告警栏 */}
          {!chainValid && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-md border border-destructive/30 bg-destructive/10 text-destructive text-xs"
            >
              <div className="flex items-center gap-2">
                <AlertOctagon className="size-3.5 shrink-0" />
                <strong className="font-semibold">审计链校验失败</strong>
                <span className="text-[11px] text-destructive/80 hidden sm:inline">
                  当前保留区间可能被修改或删除。请保留数据库与日志现场，并立即检查服务器访问记录。
                </span>
              </div>
              <Button
                variant="destructive"
                size="sm"
                disabled={reanchoring}
                onClick={handleReanchor}
                className="h-6 text-[11px] px-2.5 gap-1 shrink-0"
              >
                <ShieldCheck className="size-3" />
                <span>{reanchoring ? '重锚中…' : '一键重校重锚'}</span>
              </Button>
            </div>
          )}

          {/* 过滤工具栏 */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Select value={eventType} onValueChange={changeEventType}>
                <SelectTrigger size="sm" aria-label="事件筛选" className="h-8 w-auto min-w-[146px] px-2.5 text-xs whitespace-nowrap bg-background shrink-0">
                  <span className="text-muted-foreground font-medium shrink-0">事件:</span>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EVENT_FILTERS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value} className="text-xs">
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={severity} onValueChange={changeSeverity}>
                <SelectTrigger size="sm" aria-label="严重度筛选" className="h-8 w-auto min-w-[122px] px-2.5 text-xs whitespace-nowrap bg-background shrink-0">
                  <span className="text-muted-foreground font-medium shrink-0">严重度:</span>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SEVERITY_FILTERS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value} className="text-xs">
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="hidden sm:flex items-center gap-2 text-[11px] font-mono tabular-nums text-muted-foreground" aria-label="当前页严重度统计">
              <span>严重 <strong className="text-destructive font-medium">{severityCounts.critical}</strong></span>
              <span className="text-border">|</span>
              <span>警告 <strong className="text-amber-600 dark:text-amber-400 font-medium">{severityCounts.warning}</strong></span>
              <span className="text-border">|</span>
              <span>信息 <strong className="text-foreground font-medium">{severityCounts.info}</strong></span>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-center justify-between p-2.5 rounded-md border border-destructive/30 bg-destructive/10 text-destructive text-xs"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="size-3.5 shrink-0" />
                <span>{error}</span>
              </div>
              <Button variant="outline" size="sm" onClick={() => void load()} className="h-6 text-xs px-2">
                重试
              </Button>
            </div>
          )}

          {/* 单层事件流容器 */}
          <div className="rounded-lg border border-border/70 bg-card/40 overflow-hidden">
            {loading && events.length === 0 && (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground gap-2 text-xs">
                <RefreshCw className="size-4 animate-spin text-primary" />
                <span>正在读取安全事件…</span>
              </div>
            )}

            {!loading && !error && events.length === 0 && (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground text-xs">
                当前筛选条件下暂无安全事件
              </div>
            )}

            <div className="divide-y divide-border/60" aria-busy={loading}>
              {events.map((event) => {
                const isCrit = event.severity === 'critical';
                const isWarn = event.severity === 'warning';
                return (
                  <details
                    key={event.id}
                    className={cn(
                      'group transition-colors hover:bg-muted/35 border-l-2',
                      isCrit
                        ? 'border-l-destructive'
                        : isWarn
                          ? 'border-l-amber-500'
                          : 'border-l-transparent'
                    )}
                  >
                    <summary className="flex items-center justify-between gap-3 px-3.5 py-2.5 cursor-pointer select-none list-none text-xs">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ChevronRight className="size-3 text-muted-foreground group-open:rotate-90 transition-transform shrink-0" />
                        <Badge
                          variant={severityVariant(event.severity)}
                          className={cn(
                            'text-[10px] px-1.5 py-0 h-4.5 shrink-0 font-normal',
                            isWarn && 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/35'
                          )}
                        >
                          {severityLabel(event.severity)}
                        </Badge>
                        <strong className="text-xs font-medium text-foreground truncate">
                          {EVENT_LABELS[event.eventType] ?? event.eventType}
                        </strong>
                        <span className="text-[11px] text-muted-foreground font-mono hidden md:inline truncate">
                          {event.method} {event.route} · HTTP {event.statusCode}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 text-[11px] font-mono text-muted-foreground shrink-0 tabular-nums">
                        <span className="text-foreground">{event.ipAddress}</span>
                        <span>{formatTime(event.createdAt)}</span>
                      </div>
                    </summary>

                    <div className="px-4 pb-3 pt-2 bg-muted/20 border-t border-border/50 text-xs">
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-muted-foreground">
                        <div>
                          <span className="text-muted-foreground/75 block text-[10px] mb-0.5">请求 ID</span>
                          <code className="text-foreground font-mono text-[11px] break-all">{event.requestId}</code>
                        </div>
                        <div>
                          <span className="text-muted-foreground/75 block text-[10px] mb-0.5">事件序号</span>
                          <span className="text-foreground font-mono font-medium tabular-nums">#{event.sequence}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground/75 block text-[10px] mb-0.5">目标</span>
                          <span className="text-foreground">{[event.targetType, event.targetId].filter(Boolean).join(' / ') || '—'}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground/75 block text-[10px] mb-0.5">响应字节</span>
                          <span className="text-foreground font-mono tabular-nums">{event.responseBytes ?? '—'}</span>
                        </div>
                        <div className="sm:col-span-2">
                          <span className="text-muted-foreground/75 block text-[10px] mb-0.5">User-Agent</span>
                          <span className="text-foreground truncate block font-mono text-[11px]">{event.userAgent || '—'}</span>
                        </div>
                        <div className="sm:col-span-2">
                          <span className="text-muted-foreground/75 block text-[10px] mb-0.5">附加元数据</span>
                          <pre className="text-foreground font-mono text-[11px] bg-muted/50 p-2 rounded-md overflow-x-auto">
                            <code>{JSON.stringify(event.metadata)}</code>
                          </pre>
                        </div>
                      </div>
                    </div>
                  </details>
                );
              })}
            </div>

            <div className="flex items-center justify-between px-3.5 py-2 border-t border-border/60 bg-background/70 text-xs text-muted-foreground">
              <span className="tabular-nums">共 {total} 条 · 第 {page + 1} / {totalPages} 页</span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((value) => Math.max(0, value - 1))}
                  disabled={page === 0 || loading}
                  aria-label="上一页"
                  className="h-7 px-2"
                >
                  <ChevronLeft className="size-3.5" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((value) => Math.min(totalPages - 1, value + 1))}
                  disabled={page >= totalPages - 1 || loading}
                  aria-label="下一页"
                  className="h-7 px-2"
                >
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
