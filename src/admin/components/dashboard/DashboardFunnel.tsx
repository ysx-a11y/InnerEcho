import React, { useMemo } from 'react';
import type { AdminOverview } from '../../adminTypes';
import { cn } from '../../lib/utils';

interface DashboardFunnelProps {
  overview: AdminOverview | null;
}

/**
 * 炫彩流光阶梯转化漏斗：
 * 蓝→靛→紫→青→翠五段渐变，居中收束呈现漏斗形态，直读每步留存与末端转化。
 */
export const DashboardFunnel: React.FC<DashboardFunnelProps> = ({ overview }) => {
  const currentPeriod = overview?.selectedPeriod || overview?.today;
  const visitors = currentPeriod?.visitors ?? 0;
  const users = currentPeriod?.users ?? 0;
  const dossiers = currentPeriod?.dossiers ?? 0;
  const uniquePeople = currentPeriod?.uniquePeople ?? 0;
  const cardExports = overview?.eventStats?.find((e) => e.eventType === 'export_card');
  const cardExporters = cardExports?.devices ?? 0;

  const ratePct = (count: number) =>
    visitors > 0 ? Math.min(100, (count / visitors) * 100) : 0;

  const steps = useMemo(
    () => [
      {
        index: '01',
        name: '探索访客',
        desc: '进入首页',
        count: visitors,
        unit: '人',
        pct: visitors > 0 ? 100 : 0,
        bar: 'from-blue-500 to-indigo-500',
        glow: 'shadow-[0_0_12px_rgba(99,102,241,0.35)]',
        badge: 'text-indigo-600 dark:text-indigo-300',
      },
      {
        index: '02',
        name: '身份登记',
        desc: '录入职业与人设',
        count: users,
        unit: '人',
        pct: ratePct(users),
        bar: 'from-indigo-500 to-violet-500',
        glow: 'shadow-[0_0_12px_rgba(139,92,246,0.35)]',
        badge: 'text-violet-600 dark:text-violet-300',
      },
      {
        index: '03',
        name: '卷宗完成',
        desc: '生成深度分析',
        count: dossiers,
        unit: '份',
        pct: ratePct(dossiers),
        bar: 'from-violet-500 to-fuchsia-500',
        glow: 'shadow-[0_0_12px_rgba(217,70,239,0.32)]',
        badge: 'text-fuchsia-600 dark:text-fuchsia-300',
      },
      {
        index: '04',
        name: '独立受测',
        desc: '去重自白人数',
        count: uniquePeople,
        unit: '人',
        pct: ratePct(uniquePeople),
        bar: 'from-cyan-500 to-sky-400',
        glow: 'shadow-[0_0_12px_rgba(6,182,212,0.32)]',
        badge: 'text-cyan-600 dark:text-cyan-300',
      },
      {
        index: '05',
        name: '导出海报',
        desc: '生成角色卡片',
        count: cardExporters,
        unit: '人',
        pct: ratePct(cardExporters),
        bar: 'from-emerald-500 to-teal-400',
        glow: 'shadow-[0_0_12px_rgba(16,185,129,0.35)]',
        badge: 'text-emerald-600 dark:text-emerald-300',
      },
    ],
    [visitors, users, dossiers, uniquePeople, cardExporters]
  );

  const overallRate = visitors > 0 ? ((cardExporters / visitors) * 100).toFixed(1) : '0.0';

  return (
    <section className="relative overflow-hidden rounded-xl border border-border/70 bg-card/85 backdrop-blur-xs flex flex-col h-full shadow-xs">
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-blue-500 via-fuchsia-500 to-emerald-400"
      />
      <header className="px-4 py-3 border-b border-border/50 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h2 className="text-[13px] font-semibold tracking-tight text-foreground truncate">
            全链路转化漏斗
          </h2>
          <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
            从首次访问到生成角色卡海报
          </p>
        </div>
        <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-mono tabular-nums text-emerald-600 dark:text-emerald-300">
          末端转化 {overallRate}%
        </span>
      </header>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3 min-h-[256px]">
        {steps.map((step) => {
          const widthPct = step.count > 0 ? Math.max(8, step.pct) : 0;
          return (
            <div key={step.index} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <div className="flex items-baseline gap-2 min-w-0">
                  <span className="font-mono text-[10px] text-muted-foreground/75 tabular-nums">
                    {step.index}
                  </span>
                  <span className="font-semibold text-foreground truncate">{step.name}</span>
                  <span className="text-[11px] text-muted-foreground hidden sm:inline truncate">
                    {step.desc}
                  </span>
                </div>
                <div className="flex items-baseline gap-2 font-mono tabular-nums shrink-0">
                  <strong className="text-foreground font-semibold">
                    {step.count.toLocaleString()}
                    <span className="text-[10px] font-normal text-muted-foreground ml-0.5">
                      {step.unit}
                    </span>
                  </strong>
                  <span className={cn('w-10 text-right text-[11px] font-semibold', step.badge)}>
                    {step.pct.toFixed(0)}%
                  </span>
                </div>
              </div>
              <div className="h-2.5 w-full rounded-full bg-muted/70 overflow-hidden flex items-center justify-center p-[1px]">
                <div
                  className={cn(
                    'h-full rounded-full bg-gradient-to-r transition-all duration-700',
                    step.bar,
                    step.count > 0 && step.glow
                  )}
                  style={{ width: `${widthPct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
