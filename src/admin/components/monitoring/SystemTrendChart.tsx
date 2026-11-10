import React, { useEffect } from 'react';
import { Activity } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../ui/card';
import { useEChartsInstance } from '../dashboard/useECharts';
import type { SystemHistoryPoint } from '../../adminTypes';

interface SystemTrendChartProps {
  history: SystemHistoryPoint[];
}

export const SystemTrendChart: React.FC<SystemTrendChartProps> = ({ history }) => {
  const { containerRef, chartInstance, theme } = useEChartsInstance();

  useEffect(() => {
    const chart = chartInstance.current;
    if (!chart) return;

    if (!history || history.length === 0) {
      chart.clear();
      return;
    }

    const times = history.map((pt) => {
      const d = new Date(pt.timestamp);
      return Number.isNaN(d.getTime())
        ? pt.timestamp.slice(11, 19)
        : d.toLocaleTimeString('zh-CN', { hour12: false });
    });

    const heapUsedData = history.map((pt) => pt.heapUsedMB);
    const rssData = history.map((pt) => pt.rssMB);
    const cpuData = history.map((pt) => pt.processCpuPercent);
    const sysMemData = history.map((pt) => pt.systemMemoryUsagePercent);

    chart.setOption({
      backgroundColor: 'transparent',
      animationDuration: 400,
      tooltip: {
        trigger: 'axis',
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        textStyle: { color: theme.tooltipText, fontSize: 11 },
        formatter: (params: unknown[]) => {
          if (!Array.isArray(params) || params.length === 0) return '';
          const first = params[0] as { name: string };
          const items = params as Array<{
            seriesIndex?: number;
            seriesName?: string;
            value?: number | string;
            color?: string;
          }>;
          const lines = items.map((p) => {
            const val = typeof p.value === 'number' ? p.value.toFixed(1) : p.value;
            const unit = (p.seriesIndex ?? 0) <= 1 ? 'MB' : '%';
            return `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin:2px 0;">
              <span style="display:inline-flex;align-items:center;gap:4px;">
                <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${p.color};"></span>
                <span>${p.seriesName}</span>
              </span>
              <strong style="font-family:monospace;">${val} ${unit}</strong>
            </div>`;
          });
          return `<div style="font-weight:600;margin-bottom:4px;border-bottom:1px solid ${theme.borderColor};padding-bottom:2px;">${first.name}</div>${lines.join('')}`;
        },
      },
      legend: {
        top: 0,
        right: 10,
        textStyle: { color: theme.subTextColor, fontSize: 11 },
        itemWidth: 12,
        itemHeight: 8,
      },
      grid: {
        top: 36,
        left: 48,
        right: 48,
        bottom: 24,
      },
      xAxis: {
        type: 'category',
        data: times,
        boundaryGap: false,
        axisLine: { lineStyle: { color: theme.axisLineColor } },
        axisLabel: { color: theme.subTextColor, fontSize: 10 },
        splitLine: { show: false },
      },
      yAxis: [
        {
          type: 'value',
          name: '内存 (MB)',
          nameTextStyle: { color: theme.subTextColor, fontSize: 10 },
          axisLabel: { color: theme.subTextColor, fontSize: 10 },
          splitLine: { lineStyle: { color: theme.splitLineColor } },
        },
        {
          type: 'value',
          name: '利用率 (%)',
          min: 0,
          max: 100,
          nameTextStyle: { color: theme.subTextColor, fontSize: 10 },
          axisLabel: { color: theme.subTextColor, fontSize: 10 },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: 'V8 堆使用',
          type: 'line',
          yAxisIndex: 0,
          smooth: true,
          showSymbol: false,
          data: heapUsedData,
          itemStyle: { color: '#10b981' },
          areaStyle: {
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(16, 185, 129, 0.25)' },
                { offset: 1, color: 'rgba(16, 185, 129, 0.00)' },
              ],
            },
          },
        },
        {
          name: 'Node RSS',
          type: 'line',
          yAxisIndex: 0,
          smooth: true,
          showSymbol: false,
          data: rssData,
          itemStyle: { color: '#06b6d4' },
          lineStyle: { width: 1.8 },
        },
        {
          name: 'CPU 占用',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          showSymbol: false,
          data: cpuData,
          itemStyle: { color: '#f43f5e' },
          lineStyle: { width: 1.5 },
        },
        {
          name: '物理内存',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          showSymbol: false,
          data: sysMemData,
          itemStyle: { color: '#38bdf8' },
          lineStyle: { width: 1.2, type: 'dashed' },
        },
      ],
    });
  }, [history, theme, chartInstance]);

  return (
    <Card className="w-full overflow-hidden border-border/70 bg-card/95 shadow-sm">
      <CardHeader className="pb-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <CardTitle className="text-sm font-semibold">系统资源时序监控大盘 (最近 30 次采样)</CardTitle>
            <CardDescription className="text-xs">Real-time Memory & CPU Timeline</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        <div ref={containerRef} className="h-64 w-full" />
      </CardContent>
    </Card>
  );
};

export default SystemTrendChart;

