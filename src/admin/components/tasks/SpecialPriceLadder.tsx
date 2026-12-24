import React, { useEffect, useState, useCallback } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { adminApi, formatTime } from '../../adminApi';
import type { AdminSpecialEvaluation, AdminSpecialEvaluationStats } from '../../adminTypes';
import { KpiStrip, type KpiItem } from '../layout/PagePrimitives';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/table';
import { cn, getPageNumbers } from '../../lib/utils';

interface SpecialPriceLadderProps {
  refreshTrigger?: number;
}

type TierFilter = 'all' | 'high' | 'mid' | 'low' | 'zero';

const TIER_OPTIONS: { key: TierFilter; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'high', label: '≥ ¥10万' },
  { key: 'mid', label: '¥1万–10万' },
  { key: 'low', label: '< ¥1万' },
  { key: 'zero', label: '¥0' },
];

export const SpecialPriceLadder: React.FC<SpecialPriceLadderProps> = ({ refreshTrigger }) => {
  const [items, setItems] = useState<AdminSpecialEvaluation[]>([]);
  const [stats, setStats] = useState<AdminSpecialEvaluationStats | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState<number>(20);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let minPrice: number | undefined;
      let maxPrice: number | undefined;

      if (tierFilter === 'high') {
        minPrice = 100000;
      } else if (tierFilter === 'mid') {
        minPrice = 10000;
        maxPrice = 99999;
      } else if (tierFilter === 'low') {
        minPrice = 1;
        maxPrice = 9999;
      } else if (tierFilter === 'zero') {
        minPrice = 0;
        maxPrice = 0;
      }

      const res = await adminApi.listSpecialEvaluations({
        taskType: 'price_tag',
        search: search.trim() || undefined,
        minPrice,
        maxPrice,
        sort: 'price',
        order: 'desc',
        limit: pageSize,
        offset: page * pageSize,
      });

      setItems(res.items);
      setStats(res.stats);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载天梯榜单数据失败');
    } finally {
      setLoading(false);
    }
  }, [search, tierFilter, page, pageSize]);

  useEffect(() => {
    void load();
  }, [load, refreshTrigger]);

  const kpiItems: KpiItem[] = [
    {
      label: '测算人数',
      value: stats?.totalParticipants ?? 0,
      unit: '人',
    },
    {
      label: '最高自评身价',
      value: `¥${(stats?.highestPrice ?? 0).toLocaleString()}`,
      tone: 'warning',
    },
    {
      label: '中位数身价',
      value: `¥${(stats?.medianPrice ?? 0).toLocaleString()}`,
    },
    {
      label: '平均身价',
      value: `¥${(stats?.averagePrice ?? 0).toLocaleString()}`,
    },
  ];

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const pageNumbers = getPageNumbers(page + 1, totalPages);

  return (
    <div className="flex flex-col gap-4 w-full">
      <KpiStrip items={kpiItems} />

      {/* 筛选栏 */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex items-center rounded-md border border-border/70 bg-muted/40 p-0.5 overflow-x-auto max-w-full">
          {TIER_OPTIONS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setTierFilter(t.key);
                setPage(0);
              }}
              className={cn(
                'h-7 rounded px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                tierFilter === t.key
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-64 max-w-full">
          <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            placeholder="搜索昵称、邮箱或自白..."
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

      {/* 单层极简天梯表 */}
      <div className="rounded-lg border border-border/70 bg-card/40 overflow-hidden">
        <Table>
          <TableHeader className="bg-muted/25">
            <TableRow className="hover:bg-transparent text-[11px]">
              <TableHead className="h-9 w-20">排位</TableHead>
              <TableHead className="h-9 w-40">用户身份</TableHead>
              <TableHead className="h-9 w-32">自评身价</TableHead>
              <TableHead className="h-9 min-w-[260px]">自白描述</TableHead>
              <TableHead className="h-9 w-32">设备指纹</TableHead>
              <TableHead className="h-9 w-36 text-right">测算时间</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-44 text-center text-xs text-muted-foreground">
                  <div className="flex items-center justify-center gap-2">
                    <Loader2 className="size-4 animate-spin text-primary" />
                    <span>正在加载天梯排位...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : error ? (
              <TableRow>
                <TableCell colSpan={6} className="h-44 text-center text-xs text-destructive">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <span>{error}</span>
                    <Button variant="outline" size="sm" onClick={() => void load()} className="h-7 text-xs">
                      重试
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-44 text-center text-xs text-muted-foreground">
                  暂无符合条件的身价排位记录
                </TableCell>
              </TableRow>
            ) : (
              items.map((item, idx) => {
                const rank = item.rank || page * pageSize + idx + 1;
                return (
                  <TableRow key={item.id} className="hover:bg-muted/40">
                    <TableCell className="py-2.5">
                      <span
                        className={cn(
                          'font-mono text-xs tabular-nums',
                          rank === 1
                            ? 'font-semibold text-amber-600 dark:text-amber-400'
                            : rank <= 3
                              ? 'font-semibold text-foreground'
                              : 'text-muted-foreground'
                        )}
                      >
                        #{rank}
                      </span>
                    </TableCell>
                    <TableCell className="py-2.5">
                      <div className="flex flex-col leading-tight space-y-0.5 min-w-0">
                        <span className="font-medium text-xs text-foreground truncate">
                          {item.nickname || '神秘客'}
                        </span>
                        {item.email && (
                          <span className="font-mono text-[10px] text-muted-foreground truncate max-w-[140px]">
                            {item.email}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="py-2.5">
                      <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
                        ¥{item.price.toLocaleString()}
                      </span>
                    </TableCell>
                    <TableCell className="py-2.5 max-w-[380px]">
                      <p className="text-xs text-foreground/90 leading-relaxed line-clamp-2 break-words">
                        {item.selfEvaluation || '（未提交文字自白）'}
                      </p>
                    </TableCell>
                    <TableCell className="py-2.5 font-mono text-[11px] text-muted-foreground truncate max-w-[120px]">
                      {item.deviceId ? item.deviceId.slice(0, 12) : '—'}
                    </TableCell>
                    <TableCell className="py-2.5 text-right font-mono text-[11px] text-muted-foreground tabular-nums whitespace-nowrap">
                      {formatTime(item.createdAt)}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>

        {total > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-3 py-2 border-t border-border/60 bg-background/70 text-xs text-muted-foreground">
            <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-start">
              <span className="font-medium text-foreground whitespace-nowrap tabular-nums">
                共 {total} 条排位
              </span>
              <Select
                value={`${pageSize}`}
                onValueChange={(val) => {
                  setPageSize(Number(val));
                  setPage(0);
                }}
              >
                <SelectTrigger className="h-8 w-auto min-w-[96px] px-2.5 text-xs whitespace-nowrap bg-background">
                  <SelectValue placeholder={`${pageSize} 条/页`} />
                </SelectTrigger>
                <SelectContent side="top">
                  {[10, 20, 30, 50, 100].map((size) => (
                    <SelectItem key={size} value={`${size}`} className="text-xs">
                      {size} 条/页
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center space-x-2 sm:space-x-4">
              <span className="text-xs font-medium text-muted-foreground whitespace-nowrap tabular-nums">
                第 {page + 1} 页 / 共 {totalPages} 页
              </span>
              <div className="flex items-center space-x-1">
                <Button
                  variant="outline"
                  className="size-8 p-0"
                  onClick={() => setPage(0)}
                  disabled={page <= 0}
                  aria-label="首页"
                >
                  <ChevronsLeft className="size-4" />
                </Button>
                <Button
                  variant="outline"
                  className="size-8 p-0"
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page <= 0}
                  aria-label="上一页"
                >
                  <ChevronLeft className="size-4" />
                </Button>

                {pageNumbers.map((pageNumber, idx) => (
                  <React.Fragment key={`${pageNumber}-${idx}`}>
                    {pageNumber === '...' ? (
                      <span className="px-1 text-xs text-muted-foreground">...</span>
                    ) : (
                      <Button
                        variant={page + 1 === pageNumber ? 'default' : 'outline'}
                        className="h-8 min-w-8 px-2 text-xs tabular-nums"
                        onClick={() => setPage(Number(pageNumber) - 1)}
                      >
                        {pageNumber}
                      </Button>
                    )}
                  </React.Fragment>
                ))}

                <Button
                  variant="outline"
                  className="size-8 p-0"
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  disabled={page + 1 >= totalPages}
                  aria-label="下一页"
                >
                  <ChevronRight className="size-4" />
                </Button>
                <Button
                  variant="outline"
                  className="size-8 p-0"
                  onClick={() => setPage(totalPages - 1)}
                  disabled={page + 1 >= totalPages}
                  aria-label="末页"
                >
                  <ChevronsRight className="size-4" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SpecialPriceLadder;
