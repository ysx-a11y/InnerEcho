import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ArrowUpRight, Loader2 } from 'lucide-react';
import { adminApi, formatDuration, formatTime } from '../adminApi';
import type { AdminDossier, AdminOverview, AdminTimeRange } from '../adminTypes';
import { getQuestionnaireName } from '../adminUtils';
import { DossierDetailModal } from './DossierDetailModal';
import { DashboardMetrics } from './dashboard/DashboardMetrics';
import { DashboardTrendChart } from './dashboard/DashboardTrendChart';
import { DashboardFunnel } from './dashboard/DashboardFunnel';
import { DashboardDistribution } from './dashboard/DashboardDistribution';
import { DashboardInsights } from './dashboard/DashboardInsights';
import { AdminImageLightbox } from './ui/AdminImageLightbox';
import { adminNotify } from './ui/adminNotify';
import { Button } from './ui/button';
import { SurfacePanel } from './layout/PagePrimitives';
import { cn } from '../lib/utils';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';

interface DashboardProps {
  range: AdminTimeRange;
  customDate: string;
  onRangeChange?: (range: AdminTimeRange) => void;
  refreshTrigger: number;
  onNavigateToUsers: () => void;
  onNavigateToDossiers?: () => void;
  onNavigateToLlmLogs?: () => void;
  onNavigateToTab?: (tab: 'interrogation' | 'echoes' | 'mailbox' | 'llm_logs' | 'tasks') => void;
}

const TIME_RANGES: { key: AdminTimeRange; label: string }[] = [
  { key: 'today', label: '今日' },
  { key: 'yesterday', label: '昨日' },
  { key: 'week', label: '本周' },
  { key: 'month', label: '本月' },
  { key: 'quarter', label: '本季' },
  { key: 'year', label: '本年' },
];

const RANGE_LABELS: Record<string, string> = {
  today: '今日',
  yesterday: '昨日',
  week: '本周',
  month: '本月',
  quarter: '本季',
  year: '本年',
  custom: '指定日',
};

export const Dashboard: React.FC<DashboardProps> = ({
  range,
  customDate,
  onRangeChange,
  refreshTrigger,
  onNavigateToUsers,
  onNavigateToDossiers,
  onNavigateToLlmLogs,
  onNavigateToTab,
}) => {
  const [currentRange, setCurrentRange] = useState<AdminTimeRange>(range);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDossier, setSelectedDossier] = useState<AdminDossier | null>(null);
  const [reanalyzing, setReanalyzing] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [zoomedImg, setZoomedImg] = useState<string | null>(null);

  const load = useCallback(async (r?: AdminTimeRange) => {
    const targetRange = r ?? currentRange;
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.overview(targetRange, targetRange === 'custom' ? customDate : undefined);
      setOverview(res.overview);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '加载失败';
      setError(msg);
      adminNotify.error(msg, '概览大盘加载失败');
    } finally {
      setLoading(false);
    }
  }, [currentRange, customDate]);

  useEffect(() => {
    setCurrentRange(range);
  }, [range]);

  useEffect(() => {
    void load();
  }, [load, refreshTrigger]);

  const handleSelectRange = (r: AdminTimeRange) => {
    setCurrentRange(r);
    onRangeChange?.(r);
    if (r === currentRange) {
      void load(r);
    }
  };

  const openDossier = async (id: string) => {
    try {
      const res = await adminApi.getDossier(id);
      setSelectedDossier(res.dossier);
    } catch (err) {
      adminNotify.error(err instanceof Error ? err.message : '加载卷宗详情失败');
    }
  };

  const handleReanalyze = async (id: string) => {
    setReanalyzing(id);
    try {
      await adminApi.reanalyze(id);
      if (selectedDossier?.id === id) {
        const res = await adminApi.getDossier(id);
        setSelectedDossier(res.dossier);
      }
      await load();
      adminNotify.success('LLM 重新评估完成，诊断结果已更新');
    } catch (err) {
      adminNotify.error(err instanceof Error ? err.message : '重新评估失败');
    } finally {
      setReanalyzing(null);
    }
  };

  const handleUpdateDossierParams = async (
    id: string,
    updates: Partial<Pick<AdminDossier, 'auditStatus' | 'adminNotes'>>
  ) => {
    const res = await adminApi.updateDossier(id, updates);
    setSelectedDossier(res.dossier);
    await load();
  };

  const executeDelete = async () => {
    if (!deleteConfirmId) return;
    setDeleteLoading(true);
    try {
      await adminApi.deleteDossier(deleteConfirmId);
      adminNotify.success('卷宗已成功物理删除');
      setSelectedDossier(null);
      setDeleteConfirmId(null);
      await load();
    } catch (err) {
      adminNotify.error(err instanceof Error ? err.message : '删除失败');
    } finally {
      setDeleteLoading(false);
    }
  };

  if (loading && !overview) {
    return (
      <div className="flex h-64 items-center justify-center gap-2 text-muted-foreground text-xs">
        <Loader2 className="size-4 animate-spin text-primary" />
        <span>正在加载概览大盘...</span>
      </div>
    );
  }

  if (error && !overview) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-3 text-destructive text-xs">
        <AlertTriangle className="size-6" />
        <span>{error}</span>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          重试
        </Button>
      </div>
    );
  }

  const rangeLabel = RANGE_LABELS[currentRange] || '今日';

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* 数据大屏顶部横幅：柔和渐变光晕 + 实时脉冲 + 高亮时间切换 */}
      <div className="relative overflow-hidden rounded-xl border border-border/70 bg-gradient-to-r from-indigo-500/[0.08] via-cyan-500/[0.05] to-emerald-500/[0.08] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-10 -top-10 size-36 rounded-full bg-indigo-500/15 blur-3xl"
        />
        <div className="relative min-w-0 space-y-0.5">
          <div className="flex items-center gap-2">
            <h1 className="text-base font-bold tracking-tight text-foreground">
              概览大盘
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-mono text-emerald-600 dark:text-emerald-300">
              <span className="relative flex size-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full size-1.5 bg-emerald-500" />
              </span>
              LIVE
            </span>
          </div>
          <p className="text-xs text-muted-foreground truncate">
            全站流量脉搏、转化漏斗、受测者谱系与最新卷宗动态
          </p>
        </div>

        <div className="relative inline-flex items-center rounded-lg border border-border/70 bg-background/70 backdrop-blur-xs p-0.5 overflow-x-auto max-w-full">
          {TIME_RANGES.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => handleSelectRange(t.key)}
              className={cn(
                'h-7 rounded-md px-2.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer',
                currentRange === t.key
                  ? 'bg-gradient-to-r from-indigo-500 to-cyan-500 text-white shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* 1. 一体化 KPI 细线指标条 */}
      <DashboardMetrics overview={overview} rangeLabel={rangeLabel} />

      {/* 2. 近 7 天趋势 + 水平阶梯转化漏斗 */}
      <div className="grid gap-3 lg:grid-cols-12 w-full">
        <div className="lg:col-span-7 min-w-0">
          <DashboardTrendChart weekly={overview?.weekly ?? []} />
        </div>
        <div className="lg:col-span-5 min-w-0">
          <DashboardFunnel overview={overview} />
        </div>
      </div>

      {/* 3. 来源 / 地区 / 职业三栏分布 */}
      <DashboardDistribution overview={overview} rangeLabel={rangeLabel} />

      {/* 4. 审讯室 / 互动游戏 / 年龄结构 / 任务生态 / 子模块健康脉搏 */}
      <DashboardInsights
        overview={overview}
        rangeLabel={rangeLabel}
        onNavigate={onNavigateToTab}
      />

      {/* 5. 最新提交卷宗紧凑表 */}
      <SurfacePanel
        title={`${rangeLabel}最新提交卷宗`}
        description="点击任意一行直接查阅完整报告与自白"
        trailing={
          <div className="flex items-center gap-3 text-xs">
            {onNavigateToDossiers && (
              <button
                type="button"
                onClick={onNavigateToDossiers}
                className="inline-flex items-center gap-0.5 text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
              >
                <span>进入卷宗审阅</span>
                <ArrowUpRight className="size-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onNavigateToUsers}
              className="inline-flex items-center gap-0.5 text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
            >
              <span>用户画像</span>
              <ArrowUpRight className="size-3.5" />
            </button>
          </div>
        }
        bodyClassName="p-0"
      >
        {overview?.recent && overview.recent.length > 0 ? (
          <Table>
            <TableHeader className="bg-muted/25">
              <TableRow className="text-[11px] hover:bg-transparent">
                <TableHead className="h-9">填写人</TableHead>
                <TableHead className="h-9">题库卷宗</TableHead>
                <TableHead className="h-9 w-24">可信度</TableHead>
                <TableHead className="h-9 w-24">耗时</TableHead>
                <TableHead className="h-9 w-40">提交时间</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {overview.recent.map((d) => {
                const score = d.credibilityScore ?? 0;
                return (
                  <TableRow
                    key={d.id}
                    onClick={() => void openDossier(d.id)}
                    className="text-xs cursor-pointer hover:bg-muted/40"
                  >
                    <TableCell className="py-2.5 font-medium text-foreground">
                      {d.nickname || '匿名访客'}
                    </TableCell>
                    <TableCell className="py-2.5 text-muted-foreground truncate max-w-[260px]">
                      {getQuestionnaireName(d, overview.bankNames)}
                    </TableCell>
                    <TableCell className="py-2.5 font-mono tabular-nums">
                      <div className="flex items-center gap-2">
                        <div className="w-12 h-1.5 rounded-full bg-muted overflow-hidden hidden sm:block">
                          <div
                            className={cn(
                              'h-full rounded-full',
                              score >= 90
                                ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                                : score >= 70
                                  ? 'bg-gradient-to-r from-amber-500 to-orange-400'
                                  : 'bg-gradient-to-r from-rose-500 to-red-400'
                            )}
                            style={{ width: `${Math.max(4, Math.min(100, score))}%` }}
                          />
                        </div>
                        <span
                          className={cn(
                            'font-semibold',
                            score >= 90
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : score >= 70
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-destructive'
                          )}
                        >
                          {score}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="py-2.5 font-mono tabular-nums text-muted-foreground">
                      {formatDuration(d.durationSeconds)}
                    </TableCell>
                    <TableCell className="py-2.5 font-mono tabular-nums text-muted-foreground">
                      {formatTime(d.createdAt)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        ) : (
          <div className="h-28 flex items-center justify-center text-xs text-muted-foreground">
            {rangeLabel}暂无卷宗提交记录
          </div>
        )}
      </SurfacePanel>

      {/* Dossier Detail Modal */}
      {selectedDossier && (
        <DossierDetailModal
          dossier={selectedDossier}
          reanalyzingId={reanalyzing}
          onClose={() => setSelectedDossier(null)}
          onReanalyze={handleReanalyze}
          onUpdateParams={handleUpdateDossierParams}
          onDelete={(id) => setDeleteConfirmId(id)}
          onZoomImage={(url) => setZoomedImg(url)}
          onOpenLlmLogs={onNavigateToLlmLogs}
        />
      )}

      {/* Image Zoom Lightbox Overlay */}
      {zoomedImg && (
        <AdminImageLightbox imageUrl={zoomedImg} onClose={() => setZoomedImg(null)} />
      )}

      {/* 物理删除确认弹窗 */}
      <Dialog
        open={Boolean(deleteConfirmId)}
        onOpenChange={(open) => !open && setDeleteConfirmId(null)}
      >
        <DialogContent layer="critical" className="sm:max-w-md">
          <DialogHeader className="pe-8">
            <DialogTitle>物理删除卷宗记录</DialogTitle>
            <DialogDescription>
              确认物理删除该条卷宗数据？删除后该测评记录不可恢复。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setDeleteConfirmId(null)}
              disabled={deleteLoading}
            >
              取消
            </Button>
            <Button
              variant="destructive"
              onClick={executeDelete}
              disabled={deleteLoading}
            >
              {deleteLoading ? '正在删除...' : '确认删除'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Dashboard;
