import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCw, Pause, Activity, ShieldCheck, Cpu, HardDrive } from 'lucide-react';
import { AdminWorkbenchShell } from '../ui/AdminWorkbenchShell';
import { Button } from '../ui/button';
import { FrontendMemoryCard } from './FrontendMemoryCard';
import { BackendMemoryCard } from './BackendMemoryCard';
import { ServerResourcesCard } from './ServerResourcesCard';
import { EnvironmentStatusCard } from './EnvironmentStatusCard';
import { SystemTrendChart } from './SystemTrendChart';
import { adminApi } from '../../adminApi';
import { adminNotify } from '../ui/adminNotify';
import type { SystemMetricsReport } from '../../adminTypes';

const REFRESH_INTERVALS = [
  { label: '3 秒', value: 3000 },
  { label: '5 秒', value: 5000 },
  { label: '10 秒', value: 10000 },
  { label: '30 秒', value: 30000 },
  { label: '暂停', value: 0 },
];

export const SystemMonitoringWorkbench: React.FC = () => {
  const [metrics, setMetrics] = useState<SystemMetricsReport | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isGcLoading, setIsGcLoading] = useState<boolean>(false);
  const [refreshInterval, setRefreshInterval] = useState<number>(5000);

  const refreshFeedbackTimer = useRef<number | null>(null);

  const fetchMetrics = useCallback(async (isManual = false): Promise<boolean> => {
    if (isManual) setIsRefreshing(true);
    try {
      const data = await adminApi.getSystemMetrics();
      setMetrics(data);
      return true;
    } catch (err: unknown) {
      if (isManual) {
        const msg = err instanceof Error ? err.message : '获取系统监控数据失败';
        adminNotify.error(msg);
      }
      return false;
    } finally {
      setIsLoading(false);
      if (isManual) {
        if (refreshFeedbackTimer.current !== null) {
          window.clearTimeout(refreshFeedbackTimer.current);
        }
        refreshFeedbackTimer.current = window.setTimeout(() => {
          refreshFeedbackTimer.current = null;
          setIsRefreshing(false);
        }, 500);
      }
    }
  }, []);

  // 卸载时清掉刷新回馈定时器，避免对已卸载组件 setState
  useEffect(() => () => {
    if (refreshFeedbackTimer.current !== null) {
      window.clearTimeout(refreshFeedbackTimer.current);
      refreshFeedbackTimer.current = null;
    }
  }, []);

  useEffect(() => {
    void fetchMetrics();
  }, [fetchMetrics]);

  useEffect(() => {
    if (refreshInterval <= 0) return;
    const timer = setInterval(() => {
      void fetchMetrics();
    }, refreshInterval);
    return () => clearInterval(timer);
  }, [fetchMetrics, refreshInterval]);

  const handleManualRefresh = async () => {
    const ok = await fetchMetrics(true);
    if (ok) adminNotify.success('监控指标已同步更新');
  };

  const handleTriggerGc = async () => {
    if (isGcLoading) return;
    setIsGcLoading(true);
    try {
      const res = await adminApi.triggerGc();
      if (res.gcExecuted) {
        adminNotify.success(res.message || '已触发 V8 垃圾回收 (GC)');
      } else {
        adminNotify.info(res.message || 'Node 运行时未开启 --expose-gc 参数，已跳过手动 GC');
      }
      // GC 完成后立刻重采一次指标
      void fetchMetrics();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '触发垃圾回收失败';
      adminNotify.error(msg);
    } finally {
      setIsGcLoading(false);
    }
  };

  const srv = metrics?.server;

  const headerActions = (
    <div className="flex flex-wrap items-center gap-2">
      {/* 自动刷新频次选择 */}
      <div className="flex items-center rounded-lg border border-border/70 bg-card p-0.5 text-xs">
        <span className="px-2 text-muted-foreground text-[11px] whitespace-nowrap shrink-0">刷新:</span>
        {REFRESH_INTERVALS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            className={`rounded-md px-2 py-1 text-[11px] transition-colors whitespace-nowrap shrink-0 ${
              refreshInterval === opt.value
                ? 'bg-primary text-primary-foreground font-semibold shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setRefreshInterval(opt.value)}
          >
            {opt.value === 0 ? (
              <span className="flex items-center gap-0.5"><Pause className="h-2.5 w-2.5" /> 暂停</span>
            ) : (
              opt.label
            )}
          </button>
        ))}
      </div>

      {/* 手动刷新按钮 */}
      <Button
        variant="outline"
        size="sm"
        className="h-7 text-xs gap-1.5 shrink-0"
        onClick={handleManualRefresh}
        disabled={isRefreshing}
      >
        <RotateCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
        立即同步
      </Button>
    </div>
  );

  return (
    <AdminWorkbenchShell actions={headerActions}>
      <div className="space-y-3.5">
        {/* 顶部运行状态概览胶囊 */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div className="rounded-lg border border-border/70 bg-card/80 p-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              <Activity className="h-4 w-4 text-emerald-500 shrink-0" />
              <div className="min-w-0">
                <div className="text-[10px] text-muted-foreground truncate">Node 服务进程</div>
                <div className="font-mono font-semibold text-foreground truncate">
                  PID #{srv?.pid ?? '--'} ({srv?.nodeVersion ?? '--'})
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-border/70 bg-card/80 p-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              <Cpu className="h-4 w-4 text-sky-500 shrink-0" />
              <div className="min-w-0">
                <div className="text-[10px] text-muted-foreground truncate">CPU / 内存占用</div>
                <div className="font-mono font-semibold text-foreground truncate">
                  CPU {srv?.cpu.processCpuPercent ?? '--'}% · RSS {srv?.processMemory.rssFormatted ?? '--'}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-border/70 bg-card/80 p-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              <HardDrive className="h-4 w-4 text-amber-500 shrink-0" />
              <div className="min-w-0">
                <div className="text-[10px] text-muted-foreground truncate">SQLite 库文件</div>
                <div className="font-mono font-semibold text-foreground truncate">
                  {srv?.storage.dbSizeFormatted ?? '--'} (WAL {srv?.storage.walSizeFormatted ?? '--'})
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-border/70 bg-card/80 p-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
              <div className="min-w-0">
                <div className="text-[10px] text-muted-foreground truncate">系统运行体征</div>
                <div className="font-mono font-semibold text-foreground truncate flex items-center gap-1.5">
                  <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
                  {srv?.environmentChecks.overallStatus === 'healthy' ? '全组件就绪' : '部分降级'}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 核心监控 Bento Grid (前端内存 + 后端内存) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          <FrontendMemoryCard />
          <BackendMemoryCard
            metrics={metrics}
            onTriggerGc={handleTriggerGc}
            isGcLoading={isGcLoading}
          />
        </div>

        {/* 服务器硬件资源 + 环境就绪状态 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          <ServerResourcesCard metrics={metrics} />
          <EnvironmentStatusCard metrics={metrics} />
        </div>

        {/* 动态历史时序曲线 */}
        <SystemTrendChart history={srv?.history || []} />
      </div>
    </AdminWorkbenchShell>
  );
};

export default SystemMonitoringWorkbench;

