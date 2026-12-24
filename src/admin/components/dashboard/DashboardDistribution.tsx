import React, { useEffect, useMemo } from 'react';
import { echarts, type EChartsOption } from './echartsCore';
import type { AdminOverview } from '../../adminTypes';
import { useEChartsInstance } from './useECharts';
import { cn } from '../../lib/utils';

interface DashboardDistributionProps {
  overview: AdminOverview | null;
  rangeLabel?: string;
}

const DONUT_PALETTE = ['#6366f1', '#06b6d4', '#10b981', '#8b5cf6', '#f59e0b', '#f43f5e'];

function formatReferrerLabel(raw: string): string {
  if (!raw || raw === 'direct' || raw === '直接访问 / 无来源') return '直接访问 / 书签';
  if (raw === 't.co') return 'Twitter / X (t.co)';
  if (raw === 'secret.neural-node.xyz') return '本站私密直链';
  if (raw === 'sync_scan') return '二维码扫码唤醒';
  if (raw.includes('weixin') || raw.includes('qq.com')) return '微信 / QQ 社群';
  if (raw.includes('bing.com')) return '必应搜索 (Bing)';
  if (raw.includes('google.com')) return '谷歌搜索 (Google)';
  if (raw === 'share') return '角色卡海报裂变';
  return raw;
}

interface RankRow {
  key: string;
  label: string;
  count: number;
  unit: string;
}

const RankList: React.FC<{
  rows: RankRow[];
  emptyText: string;
  barGradient: string;
  rankActiveClass: string;
}> = ({ rows, emptyText, barGradient, rankActiveClass }) => {
  const total = rows.reduce((s, r) => s + r.count, 0) || 1;
  if (rows.length === 0) {
    return (
      <div className="h-48 flex items-center justify-center text-xs text-muted-foreground">
        {emptyText}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {rows.map((row, idx) => {
        const pct = Math.round((row.count / total) * 100);
        return (
          <div key={row.key} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={cn(
                    'inline-flex size-4.5 shrink-0 items-center justify-center rounded text-[10px] font-mono font-semibold tabular-nums',
                    idx < 3 ? rankActiveClass : 'bg-muted text-muted-foreground'
                  )}
                >
                  {idx + 1}
                </span>
                <span className="text-foreground font-medium truncate" title={row.label}>
                  {row.label}
                </span>
              </div>
              <span className="font-mono text-[11px] tabular-nums shrink-0">
                <strong className="text-foreground font-semibold">{row.count.toLocaleString()}</strong>
                <span className="text-muted-foreground ml-1">
                  {row.unit} · {pct}%
                </span>
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-muted/70 overflow-hidden">
              <div
                className={cn('h-full rounded-full bg-gradient-to-r transition-all duration-700', barGradient)}
                style={{ width: `${Math.max(4, pct)}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};

/**
 * 全域多维分布「数据大屏」三联卡：
 * 左卡 ECharts 环形饼图 + 右侧双色阶渐变榜单，形成视觉节奏感。
 */
export const DashboardDistribution: React.FC<DashboardDistributionProps> = ({
  overview,
  rangeLabel = '当前时段',
}) => {
  const { containerRef, chartInstance, theme } = useEChartsInstance();

  const referrerRows = useMemo<RankRow[]>(
    () =>
      (overview?.referrerLinks ?? [])
        .filter((i) => i.count > 0)
        .slice(0, 6)
        .map((i, idx) => ({
          key: `${i.referrer}-${idx}`,
          label: formatReferrerLabel(i.referrer),
          count: i.count,
          unit: '次',
        })),
    [overview?.referrerLinks]
  );

  const referrerTotal = useMemo(
    () => referrerRows.reduce((sum, r) => sum + r.count, 0),
    [referrerRows]
  );

  useEffect(() => {
    const chart = chartInstance.current;
    if (!chart || referrerRows.length === 0) return;

    const option: EChartsOption = {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'item',
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        borderWidth: 1,
        textStyle: { color: theme.tooltipText, fontSize: 12 },
        formatter: '{b}<br/><b>{c}</b> 次 ({d}%)',
      },
      series: [
        {
          type: 'pie',
          radius: ['58%', '84%'],
          center: ['50%', '50%'],
          avoidLabelOverlap: true,
          padAngle: 2,
          itemStyle: {
            borderRadius: 5,
            borderColor: theme.isDark ? '#0f172a' : '#ffffff',
            borderWidth: 1.5,
          },
          label: { show: false },
          emphasis: {
            scale: true,
            scaleSize: 4,
          },
          color: DONUT_PALETTE,
          data: referrerRows.map((r) => ({ name: r.label, value: r.count })),
        },
      ],
      graphic: [
        {
          type: 'text',
          left: 'center',
          top: '41%',
          style: {
            text: referrerTotal.toLocaleString(),
            fill: theme.textColor,
            fontSize: 18,
            fontWeight: 700,
            fontFamily: 'monospace',
          },
        },
        {
          type: 'text',
          left: 'center',
          top: '56%',
          style: {
            text: '外链总计',
            fill: theme.subTextColor,
            fontSize: 10,
          },
        },
      ],
    };

    chart.setOption(option, true);
  }, [referrerRows, referrerTotal, theme, chartInstance]);

  const regionRows = useMemo<RankRow[]>(
    () =>
      (overview?.regionDistribution ?? [])
        .filter((i) => i.count > 0)
        .slice(0, 6)
        .map((i, idx) => ({
          key: `${i.code}-${idx}`,
          label: i.city.replace(' / 代理出口', ''),
          count: i.count,
          unit: '人',
        })),
    [overview?.regionDistribution]
  );

  const occupationRows = useMemo<RankRow[]>(
    () =>
      (overview?.occupationDistribution ?? [])
        .filter((i) => i.count > 0)
        .slice(0, 6)
        .map((i, idx) => ({
          key: `${i.occupation}-${idx}`,
          label: i.occupation,
          count: i.count,
          unit: '人',
        })),
    [overview?.occupationDistribution]
  );

  const depthParts = useMemo(() => {
    const depthList = overview?.depthDistribution ?? [];
    const total = depthList.reduce((s, d) => s + d.count, 0);
    if (total === 0) return null;
    const deep = depthList.find((d) => d.rating === 'deep')?.count ?? 0;
    const medium = depthList.find((d) => d.rating === 'medium')?.count ?? 0;
    const shallow = Math.max(0, total - deep - medium);
    return {
      deepPct: Math.round((deep / total) * 100),
      mediumPct: Math.round((medium / total) * 100),
      shallowPct: Math.round((shallow / total) * 100),
    };
  }, [overview?.depthDistribution]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 w-full">
      {/* 1. 访问来源环形图 + 彩色图例 */}
      <section className="relative overflow-hidden rounded-xl border border-border/70 bg-card/85 backdrop-blur-xs flex flex-col shadow-xs">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-indigo-500 via-sky-500 to-cyan-400"
        />
        <header className="px-4 py-3 border-b border-border/50 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2 className="text-[13px] font-semibold tracking-tight text-foreground truncate">
              访问来源与引流渠道
            </h2>
            <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
              {rangeLabel}外链构成环形分布
            </p>
          </div>
        </header>
        <div className="p-4 flex-1 flex flex-col justify-center">
          {referrerRows.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-xs text-muted-foreground">
              {rangeLabel}暂无外链访问记录
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-4">
              <div ref={containerRef} className="w-36 h-36 shrink-0" />
              <div className="flex-1 w-full space-y-2 min-w-0">
                {referrerRows.map((row, idx) => {
                  const pct = referrerTotal > 0 ? Math.round((row.count / referrerTotal) * 100) : 0;
                  return (
                    <div key={row.key} className="flex items-center justify-between gap-2 text-xs min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="size-2 rounded-full shrink-0"
                          style={{ backgroundColor: DONUT_PALETTE[idx % DONUT_PALETTE.length] }}
                        />
                        <span className="text-foreground truncate" title={row.label}>
                          {row.label}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] tabular-nums shrink-0 text-muted-foreground">
                        <strong className="text-foreground font-semibold">{row.count}</strong> · {pct}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 2. 访客来源地区 */}
      <section className="relative overflow-hidden rounded-xl border border-border/70 bg-card/85 backdrop-blur-xs flex flex-col shadow-xs">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cyan-500 via-teal-500 to-emerald-400"
        />
        <header className="px-4 py-3 border-b border-border/50 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2 className="text-[13px] font-semibold tracking-tight text-foreground truncate">
              访客来源地区
            </h2>
            <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
              {rangeLabel} IP 地域聚集分布
            </p>
          </div>
        </header>
        <div className="p-4 flex-1 min-w-0">
          <RankList
            rows={regionRows}
            emptyText={`${rangeLabel}暂无地域分布数据`}
            barGradient="from-cyan-500 to-emerald-400"
            rankActiveClass="bg-cyan-500/15 text-cyan-700 dark:text-cyan-300"
          />
        </div>
      </section>

      {/* 3. 社会职业分布 + 深度比例堆叠条 */}
      <section className="relative overflow-hidden rounded-xl border border-border/70 bg-card/85 backdrop-blur-xs flex flex-col shadow-xs">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-violet-500 via-fuchsia-500 to-amber-400"
        />
        <header className="px-4 py-3 border-b border-border/50 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2 className="text-[13px] font-semibold tracking-tight text-foreground truncate">
              社会职业分布
            </h2>
            <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
              {rangeLabel}受测者职业面具排行
            </p>
          </div>
        </header>
        <div className="p-4 flex-1 flex flex-col justify-between gap-4 min-w-0">
          <RankList
            rows={occupationRows}
            emptyText={`${rangeLabel}暂无职业画像样本`}
            barGradient="from-violet-500 via-fuchsia-500 to-amber-400"
            rankActiveClass="bg-violet-500/15 text-violet-700 dark:text-violet-300"
          />

          {depthParts && (
            <div className="pt-3 border-t border-border/50 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <span className="size-1.5 rounded-full bg-fuchsia-500" />
                  深潜 {depthParts.deepPct}%
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="size-1.5 rounded-full bg-indigo-500" />
                  中度 {depthParts.mediumPct}%
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="size-1.5 rounded-full bg-sky-400" />
                  浅度 {depthParts.shallowPct}%
                </span>
              </div>
              <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-muted/70">
                <div className="bg-fuchsia-500 h-full transition-all duration-700" style={{ width: `${depthParts.deepPct}%` }} />
                <div className="bg-indigo-500 h-full transition-all duration-700" style={{ width: `${depthParts.mediumPct}%` }} />
                <div className="bg-sky-400 h-full transition-all duration-700" style={{ width: `${depthParts.shallowPct}%` }} />
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

export default DashboardDistribution;
