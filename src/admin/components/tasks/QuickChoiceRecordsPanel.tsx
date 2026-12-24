import React, { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Search, X } from 'lucide-react';
import { formatTime, gamesApi } from '../../adminApi';
import type { AdminGameRecordItem, AdminGameRecordSummary } from '../../adminTypes';
import { KpiStrip, type KpiItem } from '../layout/PagePrimitives';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/table';

const PAGE_SIZE = 20;

interface QuickChoiceRecordsPanelProps {
  refreshTrigger?: number;
}

export const QuickChoiceRecordsPanel: React.FC<QuickChoiceRecordsPanelProps> = ({
  refreshTrigger,
}) => {
  const [items, setItems] = useState<AdminGameRecordItem[]>([]);
  const [summary, setSummary] = useState<AdminGameRecordSummary>({
    totalRecords: 0,
    uniqueDevices: 0,
    avgElapsedMs: 0,
    pairStats: [],
  });
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await gamesApi.listRecords({
        gameType: 'quick_choice',
        search: search.trim() || undefined,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      });
      setItems(res.items);
      setTotal(res.total);
      setSummary(res.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载直觉二选一记录失败');
    } finally {
      setLoading(false);
    }
  }, [search, page]);

  useEffect(() => {
    void load();
  }, [load, refreshTrigger]);

  const kpiItems: KpiItem[] = [
    {
      label: '累计完赛局数',
      value: summary.totalRecords,
      unit: '局',
    },
    {
      label: '独立参与设备',
      value: summary.uniqueDevices,
      unit: '台',
    },
    {
      label: '平均单题反应',
      value: summary.avgElapsedMs > 0 ? (summary.avgElapsedMs / 1000).toFixed(2) : '—',
      unit: summary.avgElapsedMs > 0 ? '秒' : undefined,
      tone: 'positive',
    },
  ];

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="flex flex-col gap-4 w-full">
      <KpiStrip
        items={kpiItems}
        footer={
          <>
            <span>数据自本次版本落库后开始实时累积（含匿名访客与已登录账号）</span>
            <span className="font-mono text-[10px]">词对分布按最近 500 局聚合</span>
          </>
        }
      />

      {/* 8 组词对双端倾向光谱条 */}
      {summary.pairStats.length > 0 && (
        <section className="rounded-lg border border-border/70 bg-card/40 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-foreground">词对直觉倾向分布</h3>
            <span className="text-[11px] text-muted-foreground">左偏（秩序） vs 右偏（越界）</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3">
            {summary.pairStats.map((pair) => {
              const answeredTotal = pair.leftCount + pair.rightCount || 1;
              const leftPct = Math.round((pair.leftCount / answeredTotal) * 100);
              const rightPct = 100 - leftPct;
              return (
                <div key={`${pair.axis}-${pair.left}-${pair.right}`} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-medium text-foreground">
                      {pair.left} <span className="font-mono text-[10px] text-muted-foreground">{leftPct}%</span>
                    </span>
                    <span className="text-[10px] text-muted-foreground font-mono tabular-nums">
                      {pair.axis} · {(pair.avgElapsedMs / 1000).toFixed(2)}s
                    </span>
                    <span className="font-medium text-foreground">
                      <span className="font-mono text-[10px] text-muted-foreground">{rightPct}%</span> {pair.right}
                    </span>
                  </div>
                  <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="bg-indigo-500/85 h-full transition-all duration-500"
                      style={{ width: `${leftPct}%` }}
                    />
                    <div
                      className="bg-rose-500/85 h-full transition-all duration-500"
                      style={{ width: `${rightPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 搜索栏 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative w-72 max-w-full">
          <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            placeholder="搜索邮箱、设备 ID 或判定文案..."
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
        <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
          共 {total} 局
        </span>
      </div>

      {/* 单层记录表 */}
      <div className="rounded-lg border border-border/70 bg-card/40 overflow-hidden">
        <Table>
          <TableHeader className="bg-muted/25">
            <TableRow className="hover:bg-transparent text-[11px]">
              <TableHead className="h-9 w-44">玩家 / 设备</TableHead>
              <TableHead className="h-9 w-24">平均耗时</TableHead>
              <TableHead className="h-9 w-24">越界偏好</TableHead>
              <TableHead className="h-9 min-w-[220px]">直觉判定</TableHead>
              <TableHead className="h-9 min-w-[240px]">8 组选择摘要</TableHead>
              <TableHead className="h-9 w-36 text-right">完成时间</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-44 text-center text-xs text-muted-foreground">
                  <div className="flex items-center justify-center gap-2">
                    <Loader2 className="size-4 animate-spin text-primary" />
                    <span>正在加载直觉二选一记录...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : error ? (
              <TableRow>
                <TableCell colSpan={6} className="h-44 text-center text-xs text-destructive">
                  {error}
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-44 text-center text-xs text-muted-foreground">
                  暂无「3 秒潜意识二选一」完成记录
                </TableCell>
              </TableRow>
            ) : (
              items.map((item) => (
                <TableRow key={item.id} className="hover:bg-muted/40">
                  <TableCell className="py-2.5">
                    <div className="min-w-0 space-y-0.5 leading-tight">
                      <span className="text-xs font-medium text-foreground block truncate">
                        {item.email || '匿名访客'}
                      </span>
                      <span className="font-mono text-[10px] text-muted-foreground block truncate max-w-[160px]">
                        {item.deviceId}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="py-2.5 font-mono text-xs tabular-nums text-foreground">
                    {(item.avgElapsedMs / 1000).toFixed(2)}s
                  </TableCell>
                  <TableCell className="py-2.5 font-mono text-xs tabular-nums text-muted-foreground">
                    {item.rightCount} / {item.choices.length || 8}
                  </TableCell>
                  <TableCell className="py-2.5 text-xs text-foreground/90 max-w-[280px]">
                    <p className="line-clamp-2 leading-relaxed">{item.verdict || '—'}</p>
                  </TableCell>
                  <TableCell className="py-2.5 max-w-[320px]">
                    <div className="flex flex-wrap gap-1">
                      {item.choices.map((c, idx) => (
                        <Badge
                          key={idx}
                          variant="outline"
                          className="text-[10px] px-1.5 py-0 h-4.5 font-normal text-muted-foreground"
                          title={`${c.axis}：${c.left}/${c.right}（${(c.elapsedMs / 1000).toFixed(2)}s）`}
                        >
                          {c.picked ?? '超时'}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="py-2.5 text-right font-mono text-[11px] text-muted-foreground tabular-nums whitespace-nowrap">
                    {formatTime(item.createdAt)}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

        <div className="flex items-center justify-between px-3.5 py-2 border-t border-border/60 bg-background/70 text-xs text-muted-foreground">
          <span className="tabular-nums">共 {total} 局 · 第 {page + 1} / {totalPages} 页</span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0 || loading}
              aria-label="上一页"
              className="h-7 px-2"
            >
              <ChevronLeft className="size-3.5" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={page >= totalPages - 1 || loading}
              aria-label="下一页"
              className="h-7 px-2"
            >
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default QuickChoiceRecordsPanel;
