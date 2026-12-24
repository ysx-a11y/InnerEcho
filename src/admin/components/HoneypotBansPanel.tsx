import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { formatTime, honeypotApi } from '../adminApi';
import type {
  AdminHoneypotBanItem,
  AdminHoneypotBanSummary,
  HoneypotBanScope,
} from '../adminTypes';
import { KpiStrip, type KpiItem } from './layout/PagePrimitives';
import { AdminConfirmDialog } from './ui/AdminConfirmDialog';
import { adminNotify } from './ui/adminNotify';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Input } from './ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './ui/table';
import { cn } from '../lib/utils';

const PAGE_SIZE = 30;

interface HoneypotBansPanelProps {
  refreshTrigger: number;
}

const SCOPE_OPTIONS: { key: HoneypotBanScope; label: string }[] = [
  { key: 'active', label: '当前生效' },
  { key: 'permanent', label: '永久封禁' },
  { key: 'temp', label: '临时封禁' },
  { key: 'all', label: '全部记录' },
];

export const HoneypotBansPanel: React.FC<HoneypotBansPanelProps> = ({ refreshTrigger }) => {
  const [items, setItems] = useState<AdminHoneypotBanItem[]>([]);
  const [summary, setSummary] = useState<AdminHoneypotBanSummary>({
    activeTotal: 0,
    permanentTotal: 0,
    tempTotal: 0,
    expiredTotal: 0,
  });
  const [total, setTotal] = useState(0);
  const [scope, setScope] = useState<HoneypotBanScope>('active');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unbanTarget, setUnbanTarget] = useState<AdminHoneypotBanItem | null>(null);
  const [unbanLoading, setUnbanLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await honeypotApi.list({
        scope,
        search: search.trim() || undefined,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      });
      setItems(res.items);
      setTotal(res.total);
      setSummary(res.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : '蜜罐封禁清单加载失败');
    } finally {
      setLoading(false);
    }
  }, [scope, search, page]);

  useEffect(() => {
    void load();
  }, [load, refreshTrigger]);

  const handleConfirmUnban = async () => {
    if (!unbanTarget) return;
    setUnbanLoading(true);
    try {
      await honeypotApi.unban(unbanTarget.ipKey);
      adminNotify.success(`已解除 ${unbanTarget.ipAddress || unbanTarget.ipKey.slice(0, 12)} 的封禁`);
      setUnbanTarget(null);
      void load();
    } catch (err) {
      adminNotify.error(err instanceof Error ? err.message : '解除封禁失败');
    } finally {
      setUnbanLoading(false);
    }
  };

  const kpiItems: KpiItem[] = [
    {
      label: '当前生效封禁',
      value: summary.activeTotal,
      hint: '点击筛选正在拦截的来源',
      active: scope === 'active',
      onClick: () => {
        setScope('active');
        setPage(0);
      },
    },
    {
      label: '永久封禁',
      value: summary.permanentTotal,
      hint: '30 天内命中满 3 次',
      tone: summary.permanentTotal > 0 ? 'danger' : 'default',
      active: scope === 'permanent',
      onClick: () => {
        setScope('permanent');
        setPage(0);
      },
    },
    {
      label: '临时封禁',
      value: summary.tempTotal,
      hint: '单次触发拦截 24 小时',
      tone: summary.tempTotal > 0 ? 'warning' : 'default',
      active: scope === 'temp',
      onClick: () => {
        setScope('temp');
        setPage(0);
      },
    },
    {
      label: '已过期记录',
      value: summary.expiredTotal,
      hint: '超出 30 天衰减窗口后自动清理',
      active: scope === 'all',
      onClick: () => {
        setScope('all');
        setPage(0);
      },
    },
  ];

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="flex flex-col gap-4 w-full">
      <KpiStrip
        items={kpiItems}
        footer={
          <>
            <span>解除封禁后，独立用户端进程的本地短缓存会在约 30 秒内自动同步失效</span>
            <span className="font-mono tabular-nums">命中计数 30 天无复发自动重置</span>
          </>
        }
      />

      {/* 筛选栏 */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex items-center rounded-md border border-border/70 bg-muted/40 p-0.5 overflow-x-auto max-w-full">
          {SCOPE_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => {
                setScope(opt.key);
                setPage(0);
              }}
              className={cn(
                'h-7 rounded px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                scope === opt.key
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="relative w-72 max-w-full">
          <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            placeholder="搜索 IP、触发路径或 UA..."
            className="pl-8 pr-7 h-8 text-xs bg-background"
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
      </div>

      {/* 报错提示 */}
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

      {/* 单层封禁清单表格 */}
      <div className="rounded-lg border border-border/70 bg-card/40 overflow-hidden">
        <Table>
          <TableHeader className="bg-muted/25">
            <TableRow className="hover:bg-transparent text-[11px]">
              <TableHead className="h-9 w-40">来源 IP</TableHead>
              <TableHead className="h-9 w-24">状态</TableHead>
              <TableHead className="h-9 w-20">次数</TableHead>
              <TableHead className="h-9 min-w-[200px]">触发路径 / UA</TableHead>
              <TableHead className="h-9 w-36">首次封禁</TableHead>
              <TableHead className="h-9 w-36">过期时间</TableHead>
              <TableHead className="h-9 w-24 text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-44 text-center text-xs text-muted-foreground">
                  <div className="flex items-center justify-center gap-2">
                    <Loader2 className="size-4 animate-spin text-primary" />
                    <span>正在读取蜜罐封禁清单...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-44 text-center text-xs text-muted-foreground">
                  当前筛选条件下暂无蜜罐封禁记录
                </TableCell>
              </TableRow>
            ) : (
              items.map((item) => (
                <TableRow key={item.ipKey} className="hover:bg-muted/40">
                  <TableCell className="py-2.5">
                    <div className="space-y-0.5 min-w-0">
                      <span className="font-mono text-xs font-medium text-foreground block">
                        {item.ipAddress || '未记录'}
                      </span>
                      <span className="font-mono text-[10px] text-muted-foreground block">
                        #{item.ipKey.slice(0, 12)}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="py-2.5">
                    {item.permanent ? (
                      <Badge variant="destructive" className="text-[10px] px-1.5 py-0 h-4.5 font-normal">
                        永久
                      </Badge>
                    ) : item.active ? (
                      <Badge
                        variant="outline"
                        className="text-[10px] px-1.5 py-0 h-4.5 font-normal border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                      >
                        临时
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4.5 font-normal text-muted-foreground">
                        已过期
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="py-2.5 font-mono text-xs tabular-nums text-foreground">
                    {item.triggerCount}
                  </TableCell>
                  <TableCell className="py-2.5 max-w-[320px]">
                    <div className="space-y-0.5 min-w-0">
                      <code className="text-xs font-mono text-foreground block truncate" title={item.triggerPath}>
                        {item.triggerPath}
                      </code>
                      {item.userAgent && (
                        <span className="text-[10px] text-muted-foreground block truncate font-mono" title={item.userAgent}>
                          {item.userAgent}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="py-2.5 font-mono text-[11px] text-muted-foreground tabular-nums whitespace-nowrap">
                    {formatTime(item.bannedAt)}
                  </TableCell>
                  <TableCell className="py-2.5 font-mono text-[11px] text-muted-foreground tabular-nums whitespace-nowrap">
                    {item.permanent
                      ? '永久'
                      : item.bannedUntil
                        ? formatTime(new Date(item.bannedUntil).toISOString())
                        : '—'}
                  </TableCell>
                  <TableCell className="py-2.5 text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setUnbanTarget(item)}
                      className="h-7 px-2 text-xs text-foreground hover:text-destructive hover:bg-destructive/10"
                    >
                      解封
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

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

      <AdminConfirmDialog
        isOpen={Boolean(unbanTarget)}
        title="解除蜜罐封禁确认"
        description={`确定解除 ${unbanTarget?.ipAddress || unbanTarget?.ipKey.slice(0, 12)} 的封禁吗？操作会写入安全审计链，用户端缓存将在约 30 秒内自动同步失效。`}
        confirmText={unbanLoading ? '解封中...' : '确认解封'}
        danger={true}
        loading={unbanLoading}
        onCancel={() => setUnbanTarget(null)}
        onConfirm={() => void handleConfirmUnban()}
      />
    </div>
  );
};

export default HoneypotBansPanel;
