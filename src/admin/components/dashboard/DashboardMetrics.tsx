import React, { useMemo } from 'react';
import { Eye, FileCheck2, ImageDown, ShieldCheck, Users } from 'lucide-react';
import type { AdminOverview } from '../../adminTypes';
import { cn } from '../../lib/utils';

interface DashboardMetricsProps {
  overview: AdminOverview | null;
  rangeLabel: string;
}

interface MetricCardSpec {
  key: string;
  label: string;
  value: string | number;
  unit?: string;
  hint: string;
  progress?: number;
  icon: React.ComponentType<{ className?: string }>;
  topBar: string;
  glow: string;
  iconBg: string;
  valueClass: string;
  barFill: string;
}

/**
 * 概览大盘「数据大屏」KPI 矩阵：
 * 五色宝石强调 + 顶部渐变光带 + 柔和环境光晕 + 进度条，明暗双主题均通透醒目。
 */
export const DashboardMetrics: React.FC<DashboardMetricsProps> = ({ overview, rangeLabel }) => {
  const currentPeriod = overview?.selectedPeriod || overview?.today;
  const cardExports = overview?.eventStats?.find((e) => e.eventType === 'export_card');

  const totalDossiers = overview?.totals.dossiers ?? 0;
  const totalUsers = overview?.totals.users ?? 0;
  const periodTasksCompleted = overview?.tasksCompleted ?? 0;

  const visits = currentPeriod?.visits ?? 0;
  const visitors = currentPeriod?.visitors ?? 0;
  const users = currentPeriod?.users ?? 0;
  const dossiers = currentPeriod?.dossiers ?? 0;
  const uniquePeople = currentPeriod?.uniquePeople ?? 0;
  const exports = cardExports?.count ?? 0;
  const cardExporters = cardExports?.devices ?? 0;

  const quality = useMemo(() => {
    const recent = overview?.recent ?? [];
    const avgCred =
      recent.length > 0
        ? Math.round(
            recent.reduce((acc, item) => acc + (item.credibilityScore || 0), 0) / recent.length
          )
        : 0;

    const depthList = overview?.depthDistribution ?? [];
    const totalDepth = depthList.reduce((acc, item) => acc + item.count, 0);
    const deepCount = depthList
      .filter((item) => item.rating === 'deep' || item.rating === 'medium')
      .reduce((acc, item) => acc + item.count, 0);
    const deepRate = totalDepth > 0 ? Math.round((deepCount / totalDepth) * 100) : 0;

    const auditList = overview?.auditDistribution ?? [];
    const totalAudit = auditList.reduce((acc, item) => acc + item.count, 0);
    const flaggedCount = auditList
      .filter((item) => item.status === 'flagged')
      .reduce((acc, item) => acc + item.count, 0);
    const cleanRate =
      totalAudit > 0 ? Math.round(((totalAudit - flaggedCount) / totalAudit) * 100) : 0;

    const convNum = visitors > 0 ? (dossiers / visitors) * 100 : 0;
    const exportNum = visitors > 0 ? (cardExporters / visitors) * 100 : 0;

    return {
      avgCred,
      deepRate,
      cleanRate,
      convNum,
      convRate: convNum.toFixed(1),
      exportNum,
      exportRate: exportNum.toFixed(1),
    };
  }, [overview, visitors, dossiers, cardExporters]);

  const cards: MetricCardSpec[] = [
    {
      key: 'visits',
      label: `${rangeLabel}访问量 (PV)`,
      value: visits,
      hint: `独立访客 ${visitors.toLocaleString()} 人`,
      progress: visits > 0 ? Math.min(100, Math.round((visitors / visits) * 100)) : 0,
      icon: Eye,
      topBar: 'from-indigo-500 via-blue-500 to-sky-400',
      glow: 'bg-indigo-500/18 dark:bg-indigo-500/24',
      iconBg: 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-300 border-indigo-500/25',
      valueClass: 'text-indigo-700 dark:text-indigo-200',
      barFill: 'from-indigo-500 to-sky-400',
    },
    {
      key: 'dossiers',
      label: `${rangeLabel}归档卷宗`,
      value: dossiers,
      unit: '份',
      hint: `受测 ${uniquePeople.toLocaleString()} 人 · 转化 ${quality.convRate}%`,
      progress: Math.min(100, quality.convNum),
      icon: FileCheck2,
      topBar: 'from-cyan-500 via-sky-500 to-teal-400',
      glow: 'bg-cyan-500/18 dark:bg-cyan-500/24',
      iconBg: 'bg-cyan-500/12 text-cyan-600 dark:text-cyan-300 border-cyan-500/25',
      valueClass: 'text-cyan-700 dark:text-cyan-200',
      barFill: 'from-cyan-500 to-teal-400',
    },
    {
      key: 'users',
      label: `${rangeLabel}新增会员`,
      value: users,
      unit: '人',
      hint: `完成任务 ${periodTasksCompleted.toLocaleString()} 次`,
      progress: totalUsers > 0 ? Math.min(100, Math.max(users > 0 ? 10 : 0, Math.round((users / Math.max(1, totalUsers)) * 400))) : 0,
      icon: Users,
      topBar: 'from-violet-500 via-purple-500 to-fuchsia-400',
      glow: 'bg-violet-500/18 dark:bg-violet-500/24',
      iconBg: 'bg-violet-500/12 text-violet-600 dark:text-violet-300 border-violet-500/25',
      valueClass: 'text-violet-700 dark:text-violet-200',
      barFill: 'from-violet-500 to-fuchsia-400',
    },
    {
      key: 'exports',
      label: `${rangeLabel}海报导出`,
      value: exports,
      unit: '张',
      hint: `导出转化 ${quality.exportRate}%`,
      progress: Math.min(100, quality.exportNum),
      icon: ImageDown,
      topBar: 'from-amber-500 via-orange-500 to-rose-400',
      glow: 'bg-amber-500/18 dark:bg-amber-500/24',
      iconBg: 'bg-amber-500/12 text-amber-600 dark:text-amber-300 border-amber-500/25',
      valueClass: 'text-amber-700 dark:text-amber-200',
      barFill: 'from-amber-500 to-rose-400',
    },
    {
      key: 'credibility',
      label: `${rangeLabel}平均可信度`,
      value: quality.avgCred > 0 ? quality.avgCred : '—',
      unit: quality.avgCred > 0 ? '分' : undefined,
      hint: `深潜 ${quality.deepRate}% · 合规 ${quality.cleanRate}%`,
      progress: quality.avgCred,
      icon: ShieldCheck,
      topBar:
        quality.avgCred > 0 && quality.avgCred < 60
          ? 'from-rose-500 via-red-500 to-orange-400'
          : 'from-emerald-500 via-teal-500 to-cyan-400',
      glow:
        quality.avgCred > 0 && quality.avgCred < 60
          ? 'bg-rose-500/18 dark:bg-rose-500/24'
          : 'bg-emerald-500/18 dark:bg-emerald-500/24',
      iconBg:
        quality.avgCred > 0 && quality.avgCred < 60
          ? 'bg-rose-500/12 text-rose-600 dark:text-rose-300 border-rose-500/25'
          : 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300 border-emerald-500/25',
      valueClass:
        quality.avgCred > 0 && quality.avgCred < 60
          ? 'text-rose-600 dark:text-rose-300'
          : 'text-emerald-700 dark:text-emerald-200',
      barFill:
        quality.avgCred > 0 && quality.avgCred < 60
          ? 'from-rose-500 to-orange-400'
          : 'from-emerald-500 to-cyan-400',
    },
  ];

  return (
    <div className="space-y-2.5 w-full">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.key}
              className="relative overflow-hidden rounded-xl border border-border/70 bg-card/85 backdrop-blur-xs p-3.5 sm:p-4 shadow-xs transition-all hover:border-border hover:shadow-sm"
            >
              {/* 顶部渐变光带 */}
              <div
                aria-hidden="true"
                className={cn('absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r', card.topBar)}
              />
              {/* 右上角柔和环境光晕 */}
              <div
                aria-hidden="true"
                className={cn(
                  'pointer-events-none absolute -top-8 -right-8 size-24 rounded-full blur-2xl',
                  card.glow
                )}
              />

              <div className="relative flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-muted-foreground truncate">
                  {card.label}
                </span>
                <span
                  className={cn(
                    'flex size-7 shrink-0 items-center justify-center rounded-lg border',
                    card.iconBg
                  )}
                >
                  <Icon className="size-3.5" />
                </span>
              </div>

              <div className="relative mt-2.5 flex items-baseline gap-1 min-w-0">
                <strong
                  className={cn(
                    'text-2xl sm:text-[28px] font-bold tracking-tight font-mono tabular-nums leading-none',
                    card.valueClass
                  )}
                >
                  {typeof card.value === 'number' ? card.value.toLocaleString() : card.value}
                </strong>
                {card.unit && (
                  <span className="text-xs text-muted-foreground shrink-0">{card.unit}</span>
                )}
              </div>

              {/* 纤细渐变比例条 */}
              <div className="relative mt-3 h-1 w-full rounded-full bg-muted/80 overflow-hidden">
                <div
                  className={cn('h-full rounded-full bg-gradient-to-r transition-all duration-700', card.barFill)}
                  style={{ width: `${Math.max(card.progress && card.progress > 0 ? 4 : 0, card.progress ?? 0)}%` }}
                />
              </div>

              <div className="relative mt-2 text-[11px] text-muted-foreground truncate">
                {card.hint}
              </div>
            </div>
          );
        })}
      </div>

      {/* 全站累积底座条 */}
      <div className="px-3.5 py-2 rounded-lg border border-border/60 bg-gradient-to-r from-indigo-500/[0.06] via-cyan-500/[0.04] to-emerald-500/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 font-mono tabular-nums">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-cyan-500" />
            累计卷宗 <strong className="text-foreground font-semibold">{totalDossiers.toLocaleString()}</strong> 份
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-violet-500" />
            累计会员 <strong className="text-foreground font-semibold">{totalUsers.toLocaleString()}</strong> 人
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-indigo-500" />
            累计题库 <strong className="text-foreground font-semibold">{(overview?.totals.banks ?? 0).toLocaleString()}</strong> 套
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-amber-500" />
            累计完成任务 <strong className="text-foreground font-semibold">{(overview?.totalTasksCompleted ?? 0).toLocaleString()}</strong> 次
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px]">
          <span className="relative flex size-1.5 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full size-1.5 bg-emerald-500" />
          </span>
          <span>{rangeLabel}实时聚合</span>
        </span>
      </div>
    </div>
  );
};

export default DashboardMetrics;
