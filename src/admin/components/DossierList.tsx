import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  type ColumnDef,
  type ColumnFiltersState,
  type Row,
  type SortingState,
  type VisibilityState,
  flexRender,
  getCoreRowModel,
  getFacetedRowModel,
  getFacetedUniqueValues,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  MoreHorizontal,
  RotateCcw,
  Search,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { adminApi, formatDuration, formatTime } from '../adminApi';
import type { AdminDossier } from '../adminTypes';
import { getQuestionnaireName } from '../adminUtils';
import { DossierAuditView } from './dossier/DossierAuditView';
import { DossierDetailModal } from './DossierDetailModal';
import { RespondentProfileModal } from './RespondentProfileModal';
import { groupDossiersByUser, type UserGroupData } from './dossier/dossierGroupUtils';
import { AdminImageLightbox } from './ui/AdminImageLightbox';
import { adminNotify } from './ui/adminNotify';
import { PageHeader } from './layout/PagePrimitives';
import { Button } from './ui/button';
import { Checkbox } from './ui/checkbox';
import { Input } from './ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './ui/table';
import {
  DataTableColumnHeader,
  DataTablePagination,
  DataTableToolbar,
} from './data-table';
import { cn } from '../lib/utils';

export type { UserGroupData };

interface DossierListProps {
  refreshTrigger?: number;
  onNavigateToUsers?: () => void;
  onNavigateToLlmLogs?: () => void;
}

/** 防止 Excel 公式注入（以 = + - @ 开头的字段前置单引号）并转义双引号。 */
function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const guarded = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${guarded.replace(/"/g, '""')}"`;
}

export const DossierList: React.FC<DossierListProps> = ({
  refreshTrigger,
  onNavigateToLlmLogs,
}) => {
  const [dossiers, setDossiers] = useState<AdminDossier[]>([]);
  const [bankNames, setBankNames] = useState<Record<string, string>>({});
  const [total, setTotal] = useState(0);
  const [deviceUserMap, setDeviceUserMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  // Table State
  const [rowSelection, setRowSelection] = useState<Record<string, boolean>>({});
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [sorting, setSorting] = useState<SortingState>([
    { id: 'submitTime', desc: true },
  ]);
  const [globalFilter, setGlobalFilter] = useState('');
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 20 });

  // Master-Detail 连审状态 + 快速弹窗速览入口
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDossier, setSelectedDossier] = useState<AdminDossier | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [queueOpen, setQueueOpen] = useState(true);
  const [quickModalDossier, setQuickModalDossier] = useState<AdminDossier | null>(null);

  const [selectedUserGroup, setSelectedUserGroup] = useState<UserGroupData | null>(null);
  const [reanalyzingId, setReanalyzingId] = useState<string | null>(null);
  const [zoomedImg, setZoomedImg] = useState<string | null>(null);

  // Delete Dialog State
  const [singleDeleteId, setSingleDeleteId] = useState<string | null>(null);
  const [batchDeleteOpen, setBatchDeleteOpen] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const load = useCallback(async (isManual = false) => {
    setLoading(true);
    try {
      const sortItem = sorting[0];
      const sortField =
        sortItem?.id === 'credibilityScore' || sortItem?.id === 'durationSeconds'
          ? sortItem.id
          : 'submitTime';
      const order = sortItem?.desc === false ? 'asc' : 'desc';
      const credFilter = columnFilters.find((f) => f.id === 'credibilityLevel')?.value as string[] | undefined;

      const res = await adminApi.listDossiers({
        search: globalFilter.trim() || undefined,
        credibility: credFilter && credFilter.length > 0 ? credFilter[0] : undefined,
        sort: sortField,
        order,
        limit: pagination.pageSize,
        offset: pagination.pageIndex * pagination.pageSize,
      });
      setDossiers(res.items);
      setTotal(res.total);
      setDeviceUserMap(res.deviceUserMap ?? {});
      if (res.bankNames) setBankNames(res.bankNames);
      if (isManual) adminNotify.success('卷宗列表已刷新');
    } catch (err) {
      adminNotify.error(err instanceof Error ? err.message : '加载失败', '数据拉取错误');
    } finally {
      setLoading(false);
    }
  }, [pagination.pageIndex, pagination.pageSize, sorting, globalFilter, columnFilters]);

  useEffect(() => {
    void load();
  }, [load, refreshTrigger]);

  const openDossierDetail = useCallback(async (id: string) => {
    setSelectedId(id);
    setDetailLoading(true);
    try {
      const res = await adminApi.getDossier(id);
      setSelectedDossier(res.dossier);
    } catch (err) {
      adminNotify.error(err instanceof Error ? err.message : '加载卷宗详情失败');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const openQuickModal = useCallback(async (id: string) => {
    try {
      const res = await adminApi.getDossier(id);
      setQuickModalDossier(res.dossier);
    } catch (err) {
      adminNotify.error(err instanceof Error ? err.message : '加载卷宗详情失败');
    }
  }, []);

  const exitReviewMode = useCallback(() => {
    setSelectedId(null);
    setSelectedDossier(null);
  }, []);

  const currentIndex = useMemo(
    () => (selectedId ? dossiers.findIndex((d) => d.id === selectedId) : -1),
    [dossiers, selectedId]
  );
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < dossiers.length - 1;

  const goPrev = useCallback(() => {
    if (hasPrev) void openDossierDetail(dossiers[currentIndex - 1].id);
  }, [hasPrev, dossiers, currentIndex, openDossierDetail]);

  const goNext = useCallback(() => {
    if (hasNext) void openDossierDetail(dossiers[currentIndex + 1].id);
  }, [hasNext, dossiers, currentIndex, openDossierDetail]);

  // 连审模式快捷键：J/↓ 下一份、K/↑ 上一份、Esc 返回全宽列表
  useEffect(() => {
    if (!selectedId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (singleDeleteId || batchDeleteOpen || zoomedImg || selectedUserGroup || quickModalDossier) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || target?.isContentEditable) return;

      if (e.key === 'j' || e.key === 'ArrowDown') {
        if (hasNext) {
          e.preventDefault();
          goNext();
        }
      } else if (e.key === 'k' || e.key === 'ArrowUp') {
        if (hasPrev) {
          e.preventDefault();
          goPrev();
        }
      } else if (e.key === 'Escape') {
        exitReviewMode();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedId, singleDeleteId, batchDeleteOpen, zoomedImg, selectedUserGroup, quickModalDossier, hasNext, hasPrev, goNext, goPrev, exitReviewMode]);

  const openUserProfile = (dossier: AdminDossier) => {
    const groups = groupDossiersByUser([dossier], deviceUserMap);
    if (groups.length > 0) setSelectedUserGroup(groups[0]);
  };

  const handleReanalyze = async (id: string) => {
    setReanalyzingId(id);
    try {
      const res = await adminApi.reanalyze(id);
      if (selectedId === id) {
        const refreshed = await adminApi.getDossier(id);
        setSelectedDossier(refreshed.dossier);
      }
      if (quickModalDossier?.id === id) {
        const refreshed = await adminApi.getDossier(id);
        setQuickModalDossier(refreshed.dossier);
      }
      await load();
      if (res.isFallback) {
        adminNotify.info('已触发兜底结果，建议前往 LLM 调用日志排查原因');
      } else {
        adminNotify.success('LLM 重新评估完成');
      }
    } catch (err) {
      adminNotify.error(err instanceof Error ? err.message : '重新评估失败');
    } finally {
      setReanalyzingId(null);
    }
  };

  const executeSingleDelete = async () => {
    if (!singleDeleteId) return;
    setDeleteLoading(true);
    try {
      const deletingIdx = dossiers.findIndex((d) => d.id === singleDeleteId);
      await adminApi.deleteDossier(singleDeleteId);
      adminNotify.success('已物理删除该测评卷宗');
      const nextList = dossiers.filter((d) => d.id !== singleDeleteId);
      setDossiers(nextList);
      setTotal((prev) => Math.max(0, prev - 1));
      setSingleDeleteId(null);
      if (quickModalDossier?.id === singleDeleteId) {
        setQuickModalDossier(null);
      }
      if (selectedId === singleDeleteId) {
        const neighbor = nextList[deletingIdx] || nextList[deletingIdx - 1];
        if (neighbor) {
          void openDossierDetail(neighbor.id);
        } else {
          exitReviewMode();
        }
      }
    } catch (err) {
      adminNotify.error(err instanceof Error ? err.message : '删除失败');
    } finally {
      setDeleteLoading(false);
    }
  };

  const executeBatchDelete = async () => {
    const selectedKeys = Object.keys(rowSelection).filter((k) => rowSelection[k]);
    if (selectedKeys.length === 0) return;
    const selectedDossierIds = selectedKeys.map((idx) => dossiers[Number(idx)]?.id).filter(Boolean);
    setDeleteLoading(true);
    try {
      await adminApi.batchDelete(selectedDossierIds);
      adminNotify.success(`已成功物理删除 ${selectedDossierIds.length} 份卷宗`);
      setDossiers((prev) => prev.filter((d) => !selectedDossierIds.includes(d.id)));
      setTotal((prev) => Math.max(0, prev - selectedDossierIds.length));
      setRowSelection({});
      setBatchDeleteOpen(false);
    } catch (err) {
      adminNotify.error(err instanceof Error ? err.message : '批量删除失败');
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleExportCSV = () => {
    try {
      const headers = [
        'ID',
        '称呼',
        '真实职业',
        '人前特质',
        '测评问卷',
        '提交时间',
        '用时秒数',
        '可信度评分',
        '设备ID',
      ];
      const rows = dossiers.map((d) => [
        d.id,
        d.nickname || '匿名',
        d.occupation || '-',
        d.personaTrait || '-',
        getQuestionnaireName(d, bankNames),
        formatTime(d.submitTime),
        d.durationSeconds,
        d.credibilityScore ?? '-',
        d.deviceId || '-',
      ]);

      const csvContent = [
        headers.join(','),
        ...rows.map((row) => row.map(escapeCsvCell).join(',')),
      ].join('\n');

      const blob = new Blob(['\uFEFF' + csvContent], {
        type: 'text/csv;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `镜界自白_测评卷宗库_当前页_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      adminNotify.success(`已导出当前页 ${dossiers.length} 份卷宗`);
    } catch (err) {
      adminNotify.error(err instanceof Error ? err.message : '导出 CSV 失败');
    }
  };

  const columns = useMemo<ColumnDef<AdminDossier>[]>(() => {
    return [
      {
        id: 'select',
        header: ({ table: t }) => (
          <Checkbox
            checked={
              t.getIsAllPageRowsSelected() ||
              (t.getIsSomePageRowsSelected() && 'indeterminate')
            }
            onCheckedChange={(value) => t.toggleAllPageRowsSelected(!!value)}
            aria-label="全选当前页"
            onClick={(e) => e.stopPropagation()}
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            checked={row.getIsSelected()}
            onCheckedChange={(value) => row.toggleSelected(!!value)}
            aria-label="选择此卷宗"
            onClick={(e) => e.stopPropagation()}
          />
        ),
        enableSorting: false,
        enableHiding: false,
      },
      {
        id: 'nickname',
        accessorFn: (row: AdminDossier) => `${row.nickname || ''} ${row.deviceId || ''}`,
        header: ({ column }) => <DataTableColumnHeader column={column} title="作答者" />,
        cell: ({ row }) => {
          const d = row.original;
          const isRegistered = Boolean(d.userId);
          return (
            <div className="flex flex-col min-w-0 leading-tight gap-0.5">
              <div className="flex items-center gap-1.5">
                <span className="font-medium text-xs text-foreground truncate">
                  {d.nickname || '匿名访客'}
                </span>
                <span className="text-[10px] text-muted-foreground shrink-0">
                  {isRegistered ? '注册' : '访客'}
                </span>
              </div>
              <span className="font-mono text-[10px] text-muted-foreground/80 truncate max-w-[160px]">
                #{d.id.slice(-8)}{d.deviceId ? ` · ${d.deviceId.slice(0, 10)}` : ''}
              </span>
            </div>
          );
        },
      },
      {
        id: 'occupation',
        accessorFn: (row: AdminDossier) => `${row.occupation || ''} ${row.personaTrait || ''}`,
        header: ({ column }) => <DataTableColumnHeader column={column} title="职业 / 人前特质" />,
        cell: ({ row }) => {
          const d = row.original;
          return (
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="text-xs text-foreground truncate max-w-[180px]">
                {d.occupation || '未填职业'}
              </span>
              {d.personaTrait && (
                <span className="text-[11px] text-muted-foreground truncate max-w-[180px]">
                  {d.personaTrait}
                </span>
              )}
            </div>
          );
        },
      },
      {
        id: 'questionnaire',
        accessorFn: (row: AdminDossier) => getQuestionnaireName(row, bankNames),
        header: ({ column }) => <DataTableColumnHeader column={column} title="题库卷宗" />,
        cell: ({ row }) => {
          const qName = getQuestionnaireName(row.original, bankNames);
          return (
            <span className="text-xs text-foreground truncate max-w-[220px] block" title={qName}>
              {qName}
            </span>
          );
        },
      },
      {
        id: 'credibilityLevel',
        accessorFn: (row: AdminDossier) => {
          const score = row.credibilityScore ?? 95;
          if (score >= 90) return 'high';
          if (score >= 80) return 'normal';
          return 'low';
        },
        header: ({ column }) => <DataTableColumnHeader column={column} title="可信度" />,
        cell: ({ row }) => {
          const score = row.original.credibilityScore ?? 0;
          const dotColor =
            score >= 90
              ? 'bg-emerald-500'
              : score >= 80
                ? 'bg-amber-500'
                : 'bg-destructive';
          return (
            <div className="flex items-center gap-1.5 font-mono text-xs tabular-nums">
              <span className={cn('size-1.5 rounded-full shrink-0', dotColor)} />
              <span>{score}</span>
            </div>
          );
        },
        filterFn: (row: Row<AdminDossier>, id: string, value: string[]) => {
          return value.includes(String(row.getValue(id)));
        },
      },
      {
        accessorKey: 'durationSeconds',
        header: ({ column }) => <DataTableColumnHeader column={column} title="耗时" />,
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {formatDuration(row.original.durationSeconds)}
          </span>
        ),
      },
      {
        accessorKey: 'submitTime',
        header: ({ column }) => <DataTableColumnHeader column={column} title="提交时间" />,
        cell: ({ row }) => (
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {formatTime(row.original.submitTime)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: () => <span className="sr-only">操作</span>,
        cell: ({ row }) => {
          const d = row.original;
          return (
            <div className="flex items-center justify-end gap-0.5" onClick={(e) => e.stopPropagation()}>
              <Button
                variant="ghost"
                size="icon"
                className="size-7 text-muted-foreground hover:text-foreground"
                title="弹窗快速打开"
                aria-label="弹窗快速打开"
                onClick={() => void openQuickModal(d.id)}
              >
                <Maximize2 className="size-3.5" />
              </Button>
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7 text-muted-foreground hover:text-foreground"
                    aria-label="更多操作"
                  >
                    <MoreHorizontal className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-36 text-xs">
                  <DropdownMenuItem onClick={() => void openDossierDetail(d.id)}>
                    分栏连审
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => void openQuickModal(d.id)}>
                    <Maximize2 className="mr-2 size-3.5 text-muted-foreground" />
                    <span>弹窗快速打开</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => openUserProfile(d)}>
                    <User className="mr-2 size-3.5 text-muted-foreground" />
                    <span>作答者档案</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => void handleReanalyze(d.id)}
                    disabled={reanalyzingId === d.id}
                  >
                    <RotateCcw className={cn('mr-2 size-3.5 text-muted-foreground', reanalyzingId === d.id && 'animate-spin')} />
                    <span>重新评估</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => setSingleDeleteId(d.id)}
                  >
                    <Trash2 className="mr-2 size-3.5" />
                    <span>删除卷宗</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ];
  }, [bankNames, deviceUserMap, reanalyzingId, openDossierDetail, openQuickModal]);

  const table = useReactTable({
    data: dossiers,
    columns,
    pageCount: Math.ceil(total / Math.max(1, pagination.pageSize)),
    rowCount: total,
    manualPagination: true,
    manualSorting: true,
    manualFiltering: true,
    state: {
      sorting,
      columnVisibility,
      rowSelection,
      columnFilters,
      globalFilter,
      pagination,
    },
    enableRowSelection: true,
    onRowSelectionChange: setRowSelection,
    onSortingChange: (updater) => {
      setSorting(updater);
      setPagination((p) => ({ ...p, pageIndex: 0 }));
    },
    onColumnVisibilityChange: setColumnVisibility,
    onColumnFiltersChange: (updater) => {
      setColumnFilters(updater);
      setPagination((p) => ({ ...p, pageIndex: 0 }));
    },
    onGlobalFilterChange: (val) => {
      setGlobalFilter(val);
      setPagination((p) => ({ ...p, pageIndex: 0 }));
    },
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFacetedRowModel: getFacetedRowModel(),
    getFacetedUniqueValues: getFacetedUniqueValues(),
  });

  const selectedCount = Object.keys(rowSelection).filter((k) => rowSelection[k]).length;
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, pagination.pageSize)));
  const isReviewMode = Boolean(selectedId);

  return (
    <div className="flex flex-1 flex-col min-h-0 h-full w-full">
      {isReviewMode ? (
        /* ==================== 模式 A：分栏连审工作台 ==================== */
        <div className="flex flex-1 min-h-0 rounded-lg border border-border/70 bg-background overflow-hidden">
          {/* 左侧紧凑卷宗队列（桌面端可一键收起/展开，窄屏隐藏） */}
          {queueOpen && (
          <aside className="hidden lg:flex w-64 xl:w-72 shrink-0 flex-col border-r border-border/70 bg-muted/10 min-h-0">
            <div className="p-2.5 border-b border-border/60 space-y-2 shrink-0">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <span className="text-xs font-semibold text-foreground">
                  卷宗队列
                </span>
                <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                  {total} 份 · J/K 切换
                </span>
              </div>
              <div className="relative">
                <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  placeholder="搜索昵称、职业、设备..."
                  value={globalFilter}
                  onChange={(e) => {
                    setGlobalFilter(e.target.value);
                    setPagination((p) => ({ ...p, pageIndex: 0 }));
                  }}
                  className="h-7.5 pl-8 pr-7 text-xs bg-background"
                />
                {globalFilter && (
                  <button
                    type="button"
                    aria-label="清空搜索"
                    onClick={() => {
                      setGlobalFilter('');
                      setPagination((p) => ({ ...p, pageIndex: 0 }));
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <X className="size-3" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-border/50">
              {dossiers.map((d) => {
                const active = d.id === selectedId;
                const score = d.credibilityScore ?? 0;
                const dotColor =
                  score >= 90
                    ? 'bg-emerald-500'
                    : score >= 80
                      ? 'bg-amber-500'
                      : 'bg-destructive';
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => void openDossierDetail(d.id)}
                    className={cn(
                      'w-full px-3 py-2.5 text-start transition-colors flex flex-col gap-1 cursor-pointer border-l-2',
                      active
                        ? 'bg-accent/70 border-l-primary'
                        : 'border-l-transparent hover:bg-muted/40'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <span className="text-xs font-medium text-foreground truncate">
                        {d.nickname || '匿名访客'}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-muted-foreground shrink-0 tabular-nums">
                        <span className={cn('size-1.5 rounded-full', dotColor)} />
                        {score}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground min-w-0">
                      <span className="truncate">
                        {d.occupation || '未填职业'}
                        {d.personaTrait ? ` · ${d.personaTrait}` : ''}
                      </span>
                      <span className="font-mono text-[10px] shrink-0 tabular-nums">
                        {formatDuration(d.durationSeconds)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground/80 min-w-0">
                      <span className="truncate">{getQuestionnaireName(d, bankNames)}</span>
                      <span className="font-mono shrink-0 tabular-nums">
                        {formatTime(d.submitTime).slice(5, 16)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="px-3 py-2 border-t border-border/60 flex items-center justify-between text-[11px] text-muted-foreground shrink-0">
              <span className="font-mono tabular-nums">
                {pagination.pageIndex + 1} / {totalPages}
              </span>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-6"
                  disabled={pagination.pageIndex <= 0}
                  onClick={() => setPagination((p) => ({ ...p, pageIndex: Math.max(0, p.pageIndex - 1) }))}
                  aria-label="上一页"
                >
                  <ChevronLeft className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-6"
                  disabled={pagination.pageIndex >= totalPages - 1}
                  onClick={() => setPagination((p) => ({ ...p, pageIndex: p.pageIndex + 1 }))}
                  aria-label="下一页"
                >
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>
            </div>
          </aside>
          )}

          {/* 右侧全高卷宗审计视图 */}
          <DossierAuditView
            dossier={selectedDossier}
            loading={detailLoading}
            variant="pane"
            onBack={exitReviewMode}
            onPrev={goPrev}
            onNext={goNext}
            hasPrev={hasPrev}
            hasNext={hasNext}
            queueOpen={queueOpen}
            onToggleQueue={() => setQueueOpen((v) => !v)}
            onOpenModal={() => selectedDossier && setQuickModalDossier(selectedDossier)}
            queuePositionLabel={
              currentIndex >= 0 ? `${currentIndex + 1} / ${dossiers.length}` : undefined
            }
            onUpdateParams={async (id, patch) => {
              await adminApi.updateDossier(id, patch);
              setSelectedDossier((prev) => (prev ? { ...prev, ...patch } : null));
              setQuickModalDossier((prev) => (prev && prev.id === id ? { ...prev, ...patch } : prev));
              setDossiers((prev) =>
                prev.map((d) => (d.id === id ? { ...d, ...patch } : d))
              );
            }}
            onReanalyze={handleReanalyze}
            onDelete={(id) => setSingleDeleteId(id)}
            reanalyzingId={reanalyzingId}
            onZoomImage={(url) => setZoomedImg(url)}
            onOpenLlmLogs={onNavigateToLlmLogs}
          />
        </div>
      ) : (
        /* ==================== 模式 B：全宽列表态 ==================== */
        <div className="flex flex-1 flex-col gap-3 min-h-0">
          <PageHeader
            title="卷宗档案库"
            description="点击任意一行进入分栏连审模式（支持 J / K 切换与 Esc 返回），或点击右侧展开图标弹窗速览"
            meta={
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {total} 份
              </span>
            }
            actions={
              <>
                {selectedCount > 0 && (
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => setBatchDeleteOpen(true)}
                    className="h-8 text-xs gap-1.5"
                  >
                    <Trash2 className="size-3.5" />
                    <span>删除所选 ({selectedCount})</span>
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExportCSV}
                  className="h-8 text-xs gap-1.5"
                >
                  <Download className="size-3.5" />
                  <span>导出当前页</span>
                </Button>
              </>
            }
          />

          <DataTableToolbar
            table={table}
            searchPlaceholder="搜索称呼、职业、人设、设备 ID..."
            filters={[
              {
                columnId: 'credibilityLevel',
                title: '可信度',
                options: [
                  { label: '≥90 分 高信', value: 'high' },
                  { label: '80-89 分 可信', value: 'normal' },
                  { label: '<80 分 存疑', value: 'low' },
                ],
              },
            ]}
          />

          <div className="flex-1 min-h-0 flex flex-col rounded-lg border border-border/70 bg-card/40 overflow-hidden">
            <Table wrapperClassName="flex-1 min-h-0 overflow-auto">
              <TableHeader className="sticky top-0 bg-background/95 backdrop-blur-xs z-10">
                {table.getHeaderGroups().map((headerGroup) => (
                  <TableRow key={headerGroup.id} className="hover:bg-transparent">
                    {headerGroup.headers.map((header) => (
                      <TableHead key={header.id} colSpan={header.colSpan} className="h-9 text-[11px]">
                        {header.isPlaceholder
                          ? null
                          : flexRender(header.column.columnDef.header, header.getContext())}
                      </TableHead>
                    ))}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {loading && dossiers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={columns.length} className="h-44 text-center text-xs text-muted-foreground">
                      正在加载卷宗档案...
                    </TableCell>
                  </TableRow>
                ) : table.getRowModel().rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={columns.length} className="h-44 text-center text-xs text-muted-foreground">
                      暂无符合条件的卷宗记录
                    </TableCell>
                  </TableRow>
                ) : (
                  table.getRowModel().rows.map((row) => (
                    <TableRow
                      key={row.id}
                      data-state={row.getIsSelected() && 'selected'}
                      onClick={() => void openDossierDetail(row.original.id)}
                      className="cursor-pointer hover:bg-muted/40"
                    >
                      {row.getVisibleCells().map((cell) => (
                        <TableCell key={cell.id} className="py-2.5">
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>

            <div className="px-3 py-2 border-t border-border/60 bg-background/70 shrink-0">
              <DataTablePagination table={table} totalCount={total} unitLabel="份卷宗" />
            </div>
          </div>
        </div>
      )}

      {/* 快速弹窗速览（保留在列表或连审态一键弹窗展开） */}
      {quickModalDossier && (
        <DossierDetailModal
          dossier={quickModalDossier}
          reanalyzingId={reanalyzingId}
          onClose={() => setQuickModalDossier(null)}
          onUpdateParams={async (id, patch) => {
            await adminApi.updateDossier(id, patch);
            setQuickModalDossier((prev) => (prev && prev.id === id ? { ...prev, ...patch } : prev));
            setSelectedDossier((prev) => (prev && prev.id === id ? { ...prev, ...patch } : prev));
            setDossiers((prev) =>
              prev.map((d) => (d.id === id ? { ...d, ...patch } : d))
            );
          }}
          onReanalyze={handleReanalyze}
          onDelete={(id) => setSingleDeleteId(id)}
          onZoomImage={(url) => setZoomedImg(url)}
          onOpenLlmLogs={onNavigateToLlmLogs}
        />
      )}

      {/* Respondent Profile Modal */}
      {selectedUserGroup && (
        <RespondentProfileModal
          userGroup={selectedUserGroup}
          bankNames={bankNames}
          onClose={() => setSelectedUserGroup(null)}
          onSelectDossier={(d) => {
            setSelectedUserGroup(null);
            void openDossierDetail(d.id);
          }}
        />
      )}

      {/* Image Lightbox */}
      {zoomedImg && (
        <AdminImageLightbox imageUrl={zoomedImg} onClose={() => setZoomedImg(null)} />
      )}

      {/* Single Delete Dialog */}
      <Dialog
        open={Boolean(singleDeleteId)}
        onOpenChange={(open) => !open && setSingleDeleteId(null)}
      >
        <DialogContent layer="critical" className="sm:max-w-md">
          <DialogHeader className="pe-8">
            <DialogTitle>物理删除卷宗确认</DialogTitle>
            <DialogDescription>
              确定要永久删除该份测评卷宗吗？该操作不可逆，将同步清除作答日志与评估记录。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setSingleDeleteId(null)} disabled={deleteLoading}>
              取消
            </Button>
            <Button variant="destructive" onClick={executeSingleDelete} disabled={deleteLoading}>
              {deleteLoading ? '正在删除...' : '确认物理删除'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Batch Delete Dialog */}
      <Dialog open={batchDeleteOpen} onOpenChange={setBatchDeleteOpen}>
        <DialogContent layer="critical" className="sm:max-w-md">
          <DialogHeader className="pe-8">
            <DialogTitle>批量物理删除确认</DialogTitle>
            <DialogDescription>
              确定要物理删除已选中的 {selectedCount} 份卷宗吗？此操作将永久抹除选中的所有测评数据。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setBatchDeleteOpen(false)} disabled={deleteLoading}>
              取消
            </Button>
            <Button variant="destructive" onClick={executeBatchDelete} disabled={deleteLoading}>
              {deleteLoading ? '正在删除...' : `确认删除 ${selectedCount} 份卷宗`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default DossierList;
