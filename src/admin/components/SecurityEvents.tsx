import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { adminApi, formatTime } from '../adminApi';
import type {
  AdminSecurityEvent,
  AdminSecurityEventSummary,
  AdminSecurityEventTimeRange,
  SecurityEventSeverity,
} from '../adminTypes';
import { HoneypotBansPanel } from './HoneypotBansPanel';
import { SecurityEventAnalyticsStrip } from './security/SecurityEventAnalyticsStrip';
import { PageHeader } from './layout/PagePrimitives';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Input } from './ui/input';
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
const IGNORED_IPS_KEY = 'innerecho_admin_event_ignored_ips';
const HIDE_IGNORED_KEY = 'innerecho_admin_event_hide_ignored';

const EVENT_FILTERS: { value: string; label: string }[] = [
  { value: 'all', label: '全部事件' },
  { value: 'admin_new_source', label: '新管理来源' },
  { value: 'admin_auth_failure_burst', label: '登录失败突发' },
  { value: 'admin_read_burst', label: '敏感读取突发' },
  { value: 'honeypot_permanent_ban', label: '蜜罐永久封禁' },
  { value: 'honeypot_unban', label: '蜜罐解除封禁' },
  { value: 'interrogation_transcript_read', label: '审讯对话查阅' },
  { value: 'security_chain_reanchor', label: '审计链重锚' },
  { value: 'admin_auth_success', label: '管理登录成功' },
  { value: 'admin_auth_failure', label: '管理登录失败' },
  { value: 'admin_access_denied', label: '管理访问被拒' },
  { value: 'admin_probe', label: '管理路径探测' },
  { value: 'admin_mutation', label: '管理数据变更' },
  { value: 'admin_sensitive_read', label: '敏感管理读取' },
  { value: 'admin_audit_read', label: '安全审计读取' },
];

const SEVERITY_FILTERS: { value: string; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'critical', label: '严重' },
  { value: 'warning', label: '警告' },
  { value: 'info', label: '信息' },
];

const TIME_RANGE_FILTERS: { value: AdminSecurityEventTimeRange; label: string }[] = [
  { value: '24', label: '近 24 小时' },
  { value: '168', label: '近 7 天' },
  { value: '720', label: '近 30 天' },
  { value: 'all', label: '全部时间' },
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

function readIgnoredIps(): string[] {
  try {
    const raw = window.localStorage.getItem(IGNORED_IPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((v): v is string => typeof v === 'string' && v.trim() !== '').map((v) => v.trim()))].slice(0, 50);
  } catch {
    return [];
  }
}

function readHideIgnored(): boolean {
  try {
    const raw = window.localStorage.getItem(HIDE_IGNORED_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

function severityLabel(severity: SecurityEventSeverity): string {
  return severity === 'critical' ? '严重' : severity === 'warning' ? '警告' : '信息';
}

function severityVariant(severity: SecurityEventSeverity): 'destructive' | 'secondary' | 'outline' {
  if (severity === 'critical') return 'destructive';
  return 'secondary';
}

function buildFallbackSummary(events: AdminSecurityEvent[], total: number): AdminSecurityEventSummary {
  const severityCounts = { critical: 0, warning: 0, info: 0 };
  const ipMap = new Map<string, { count: number; criticalCount: number; warningCount: number; lastSeenAt: string }>();
  const typeMap = new Map<string, number>();

  for (const ev of events) {
    severityCounts[ev.severity] += 1;
    typeMap.set(ev.eventType, (typeMap.get(ev.eventType) ?? 0) + 1);
    const prev = ipMap.get(ev.ipAddress);
    ipMap.set(ev.ipAddress, {
      count: (prev?.count ?? 0) + 1,
      criticalCount: (prev?.criticalCount ?? 0) + (ev.severity === 'critical' ? 1 : 0),
      warningCount: (prev?.warningCount ?? 0) + (ev.severity === 'warning' ? 1 : 0),
      lastSeenAt: prev?.lastSeenAt ?? ev.createdAt,
    });
  }

  return {
    totalAll: total,
    hiddenCount: 0,
    severityCounts,
    topIps: [...ipMap.entries()]
      .map(([ipAddress, stats]) => ({ ipAddress, ...stats }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10),
    topEventTypes: [...typeMap.entries()]
      .map(([eventType, count]) => ({ eventType, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
  };
}

interface SecurityEventsProps {
  refreshTrigger: number;
}

export const SecurityEvents: React.FC<SecurityEventsProps> = ({ refreshTrigger }) => {
  const [activeTab, setActiveTab] = useState<'events' | 'honeypot'>('events');
  const [events, setEvents] = useState<AdminSecurityEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [chainValid, setChainValid] = useState(true);
  const [currentIp, setCurrentIp] = useState('');
  const [serverSummary, setServerSummary] = useState<AdminSecurityEventSummary | null>(null);

  const [eventType, setEventType] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [hours, setHours] = useState<AdminSecurityEventTimeRange>('all');
  const [selectedIp, setSelectedIp] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [ignoredIps, setIgnoredIps] = useState<string[]>(readIgnoredIps);
  const [hideIgnored, setHideIgnored] = useState<boolean>(readHideIgnored);
  const [showWhitelistBar, setShowWhitelistBar] = useState(false);
  const [newIgnoreIp, setNewIgnoreIp] = useState('');

  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [reanchoring, setReanchoring] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(0);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    try {
      window.localStorage.setItem(IGNORED_IPS_KEY, JSON.stringify(ignoredIps));
    } catch {
      // 忽略本地存储写入失败
    }
  }, [ignoredIps]);

  useEffect(() => {
    try {
      window.localStorage.setItem(HIDE_IGNORED_KEY, String(hideIgnored));
    } catch {
      // 忽略本地存储写入失败
    }
  }, [hideIgnored]);

  const effectiveExcludeIps = useMemo(
    () => (hideIgnored && ignoredIps.length > 0 ? ignoredIps : undefined),
    [hideIgnored, ignoredIps]
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await adminApi.listSecurityEvents({
        eventType: eventType === 'all' ? undefined : eventType,
        severity: severity === 'all' ? undefined : (severity as SecurityEventSeverity),
        ip: selectedIp || undefined,
        excludeIps: effectiveExcludeIps,
        search: debouncedSearch || undefined,
        hours: hours === 'all' ? undefined : hours,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      });
      setEvents(result.events);
      setTotal(result.total);
      setChainValid(result.chainValid);
      if (result.currentIp) setCurrentIp(result.currentIp);
      setServerSummary(result.summary ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : '安全事件加载失败');
    } finally {
      setLoading(false);
    }
  }, [eventType, severity, selectedIp, effectiveExcludeIps, debouncedSearch, hours, page]);

  useEffect(() => {
    void load();
  }, [load, refreshTrigger]);

  const summary = useMemo(
    () => serverSummary ?? buildFallbackSummary(events, total),
    [serverSummary, events, total]
  );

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

  const addIgnoredIp = (raw: string) => {
    const ip = raw.trim();
    if (!ip || ip.length > 64) return;
    if (ignoredIps.includes(ip)) return;
    setIgnoredIps((prev) => [...prev, ip].slice(0, 50));
    if (selectedIp === ip) setSelectedIp('');
    setHideIgnored(true);
    setPage(0);
    setNewIgnoreIp('');
  };

  const removeIgnoredIp = (ip: string) => {
    setIgnoredIps((prev) => prev.filter((item) => item !== ip));
    setPage(0);
  };

  const handleSelectIp = (ip: string) => {
    setSelectedIp((prev) => (prev === ip ? '' : ip));
    setPage(0);
  };

  const handleToggleSeverity = (value: SecurityEventSeverity) => {
    setSeverity((prev) => (prev === value ? 'all' : value));
    setPage(0);
  };

  const handleSelectEventType = (value: string) => {
    setEventType((prev) => (prev === value ? 'all' : value));
    setPage(0);
  };

  const resetFilters = () => {
    setEventType('all');
    setSeverity('all');
    setHours('all');
    setSelectedIp('');
    setSearchInput('');
    setDebouncedSearch('');
    setPage(0);
  };

  const hasActiveFilters =
    eventType !== 'all' ||
    severity !== 'all' ||
    hours !== 'all' ||
    selectedIp !== '' ||
    debouncedSearch !== '';

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="flex flex-col gap-4 w-full" aria-label="安全事件">
      <PageHeader
        title="安全审计链"
        description="管理端操作哈希链校验、来源排名计数与蜜罐封禁管控"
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

          {/* 计数概览与 Top IP / 事件类型排名 */}
          <SecurityEventAnalyticsStrip
            total={total}
            summary={summary}
            severity={severity}
            selectedIp={selectedIp}
            selectedEventType={eventType}
            currentIp={currentIp}
            ignoredIps={ignoredIps}
            eventLabels={EVENT_LABELS}
            onToggleSeverity={handleToggleSeverity}
            onSelectIp={handleSelectIp}
            onIgnoreIp={addIgnoredIp}
            onSelectEventType={handleSelectEventType}
          />

          {/* 筛选与展示过滤 IP 工具栏 */}
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="搜索 IP、路由、目标或 UA…"
                    aria-label="搜索安全事件"
                    className="h-8 w-[200px] sm:w-[220px] pl-8 pr-2.5 text-xs bg-background"
                  />
                </div>

                <Select value={eventType} onValueChange={(v) => { setEventType(v); setPage(0); }}>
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

                <Select value={severity} onValueChange={(v) => { setSeverity(v); setPage(0); }}>
                  <SelectTrigger size="sm" aria-label="严重度筛选" className="h-8 w-auto min-w-[116px] px-2.5 text-xs whitespace-nowrap bg-background shrink-0">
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

                <Select value={hours} onValueChange={(v) => { setHours(v as AdminSecurityEventTimeRange); setPage(0); }}>
                  <SelectTrigger size="sm" aria-label="时间范围" className="h-8 w-auto min-w-[126px] px-2.5 text-xs whitespace-nowrap bg-background shrink-0">
                    <span className="text-muted-foreground font-medium shrink-0">范围:</span>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIME_RANGE_FILTERS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value} className="text-xs">
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {currentIp && !ignoredIps.includes(currentIp) && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => addIgnoredIp(currentIp)}
                    className="h-8 px-2.5 text-xs gap-1.5 whitespace-nowrap"
                    title={`将当前访问 IP（${currentIp}）加入展示过滤`}
                  >
                    <EyeOff className="size-3.5" />
                    <span>过滤当前 IP</span>
                  </Button>
                )}

                <Button
                  type="button"
                  variant={hideIgnored && ignoredIps.length > 0 ? 'secondary' : 'outline'}
                  size="sm"
                  onClick={() => {
                    if (ignoredIps.length === 0) {
                      setShowWhitelistBar(true);
                    } else {
                      setHideIgnored((prev) => !prev);
                      setPage(0);
                    }
                  }}
                  className="h-8 px-2.5 text-xs gap-1.5 whitespace-nowrap"
                >
                  {hideIgnored && ignoredIps.length > 0 ? (
                    <EyeOff className="size-3.5" />
                  ) : (
                    <Eye className="size-3.5" />
                  )}
                  <span className="tabular-nums">
                    {ignoredIps.length === 0
                      ? '过滤 IP'
                      : hideIgnored
                        ? `已隐藏过滤 (${summary.hiddenCount})`
                        : `显示过滤 (${ignoredIps.length})`}
                  </span>
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowWhitelistBar((prev) => !prev)}
                  className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground whitespace-nowrap"
                >
                  管理列表
                </Button>
              </div>
            </div>

            {(selectedIp || hasActiveFilters) && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {selectedIp && (
                  <button
                    type="button"
                    onClick={() => { setSelectedIp(''); setPage(0); }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-border bg-muted/60 text-foreground font-mono hover:bg-muted cursor-pointer"
                  >
                    <span>IP: {selectedIp}</span>
                    <X className="size-3" />
                  </button>
                )}
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-muted-foreground hover:text-foreground underline underline-offset-2 cursor-pointer px-1"
                  >
                    重置筛选
                  </button>
                )}
              </div>
            )}

            {showWhitelistBar && (
              <div className="rounded-lg border border-border/70 bg-muted/25 p-3 flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    value={newIgnoreIp}
                    onChange={(e) => setNewIgnoreIp(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addIgnoredIp(newIgnoreIp);
                      }
                    }}
                    placeholder="输入要隐藏显示的 IP（如 173.254.203.206）"
                    aria-label="新增过滤 IP"
                    className="h-7 w-[260px] text-xs font-mono bg-background"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => addIgnoredIp(newIgnoreIp)}
                    disabled={!newIgnoreIp.trim()}
                    className="h-7 px-2.5 text-xs gap-1"
                  >
                    <Plus className="size-3" />
                    <span>添加</span>
                  </Button>
                  <span className="text-[11px] text-muted-foreground">
                    仅保存在当前浏览器，用于隐藏日常自查 IP；后端审计链仍照常全量记录
                  </span>
                </div>

                {ignoredIps.length === 0 ? (
                  <div className="text-[11px] text-muted-foreground">尚未添加过滤 IP</div>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ignoredIps.map((ip) => (
                      <span
                        key={ip}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-border bg-background text-[11px] font-mono text-foreground"
                      >
                        <span>{ip}</span>
                        {currentIp === ip && (
                          <span className="text-[10px] text-muted-foreground">(本机)</span>
                        )}
                        <button
                          type="button"
                          onClick={() => removeIgnoredIp(ip)}
                          aria-label={`移除过滤 IP ${ip}`}
                          className="text-muted-foreground hover:text-destructive cursor-pointer"
                        >
                          <X className="size-3" />
                        </button>
                      </span>
                    ))}
                    <button
                      type="button"
                      onClick={() => { setIgnoredIps([]); setPage(0); }}
                      className="text-[11px] text-muted-foreground hover:text-destructive ml-1 cursor-pointer"
                    >
                      清空全部
                    </button>
                  </div>
                )}
              </div>
            )}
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
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground text-xs gap-2">
                <span>当前筛选条件下暂无安全事件</span>
                {summary.hiddenCount > 0 && hideIgnored && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => { setHideIgnored(false); setPage(0); }}
                    className="h-7 text-xs"
                  >
                    显示已过滤的 {summary.hiddenCount} 条事件
                  </Button>
                )}
              </div>
            )}

            <div className="divide-y divide-border/60" aria-busy={loading}>
              {events.map((event) => {
                const isCrit = event.severity === 'critical';
                const isWarn = event.severity === 'warning';
                const isSelf = Boolean(currentIp) && event.ipAddress === currentIp;
                const isIgnored = ignoredIps.includes(event.ipAddress);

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

                      <div className="flex items-center gap-2.5 text-[11px] font-mono text-muted-foreground shrink-0 tabular-nums">
                        {isSelf && (
                          <Badge variant="outline" className="h-4 px-1 text-[10px] font-sans font-normal">
                            当前
                          </Badge>
                        )}
                        <span className="text-foreground">{event.ipAddress}</span>
                        <span>{formatTime(event.createdAt)}</span>
                      </div>
                    </summary>

                    <div className="px-4 pb-3 pt-2 bg-muted/20 border-t border-border/50 text-xs flex flex-col gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleSelectIp(event.ipAddress)}
                          className="h-6 px-2 text-[11px]"
                        >
                          {selectedIp === event.ipAddress ? '取消 IP 筛选' : '只看此 IP'}
                        </Button>
                        {isIgnored ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => removeIgnoredIp(event.ipAddress)}
                            className="h-6 px-2 text-[11px]"
                          >
                            移出过滤列表
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => addIgnoredIp(event.ipAddress)}
                            className="h-6 px-2 text-[11px] gap-1"
                          >
                            <EyeOff className="size-3" />
                            <span>过滤此 IP</span>
                          </Button>
                        )}
                      </div>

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
