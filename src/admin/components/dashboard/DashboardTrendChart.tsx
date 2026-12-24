import React, { useEffect, useMemo } from 'react';
import { echarts, type EChartsOption } from './echartsCore';
import type { AdminOverview } from '../../adminTypes';
import { useEChartsInstance } from './useECharts';

interface DashboardTrendChartProps {
  weekly: AdminOverview['weekly'];
}

export const DashboardTrendChart: React.FC<DashboardTrendChartProps> = ({ weekly }) => {
  const { containerRef, chartInstance, theme } = useEChartsInstance();

  const dataList = useMemo(() => {
    return (weekly ?? []).map((item) => ({
      label: item.label || item.date || '—',
      pv: item.pv ?? 0,
      submit: item.submit ?? 0,
    }));
  }, [weekly]);

  const summary = useMemo(() => {
    const totalPv = dataList.reduce((sum, d) => sum + d.pv, 0);
    const totalSubmit = dataList.reduce((sum, d) => sum + d.submit, 0);
    const peakPv = dataList.reduce((max, d) => Math.max(max, d.pv), 0);
    const avgRate = totalPv > 0 ? ((totalSubmit / totalPv) * 100).toFixed(1) : '0.0';
    return { totalPv, totalSubmit, peakPv, avgRate };
  }, [dataList]);

  useEffect(() => {
    const chart = chartInstance.current;
    if (!chart || dataList.length === 0) return;

    const labels = dataList.map((d) => d.label);
    const pvData = dataList.map((d) => d.pv);
    const submitData = dataList.map((d) => d.submit);

    const option: EChartsOption = {
      backgroundColor: 'transparent',
      animationDuration: 650,
      animationEasing: 'cubicOut',
      tooltip: {
        trigger: 'axis',
        backgroundColor: theme.tooltipBg,
        borderColor: 'rgba(99, 102, 241, 0.35)',
        borderWidth: 1,
        padding: [10, 14],
        textStyle: { color: theme.tooltipText, fontSize: 12 },
        axisPointer: {
          type: 'line',
          lineStyle: { color: 'rgba(99, 102, 241, 0.55)', type: 'dashed', width: 1.5 },
        },
        formatter: (params: unknown) => {
          if (!Array.isArray(params) || params.length === 0) return '';
          const first = params[0] as { name?: string; axisValueLabel?: string };
          const title = first?.name || first?.axisValueLabel || '';
          let pvVal = 0;
          let submitVal = 0;

          const lines = params.map((p: { seriesName?: string; value?: number; color?: unknown }) => {
            const val = Number(p.value ?? 0);
            if (p.seriesName?.includes('PV')) pvVal = val;
            if (p.seriesName?.includes('提交')) submitVal = val;
            const dotColor = typeof p.color === 'string' ? p.color : '#6366f1';
            return `<div style="display:flex;align-items:center;justify-content:space-between;gap:18px;margin-top:4px;">
              <span style="display:inline-flex;align-items:center;gap:6px;color:${theme.subTextColor};font-size:11px;">
                <span style="width:7px;height:7px;border-radius:50%;background:${dotColor};box-shadow:0 0 6px ${dotColor};"></span>${p.seriesName || ''}
              </span>
              <span style="font-weight:700;font-size:12px;font-family:monospace;color:${theme.tooltipText};">${val.toLocaleString()}</span>
            </div>`;
          });

          const rate = pvVal > 0 ? ((submitVal / pvVal) * 100).toFixed(1) : '0.0';
          return `<div style="min-width:162px;">
            <div style="font-weight:700;font-size:11px;border-bottom:1px solid ${theme.borderColor};padding-bottom:5px;margin-bottom:4px;color:${theme.tooltipText};">${title}</div>
            ${lines.join('')}
            <div style="margin-top:6px;border-top:1px dashed ${theme.borderColor};padding-top:5px;display:flex;justify-content:space-between;font-size:11px;">
              <span style="color:${theme.subTextColor};">当日转化率</span>
              <span style="font-weight:700;font-family:monospace;color:#10b981;">${rate}%</span>
            </div>
          </div>`;
        },
      },
      legend: {
        top: 0,
        right: 4,
        icon: 'roundRect',
        itemWidth: 12,
        itemHeight: 4,
        itemGap: 16,
        textStyle: { color: theme.subTextColor, fontSize: 11 },
      },
      grid: {
        top: 34,
        right: 14,
        bottom: 6,
        left: 6,
        containLabel: true,
      },
      xAxis: {
        type: 'category',
        data: labels,
        boundaryGap: false,
        axisLine: { lineStyle: { color: theme.axisLineColor } },
        axisTick: { show: false },
        axisLabel: { color: theme.subTextColor, fontSize: 11, margin: 10 },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        splitLine: { lineStyle: { color: theme.splitLineColor, type: 'dashed' } },
        axisLabel: { color: theme.subTextColor, fontSize: 11 },
      },
      series: [
        {
          name: '访问量 (PV)',
          type: 'line',
          smooth: 0.35,
          symbol: 'circle',
          symbolSize: 6,
          showSymbol: false,
          itemStyle: { color: '#6366f1', borderColor: '#fff', borderWidth: 1.5 },
          lineStyle: {
            width: 2.5,
            color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [
              { offset: 0, color: '#6366f1' },
              { offset: 0.5, color: '#3b82f6' },
              { offset: 1, color: '#06b6d4' },
            ]),
            shadowBlur: theme.isDark ? 12 : 6,
            shadowColor: theme.isDark ? 'rgba(99, 102, 241, 0.55)' : 'rgba(99, 102, 241, 0.28)',
          },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: theme.isDark ? 'rgba(99, 102, 241, 0.36)' : 'rgba(99, 102, 241, 0.22)' },
              { offset: 0.65, color: theme.isDark ? 'rgba(6, 182, 212, 0.08)' : 'rgba(56, 189, 248, 0.06)' },
              { offset: 1, color: 'rgba(6, 182, 212, 0)' },
            ]),
          },
          data: pvData,
        },
        {
          name: '卷宗提交',
          type: 'line',
          smooth: 0.35,
          symbol: 'circle',
          symbolSize: 6,
          showSymbol: false,
          itemStyle: { color: '#10b981', borderColor: '#fff', borderWidth: 1.5 },
          lineStyle: {
            width: 2.5,
            color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [
              { offset: 0, color: '#10b981' },
              { offset: 1, color: '#22d3ee' },
            ]),
            shadowBlur: theme.isDark ? 10 : 5,
            shadowColor: theme.isDark ? 'rgba(16, 185, 129, 0.5)' : 'rgba(16, 185, 129, 0.25)',
          },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: theme.isDark ? 'rgba(16, 185, 129, 0.30)' : 'rgba(16, 185, 129, 0.18)' },
              { offset: 1, color: 'rgba(16, 185, 129, 0)' },
            ]),
          },
          data: submitData,
        },
      ],
    };

    chart.setOption(option, true);
  }, [dataList, theme, chartInstance]);

  return (
    <section className="relative overflow-hidden rounded-xl border border-border/70 bg-card/85 backdrop-blur-xs flex flex-col h-full shadow-xs">
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-indigo-500 via-cyan-500 to-emerald-400"
      />
      <header className="px-4 py-3 border-b border-border/50 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h2 className="text-[13px] font-semibold tracking-tight text-foreground truncate">
            近 7 天访问与卷宗趋势
          </h2>
          <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
            PV 合计 {summary.totalPv.toLocaleString()} · 提交 {summary.totalSubmit.toLocaleString()} 份
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono tabular-nums">
          <span className="rounded-full border border-indigo-500/25 bg-indigo-500/10 px-2 py-0.5 text-indigo-600 dark:text-indigo-300">
            峰值 {summary.peakPv.toLocaleString()}
          </span>
          <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-emerald-600 dark:text-emerald-300">
            均转 {summary.avgRate}%
          </span>
        </div>
      </header>
      <div className="p-4 flex-1 min-w-0">
        {dataList.length === 0 ? (
          <div className="h-64 flex items-center justify-center text-xs text-muted-foreground">
            暂无近 7 天趋势数据
          </div>
        ) : (
          <div ref={containerRef} className="w-full h-64" />
        )}
      </div>
    </section>
  );
};
