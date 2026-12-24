import React, { useEffect, useMemo } from 'react';
import { ArrowUpRight, Flame, Gamepad2, Mail, Siren, Terminal } from 'lucide-react';
import { echarts, type EChartsOption } from './echartsCore';
import type { AdminOverview } from '../../adminTypes';
import { useEChartsInstance } from './useECharts';
import { cn } from '../../lib/utils';

interface DashboardInsightsProps {
  overview: AdminOverview | null;
  rangeLabel: string;
  onNavigate?: (tab: 'interrogation' | 'echoes' | 'mailbox' | 'llm_logs' | 'tasks') => void;
}

const AGE_ORDER = ['18-25', '26-30', '31-40', '41-50', '50+', '未填/其他'];

const TASK_CATEGORY_LABELS: Record<string, string> = {
  subconscious: '潜意识',
  dream: '梦境',
  shadow: '暗影',
  persona: '面具',
};

/**
 * 数据大屏第二层：
 * 1) 审讯室 & 互动小游戏实时态势（补全此前后台盲区）
 * 2) 受测者年龄结构 ECharts 发光柱状图
 * 3) 任务生态 + 卷宗审核健康 + 回响/信箱/LLM 24h 子模块脉搏
 */
export const DashboardInsights: React.FC<DashboardInsightsProps> = ({
  overview,
  rangeLabel,
  onNavigate,
}) => {
  const ageChart = useEChartsInstance();
  const taskChart = useEChartsInstance();

  const interrogation = overview?.interrogationStats;
  const games = overview?.gameStats;
  const pulse = overview?.modulePulse;

  const ageData = useMemo(() => {
    const raw = overview?.ageDistribution ?? [];
    const map = new Map(raw.map((item) => [item.group, item.count]));
    return AGE_ORDER.map((group) => ({ group, count: map.get(group) ?? 0 }));
  }, [overview?.ageDistribution]);

  const hasAgeData = ageData.some((item) => item.count > 0);

  useEffect(() => {
    const chart = ageChart.chartInstance.current;
    if (!chart || !hasAgeData) return;

    const option: EChartsOption = {
      backgroundColor: 'transparent',
      animationDuration: 600,
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: ageChart.theme.tooltipBg,
        borderColor: 'rgba(139, 92, 246, 0.35)',
        borderWidth: 1,
        textStyle: { color: ageChart.theme.tooltipText, fontSize: 12 },
        formatter: '{b}<br/><b>{c}</b> 份卷宗',
      },
      grid: { top: 18, right: 10, bottom: 4, left: 6, containLabel: true },
      xAxis: {
        type: 'category',
        data: ageData.map((d) => d.group),
        axisLine: { lineStyle: { color: ageChart.theme.axisLineColor } },
        axisTick: { show: false },
        axisLabel: { color: ageChart.theme.subTextColor, fontSize: 10 },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        splitLine: { lineStyle: { color: ageChart.theme.splitLineColor, type: 'dashed' } },
        axisLabel: { color: ageChart.theme.subTextColor, fontSize: 10 },
      },
      series: [
        {
          type: 'bar',
          barMaxWidth: 28,
          data: ageData.map((d) => d.count),
          itemStyle: {
            borderRadius: [6, 6, 0, 0],
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: '#d946ef' },
              { offset: 0.55, color: '#8b5cf6' },
              { offset: 1, color: '#6366f1' },
            ]),
          },
          label: {
            show: true,
            position: 'top',
            fontSize: 10,
            fontFamily: 'monospace',
            color: ageChart.theme.subTextColor,
            formatter: (p: { value?: unknown }) => (Number(p.value) > 0 ? String(p.value) : ''),
          },
        },
      ],
    };

    chart.setOption(option, true);
  }, [ageData, hasAgeData, ageChart.chartInstance, ageChart.theme]);

  const taskData = useMemo(() => {
    const raw = overview?.taskStats ?? [];
    return raw.map((item) => ({
      name: TASK_CATEGORY_LABELS[item.category] || item.category,
      accepted: item.accepted,
      completed: item.completed,
    }));
  }, [overview?.taskStats]);

  const hasTaskData = taskData.some((item) => item.accepted > 0 || item.completed > 0);

  useEffect(() => {
    const chart = taskChart.chartInstance.current;
    if (!chart || !hasTaskData) return;

    const option: EChartsOption = {
      backgroundColor: 'transparent',
      animationDuration: 600,
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: taskChart.theme.tooltipBg,
        borderColor: 'rgba(245, 158, 11, 0.35)',
        borderWidth: 1,
        textStyle: { color: taskChart.theme.tooltipText, fontSize: 12 },
      },
      legend: {
        top: 0,
        right: 0,
        icon: 'roundRect',
        itemWidth: 10,
        itemHeight: 4,
        textStyle: { color: taskChart.theme.subTextColor, fontSize: 10 },
      },
      grid: { top: 26, right: 8, bottom: 4, left: 6, containLabel: true },
      xAxis: {
        type: 'category',
        data: taskData.map((d) => d.name),
        axisLine: { lineStyle: { color: taskChart.theme.axisLineColor } },
        axisTick: { show: false },
        axisLabel: { color: taskChart.theme.subTextColor, fontSize: 10 },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        splitLine: { lineStyle: { color: taskChart.theme.splitLineColor, type: 'dashed' } },
        axisLabel: { color: taskChart.theme.subTextColor, fontSize: 10 },
      },
      series: [
        {
          name: '接取',
          type: 'bar',
          barMaxWidth: 16,
          itemStyle: {
            borderRadius: [4, 4, 0, 0],
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: '#38bdf8' },
              { offset: 1, color: '#6366f1' },
            ]),
          },
          data: taskData.map((d) => d.accepted),
        },
        {
          name: '完成',
          type: 'bar',
          barMaxWidth: 16,
          itemStyle: {
            borderRadius: [4, 4, 0, 0],
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: '#fbbf24' },
              { offset: 1, color: '#f97316' },
            ]),
          },
          data: taskData.map((d) => d.completed),
        },
      ],
    };

    chart.setOption(option, true);
  }, [taskData, hasTaskData, taskChart.chartInstance, taskChart.theme]);

  const qcOpens = games?.totalQuickChoiceOpens ?? 0;
  const qcDone = games?.totalQuickChoiceCompletes ?? 0;
  const qcRate = qcOpens > 0 ? Math.min(100, Math.round((qcDone / qcOpens) * 100)) : 0;

  const ddOpens = games?.totalDailyDrawOpens ?? 0;
  const ddDone = games?.totalDailyDrawDraws ?? 0;
  const ddRate = ddOpens > 0 ? Math.min(100, Math.round((ddDone / ddOpens) * 100)) : 0;

  const auditList = overview?.auditDistribution ?? [];
  const auditTotal = auditList.reduce((s, i) => s + i.count, 0);
  const auditApproved = auditList.find((i) => i.status === 'approved')?.count ?? 0;
  const auditFlagged = auditList.find((i) => i.status === 'flagged')?.count ?? 0;
  const auditPending = Math.max(0, auditTotal - auditApproved - auditFlagged);

  const totalItr = interrogation?.totalSessions ?? 0;
  const itrActivePct = totalItr > 0 ? Math.round(((interrogation?.activeSessions ?? 0) / totalItr) * 100) : 0;
  const itrExhaustedPct = totalItr > 0 ? Math.round(((interrogation?.exhaustedSessions ?? 0) / totalItr) * 100) : 0;
  const itrSummarizedPct = Math.max(0, totalItr > 0 ? 100 - itrActivePct - itrExhaustedPct : 0);

  return (
    <div className="space-y-3 w-full">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 w-full">
        {/* 1. 审讯室 + 互动小游戏双核态势（补全后台盲区） */}
        <section className="lg:col-span-5 relative overflow-hidden rounded-xl border border-border/70 bg-card/85 backdrop-blur-xs flex flex-col shadow-xs">
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-rose-500 via-fuchsia-500 to-amber-400"
          />
          <header className="px-4 py-3 border-b border-border/50 flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <h2 className="text-[13px] font-semibold tracking-tight text-foreground truncate">
                审讯室与互动小游戏
              </h2>
              <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                新增玩法实时活跃与完赛转化监测
              </p>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('interrogation')}
                className="inline-flex items-center gap-0.5 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
              >
                <span>配置</span>
                <ArrowUpRight className="size-3" />
              </button>
            )}
          </header>

          <div className="p-4 flex-1 flex flex-col justify-between gap-4">
            {/* 审讯室块 */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                  <span className="flex size-5 items-center justify-center rounded bg-rose-500/15 text-rose-600 dark:text-rose-300">
                    <Siren className="size-3" />
                  </span>
                  审讯室
                </span>
                <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                  {rangeLabel}新增 {interrogation?.periodSessions ?? 0} 场 · {interrogation?.periodMessages ?? 0} 条消息
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center">
                {[
                  { label: '累计会话', value: totalItr, tone: 'text-foreground' },
                  { label: '已总结', value: interrogation?.summarizedSessions ?? 0, tone: 'text-emerald-600 dark:text-emerald-300' },
                  { label: '累计消息', value: interrogation?.totalMessages ?? 0, tone: 'text-fuchsia-600 dark:text-fuchsia-300' },
                  { label: '均轮次', value: interrogation?.avgTurns ?? 0, tone: 'text-amber-600 dark:text-amber-300' },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-lg bg-muted/40 border border-border/50 px-2 py-2">
                    <div className={cn('font-mono text-sm font-bold tabular-nums', stat.tone)}>
                      {typeof stat.value === 'number' ? stat.value.toLocaleString() : stat.value}
                    </div>
                    <div className="text-[10px] text-muted-foreground mt-0.5 truncate">{stat.label}</div>
                  </div>
                ))}
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-muted-foreground">
                  <span>审讯中 {interrogation?.activeSessions ?? 0}</span>
                  <span>已问完 {interrogation?.exhaustedSessions ?? 0}</span>
                  <span>已总结 {interrogation?.summarizedSessions ?? 0}</span>
                </div>
                <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-muted/70">
                  <div className="bg-rose-500 h-full transition-all duration-700" style={{ width: `${itrActivePct}%` }} />
                  <div className="bg-amber-400 h-full transition-all duration-700" style={{ width: `${itrExhaustedPct}%` }} />
                  <div className="bg-emerald-500 h-full transition-all duration-700" style={{ width: `${itrSummarizedPct}%` }} />
                </div>
              </div>
            </div>

            {/* 互动小游戏块 */}
            <div className="pt-3 border-t border-border/50 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                  <span className="flex size-5 items-center justify-center rounded bg-amber-500/15 text-amber-600 dark:text-amber-300">
                    <Gamepad2 className="size-3" />
                  </span>
                  互动小游戏
                </span>
                <span className="text-[10px] text-muted-foreground">
                  {qcOpens + ddOpens === 0 ? '新埋点已上线，待积累样本' : '累计打开 / 完成转化'}
                </span>
              </div>

              <div className="space-y-2">
                <div className="space-y-1">
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="text-foreground font-medium">3 秒潜意识二选一</span>
                    <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                      开 <strong className="text-foreground">{qcOpens}</strong> · 完 <strong className="text-fuchsia-600 dark:text-fuchsia-300">{qcDone}</strong> ({qcRate}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-muted/70 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-400 transition-all duration-700"
                      style={{ width: `${qcDone > 0 ? Math.max(4, qcRate) : 0}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="text-foreground font-medium">午夜暗金抽签</span>
                    <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                      开 <strong className="text-foreground">{ddOpens}</strong> · 抽 <strong className="text-amber-600 dark:text-amber-300">{ddDone}</strong> ({ddRate}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-muted/70 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-400 transition-all duration-700"
                      style={{ width: `${ddDone > 0 ? Math.max(4, ddRate) : 0}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. 受测者年龄分布（ECharts 发光柱状图） */}
        <section className="lg:col-span-3 relative overflow-hidden rounded-xl border border-border/70 bg-card/85 backdrop-blur-xs flex flex-col shadow-xs">
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-fuchsia-500 via-violet-500 to-indigo-500"
          />
          <header className="px-4 py-3 border-b border-border/50 flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <h2 className="text-[13px] font-semibold tracking-tight text-foreground truncate">
                年龄结构分布
              </h2>
              <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                {rangeLabel}受测者画像分桶
              </p>
            </div>
          </header>
          <div className="p-4 flex-1 min-w-0 flex items-center">
            {!hasAgeData ? (
              <div className="h-52 w-full flex items-center justify-center text-xs text-muted-foreground">
                {rangeLabel}暂无年龄样本
              </div>
            ) : (
              <div ref={ageChart.containerRef} className="w-full h-52" />
            )}
          </div>
        </section>

        {/* 3. 任务生态对比柱图 + 审核健康条 */}
        <section className="lg:col-span-4 relative overflow-hidden rounded-xl border border-border/70 bg-card/85 backdrop-blur-xs flex flex-col shadow-xs">
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-sky-500 via-amber-400 to-orange-500"
          />
          <header className="px-4 py-3 border-b border-border/50 flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <h2 className="text-[13px] font-semibold tracking-tight text-foreground truncate">
                任务生态与审核健康
              </h2>
              <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                {rangeLabel}各维度接取与完成对比
              </p>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="inline-flex items-center gap-0.5 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
              >
                <span>任务</span>
                <ArrowUpRight className="size-3" />
              </button>
            )}
          </header>
          <div className="p-4 flex-1 flex flex-col justify-between gap-3 min-w-0">
            {!hasTaskData ? (
              <div className="h-40 w-full flex items-center justify-center text-xs text-muted-foreground">
                {rangeLabel}暂无任务接取记录
              </div>
            ) : (
              <div ref={taskChart.containerRef} className="w-full h-40" />
            )}

            {auditTotal > 0 && (
              <div className="pt-2.5 border-t border-border/50 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <span className="size-1.5 rounded-full bg-emerald-500" />
                    通过 {auditApproved}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="size-1.5 rounded-full bg-sky-500" />
                    待审 {auditPending}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="size-1.5 rounded-full bg-rose-500" />
                    标记 {auditFlagged}
                  </span>
                </div>
                <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-muted/70">
                  <div className="bg-emerald-500 h-full transition-all duration-700" style={{ width: `${(auditApproved / auditTotal) * 100}%` }} />
                  <div className="bg-sky-500 h-full transition-all duration-700" style={{ width: `${(auditPending / auditTotal) * 100}%` }} />
                  <div className="bg-rose-500 h-full transition-all duration-700" style={{ width: `${(auditFlagged / auditTotal) * 100}%` }} />
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* 子模块运营脉搏条：回响池 / 暗室信箱 / LLM 24h 健康 */}
      {pulse && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            {
              key: 'echoes' as const,
              icon: Flame,
              label: '深夜回响池',
              value: pulse.echoesTotal.toLocaleString(),
              sub: `共鸣 ${pulse.echoesResonances.toLocaleString()} · 待审 ${pulse.echoesPending}`,
              accent: 'from-orange-500/15 to-rose-500/10 border-orange-500/25 text-orange-600 dark:text-orange-300',
              alert: pulse.echoesPending > 0,
            },
            {
              key: 'mailbox' as const,
              icon: Mail,
              label: '暗室私密信箱',
              value: pulse.mailboxTotal.toLocaleString(),
              sub: `未读待处理 ${pulse.mailboxPending}`,
              accent: 'from-indigo-500/15 to-sky-500/10 border-indigo-500/25 text-indigo-600 dark:text-indigo-300',
              alert: pulse.mailboxPending > 0,
            },
            {
              key: 'llm_logs' as const,
              icon: Terminal,
              label: 'LLM 24h 调用健康',
              value: pulse.llmCalls24h.toLocaleString(),
              sub: `异常 ${pulse.llmErrors24h} · 均耗 ${pulse.llmAvgDurationMs24h > 0 ? `${(pulse.llmAvgDurationMs24h / 1000).toFixed(1)}s` : '—'}`,
              accent:
                pulse.llmErrors24h > 0
                  ? 'from-rose-500/15 to-red-500/10 border-rose-500/30 text-rose-600 dark:text-rose-300'
                  : 'from-emerald-500/15 to-teal-500/10 border-emerald-500/25 text-emerald-600 dark:text-emerald-300',
              alert: pulse.llmErrors24h > 0,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onNavigate?.(item.key)}
                className={cn(
                  'rounded-xl border bg-gradient-to-r px-4 py-3 flex items-center justify-between gap-3 text-start transition-all hover:shadow-sm cursor-pointer',
                  item.accent
                )}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-background/70 border border-current/20">
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-foreground/80 flex items-center gap-1.5">
                      <span>{item.label}</span>
                      {item.alert && (
                        <span className="size-1.5 rounded-full bg-rose-500 animate-pulse" />
                      )}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-muted-foreground truncate mt-0.5">
                      {item.sub}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <strong className="font-mono text-lg font-bold tabular-nums text-foreground">
                    {item.value}
                  </strong>
                  <ArrowUpRight className="size-3.5 text-muted-foreground" />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default DashboardInsights;
