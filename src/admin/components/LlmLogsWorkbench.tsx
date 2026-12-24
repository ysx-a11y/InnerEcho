import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  Loader2,
  RefreshCw,
  Search,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { formatDuration, formatTime, llmLogsApi } from '../adminApi';
import type {
  AdminLlmCallLogContract,
  AdminLlmLogSummaryContract,
  LlmLogScene,
  LlmLogStatus,
} from '../adminTypes';
import { cn } from '../lib/utils';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { Input } from './ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './ui/table';
import { AdminConfirmDialog } from './ui/AdminConfirmDialog';
import { adminNotify } from './ui/adminNotify';

const PAGE_SIZE = 30;

const SCENE_LABELS: Record<LlmLogScene, string> = {
  dossier_analyze: '卷宗分析',
  dossier_reanalyze: '卷宗重评',
  interrogation_chat: '审讯室对话',
  interrogation_summary: '审讯室总结',
  prompt_playground: '提示词沙盒',
};

const ERROR_CODE_LABELS: Record<string, string> = {
  missing_api_key: '缺少 API Key',
  host_not_allowed: '域名不在白名单',
  http_error: '上游 HTTP 报错',
  timeout: '请求超时',
  network_error: '网络异常',
  empty_content: '返回空内容',
  invalid_json: 'JSON 解析失败',
  structured_refusal: '模型拒答',
  degenerate_output: '退化/异常结果',
  response_format_unsupported: '不支持 JSON 模式',
  low_credibility: '可信度拦截',
  unknown: '未知错误',
};

const STATUS_META: Record<
  LlmLogStatus,
  { label: string; badgeClass: string; icon: React.ComponentType<{ className?: string }> }
> = {
  success: {
    label: '成功',
    badgeClass: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    icon: CheckCircle2,
  },
  error: {
    label: '失败',
    badgeClass: 'border-destructive/40 bg-destructive/10 text-destructive',
    icon: AlertCircle,
  },
  fallback: {
    label: '降级兜底',
    badgeClass: 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400',
    icon: AlertTriangle,
  },
  retry: {
    label: '重试',
    badgeClass: 'border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400',
    icon: RefreshCw,
  },
};

const TIME_WINDOWS: { value: '24' | '168' | '720' | 'all'; label: string }[] = [
  { value: '24', label: '近 24 小时' },
  { value: '168', label: '近 7 天' },
  { value: '720', label: '近 30 天' },
  { value: 'all', label: '全部' },
];

interface LlmLogsWorkbenchProps {
  refreshTrigger?: number;
}

export const LlmLogsWorkbench: React.FC<LlmLogsWorkbenchProps> = ({ refreshTrigger }) => {
  const [items, setItems] = useState<AdminLlmCallLogContract[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<AdminLlmLogSummaryContract>({
    total: 0,
    success: 0,
    error: 0,
    fallback: 0,
    retry: 0,
    avgDurationMs: 0,
    totalTokens: 0,
    lastErrorAt: null,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [scene, setScene] = useState<LlmLogScene | 'all'>('all');
  const [status, setStatus] = useState<LlmLogStatus | 'all'>('all');
  const [hours, setHours] = useState<'24' | '168' | '720' | 'all'>('168');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);

  const [selectedLog, setSelectedLog] = useState<AdminLlmCallLogContract | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [pruneOpen, setPruneOpen] = useState(false);
  const [pruning, setPruning] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await llmLogsApi.list({
        scene,
        status,
        hours,
        search: search.trim() || undefined,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      });
      setItems(res.items);
      setTotal(res.total);
      setSummary(res.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载 LLM 调用日志失败');
    } finally {
      setLoading(false);
    }
  }, [scene, status, hours, search, page]);

  useEffect(() => {
    void load();
  }, [load, refreshTrigger]);

  const handleCopy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(label);
      adminNotify.info(`已复制 ${label}`);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      adminNotify.error('复制失败，请手动选中复制');
    }
  };

  const handlePrune = async () => {
    setPruning(true);
    try {
      const res = await llmLogsApi.prune(30);
      adminNotify.success(`已清理 ${res.deleted} 条 30 天前的 LLM 日志`);
      setPruneOpen(false);
      setPage(0);
      await load();
    } catch (err) {
      adminNotify.error(err instanceof Error ? err.message : '清理日志失败');
    } finally {
      setPruning(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const terminalTotal = summary.success + summary.error;
  const successRate =
    terminalTotal > 0 ? Math.round((summary.success / terminalTotal) * 100) : null;

  return (
    <div className="flex flex-col gap-3 w-full" aria-label="LLM 调用日志">
      {/* 1. 顶部 KPI 概览 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <Card className="shadow-xs border-border/80">
          <CardContent className="p-3.5">
            <span className="text-[11px] text-muted-foreground block">调用事件总数</span>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <strong className="text-xl font-bold font-mono text-foreground">
                {summary.total.toLocaleString()}
              </strong>
              <span className="text-[11px] text-muted-foreground">
                {successRate !== null ? `成功率 ${successRate}%` : '暂无终态请求'}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card
          className={cn(
            'shadow-xs border-border/80 cursor-pointer transition-colors hover:border-destructive/50',
            status === 'error' && 'ring-1 ring-destructive/50 border-destructive/60'
          )}
          onClick={() => {
            setStatus(status === 'error' ? 'all' : 'error');
            setPage(0);
          }}
        >
          <CardContent className="p-3.5">
            <span className="text-[11px] text-muted-foreground block">失败报错（点击筛选）</span>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <strong
                className={cn(
                  'text-xl font-bold font-mono',
                  summary.error > 0 ? 'text-destructive' : 'text-foreground'
                )}
              >
                {summary.error.toLocaleString()}
              </strong>
              <span className="text-[10px] font-mono text-muted-foreground truncate">
                {summary.lastErrorAt ? `最近 ${formatTime(summary.lastErrorAt).slice(5, 16)}` : '无报错'}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card
          className={cn(
            'shadow-xs border-border/80 cursor-pointer transition-colors hover:border-amber-500/50',
            status === 'fallback' && 'ring-1 ring-amber-500/50 border-amber-500/60'
          )}
          onClick={() => {
            setStatus(status === 'fallback' ? 'all' : 'fallback');
            setPage(0);
          }}
        >
          <CardContent className="p-3.5">
            <span className="text-[11px] text-muted-foreground block">降级兜底 / 重试</span>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <strong
                className={cn(
                  'text-xl font-bold font-mono',
                  summary.fallback > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-foreground'
                )}
              >
                {summary.fallback.toLocaleString()}
              </strong>
              <span className="text-[11px] font-mono text-muted-foreground">
                重试 {summary.retry}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-xs border-border/80">
          <CardContent className="p-3.5">
            <span className="text-[11px] text-muted-foreground block">平均耗时 / Token</span>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <strong className="text-xl font-bold font-mono text-foreground">
                {summary.avgDurationMs > 0 ? formatDuration(summary.avgDurationMs / 1000) : '—'}
              </strong>
              <span className="text-[11px] font-mono text-muted-foreground">
                {summary.totalTokens.toLocaleString()} tok
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 2. 筛选工具栏 */}
      <Card className="shadow-xs border-border/80">
        <CardContent className="p-2.5 sm:p-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            <div className="relative w-full sm:w-64">
              <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                placeholder="搜索模型、错误码、摘要、卷宗 ID..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(0);
                }}
                className="h-8 pl-8 pr-7 text-xs bg-background"
              />
              {search && (
                <button
                  type="button"
                  aria-label="清空搜索"
                  onClick={() => {
                    setSearch('');
                    setPage(0);
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>

            <Select
              value={scene}
              onValueChange={(val) => {
                setScene(val as LlmLogScene | 'all');
                setPage(0);
              }}
            >
              <SelectTrigger size="sm" className="h-8 w-auto min-w-[125px] text-xs bg-background">
                <SelectValue placeholder="全部场景" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部场景</SelectItem>
                <SelectItem value="dossier_analyze">卷宗分析</SelectItem>
                <SelectItem value="dossier_reanalyze">卷宗重评</SelectItem>
                <SelectItem value="interrogation_chat">审讯室对话</SelectItem>
                <SelectItem value="interrogation_summary">审讯室总结</SelectItem>
                <SelectItem value="prompt_playground">提示词沙盒</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={status}
              onValueChange={(val) => {
                setStatus(val as LlmLogStatus | 'all');
                setPage(0);
              }}
            >
              <SelectTrigger size="sm" className="h-8 w-auto min-w-[115px] text-xs bg-background">
                <SelectValue placeholder="全部状态" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部状态</SelectItem>
                <SelectItem value="error">失败报错</SelectItem>
                <SelectItem value="fallback">降级兜底</SelectItem>
                <SelectItem value="retry">重试过程</SelectItem>
                <SelectItem value="success">调用成功</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={hours}
              onValueChange={(val) => {
                setHours(val as '24' | '168' | '720' | 'all');
                setPage(0);
              }}
            >
              <SelectTrigger size="sm" className="h-8 w-auto min-w-[110px] text-xs bg-background">
                <SelectValue placeholder="时间窗口" />
              </SelectTrigger>
              <SelectContent>
                {TIME_WINDOWS.map((w) => (
                  <SelectItem key={w.value} value={w.value}>
                    {w.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs gap-1.5"
              onClick={() => void load()}
              disabled={loading}
            >
              <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
              <span>刷新</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs gap-1.5 text-muted-foreground hover:text-destructive"
              onClick={() => setPruneOpen(true)}
            >
              <Trash2 className="size-3.5" />
              <span className="hidden sm:inline">清理 30 天前</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 3. 日志表格 */}
      <Card className="shadow-xs border-border/80 overflow-hidden">
        {error ? (
          <div className="m-4 flex items-center justify-between gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-4 shrink-0" />
              <span>{error}</span>
            </div>
            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => void load()}>
              重试
            </Button>
          </div>
        ) : loading && items.length === 0 ? (
          <div className="flex h-52 items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-4 animate-spin text-primary" />
            <span>正在拉取 LLM 调用日志...</span>
          </div>
        ) : items.length === 0 ? (
          <div className="flex h-52 flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
            <Terminal className="size-6 text-muted-foreground/40" />
            <span>当前筛选条件下暂无 LLM 调用日志</span>
            <span className="text-[11px] text-muted-foreground/70">
              仅记录脱敏排障元数据（错误码、HTTP 状态、耗时、token），绝不保存密钥与问卷正文
            </span>
          </div>
        ) : (
          <Table wrapperClassName="overflow-x-auto">
            <TableHeader className="bg-muted/40">
              <TableRow className="text-xs hover:bg-transparent">
                <TableHead className="w-[140px]">时间</TableHead>
                <TableHead className="w-[95px]">状态</TableHead>
                <TableHead className="w-[100px]">场景</TableHead>
                <TableHead className="min-w-[160px]">模型 / 主机</TableHead>
                <TableHead className="w-[130px]">错误码 / HTTP</TableHead>
                <TableHead className="w-[110px]">耗时 / Token</TableHead>
                <TableHead className="min-w-[240px]">错误摘要 / 详情</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((row) => {
                const meta = STATUS_META[row.status];
                const Icon = meta.icon;
                return (
                  <TableRow
                    key={row.id}
                    onClick={() => setSelectedLog(row)}
                    className="text-xs cursor-pointer hover:bg-muted/40"
                  >
                    <TableCell className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                      {formatTime(row.createdAt)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={cn('gap-1 text-[10px] px-1.5 py-0 h-5', meta.badgeClass)}>
                        <Icon className="size-2.5" />
                        <span>{meta.label}</span>
                      </Badge>
                    </TableCell>
                    <TableCell className="font-medium text-foreground whitespace-nowrap">
                      {SCENE_LABELS[row.scene] ?? row.scene}
                      {row.attempt > 1 && (
                        <span className="ml-1 font-mono text-[10px] text-muted-foreground">
                          #{row.attempt}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="max-w-[200px]">
                      <div className="font-mono text-[11px] text-foreground truncate">
                        {row.model || '—'}
                      </div>
                      <div className="font-mono text-[10px] text-muted-foreground truncate">
                        {row.providerHost || '—'}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {row.errorCode || row.httpStatus ? (
                        <div className="flex flex-col gap-0.5">
                          <span className="text-[11px] text-foreground">
                            {row.errorCode ? (ERROR_CODE_LABELS[row.errorCode] ?? row.errorCode) : '—'}
                          </span>
                          {row.httpStatus && (
                            <span className="font-mono text-[10px] text-muted-foreground">
                              HTTP {row.httpStatus}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-[11px] whitespace-nowrap">
                      <div className="text-foreground">{row.durationMs}ms</div>
                      <div className="text-[10px] text-muted-foreground">
                        {row.totalTokens !== null ? `${row.totalTokens} tok` : '—'}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-[360px] whitespace-normal">
                      {row.errorMessage ? (
                        <span className="line-clamp-2 text-[11px] text-foreground/90 leading-relaxed break-words">
                          {row.errorMessage}
                        </span>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">
                          {row.dossierId ? `卷宗 ${row.dossierId.slice(-8)}` : '调用正常'}
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}

        {/* 分页 */}
        <div className="flex items-center justify-between px-3.5 py-2 border-t border-border/60 text-xs text-muted-foreground">
          <span>
            共 {total} 条日志 · 第 {page + 1} / {totalPages} 页
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              className="h-7 px-2"
              disabled={page <= 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              <ChevronLeft className="size-3.5" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 px-2"
              disabled={page >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            >
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        </div>
      </Card>

      {/* 4. 日志详情弹窗 */}
      <Dialog open={Boolean(selectedLog)} onOpenChange={(open) => !open && setSelectedLog(null)}>
        <DialogContent className="max-w-2xl max-h-[88svh] overflow-hidden flex flex-col p-0 gap-0">
          {selectedLog && (
            <>
              <DialogHeader className="px-5 py-4 pe-14 border-b border-border/80 bg-muted/20 text-start shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant="outline"
                    className={cn('gap-1 text-[10px] px-1.5 py-0 h-5', STATUS_META[selectedLog.status].badgeClass)}
                  >
                    {STATUS_META[selectedLog.status].label}
                  </Badge>
                  <DialogTitle className="text-sm font-bold">
                    {SCENE_LABELS[selectedLog.scene] ?? selectedLog.scene} · 调用详情
                  </DialogTitle>
                </div>
                <DialogDescription className="font-mono text-[11px] text-muted-foreground mt-1">
                  {selectedLog.id} · {formatTime(selectedLog.createdAt)}
                </DialogDescription>
              </DialogHeader>

              <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div className="rounded-lg border border-border/70 bg-muted/20 p-2.5">
                    <span className="text-[10px] text-muted-foreground block">模型</span>
                    <span className="font-mono font-semibold text-foreground break-all">
                      {selectedLog.model || '—'}
                    </span>
                  </div>
                  <div className="rounded-lg border border-border/70 bg-muted/20 p-2.5">
                    <span className="text-[10px] text-muted-foreground block">上游主机</span>
                    <span className="font-mono text-foreground break-all">
                      {selectedLog.providerHost || '—'}
                    </span>
                  </div>
                  <div className="rounded-lg border border-border/70 bg-muted/20 p-2.5">
                    <span className="text-[10px] text-muted-foreground block">HTTP / 尝试次</span>
                    <span className="font-mono text-foreground">
                      {selectedLog.httpStatus ?? '—'} · 第 {selectedLog.attempt} 次
                    </span>
                  </div>
                  <div className="rounded-lg border border-border/70 bg-muted/20 p-2.5">
                    <span className="text-[10px] text-muted-foreground block">耗时</span>
                    <span className="font-mono text-foreground">{selectedLog.durationMs} ms</span>
                  </div>
                  <div className="rounded-lg border border-border/70 bg-muted/20 p-2.5">
                    <span className="text-[10px] text-muted-foreground block">输入 / 输出 Token</span>
                    <span className="font-mono text-foreground">
                      {selectedLog.promptTokens ?? '—'} / {selectedLog.completionTokens ?? '—'}
                    </span>
                  </div>
                  <div className="rounded-lg border border-border/70 bg-muted/20 p-2.5">
                    <span className="text-[10px] text-muted-foreground block">错误码</span>
                    <span className="text-foreground">
                      {selectedLog.errorCode
                        ? `${ERROR_CODE_LABELS[selectedLog.errorCode] ?? selectedLog.errorCode} (${selectedLog.errorCode})`
                        : '—'}
                    </span>
                  </div>
                </div>

                {selectedLog.errorMessage && (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold text-foreground block">
                      脱敏错误摘要
                    </span>
                    <pre className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 font-mono text-[11px] text-foreground whitespace-pre-wrap break-words leading-relaxed">
                      {selectedLog.errorMessage}
                    </pre>
                  </div>
                )}

                <div className="space-y-2">
                  <span className="text-[11px] font-semibold text-muted-foreground block">
                    关联业务标识（仅 ID，不包含问卷或私密正文）
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {[
                      { label: '卷宗 ID', value: selectedLog.dossierId },
                      { label: '用户 ID', value: selectedLog.userId },
                      { label: '设备 ID', value: selectedLog.deviceId },
                      { label: '模板 ID', value: selectedLog.templateId },
                    ].map((ref) => (
                      <div
                        key={ref.label}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-card px-3 py-2"
                      >
                        <div className="min-w-0">
                          <span className="text-[10px] text-muted-foreground block">{ref.label}</span>
                          <span className="font-mono text-[11px] text-foreground truncate block">
                            {ref.value || '—'}
                          </span>
                        </div>
                        {ref.value && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-7 shrink-0"
                            onClick={() => void handleCopy(ref.label, ref.value!)}
                            title={`复制${ref.label}`}
                          >
                            {copiedKey === ref.label ? (
                              <Check className="size-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="size-3.5" />
                            )}
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* 5. 清理历史日志确认 */}
      <AdminConfirmDialog
        isOpen={pruneOpen}
        title="清理历史 LLM 日志"
        description="确定删除 30 天之前的 LLM 调用日志吗？近期日志与业务卷宗不受影响。"
        confirmText="确认清理"
        danger={true}
        loading={pruning}
        onConfirm={() => void handlePrune()}
        onCancel={() => setPruneOpen(false)}
      />
    </div>
  );
};

export default LlmLogsWorkbench;
