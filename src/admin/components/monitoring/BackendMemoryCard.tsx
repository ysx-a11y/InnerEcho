import React from 'react';
import { Server, Trash2, Cpu, AlertTriangle, CheckCircle2, RotateCw } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../ui/card';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import type { SystemMetricsReport } from '../../adminTypes';

interface BackendMemoryCardProps {
  metrics: SystemMetricsReport | null;
  onTriggerGc: () => Promise<void>;
  isGcLoading?: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes <= 0 || !Number.isFinite(bytes)) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i] || 'MB'}`;
}

export const BackendMemoryCard: React.FC<BackendMemoryCardProps> = ({
  metrics,
  onTriggerGc,
  isGcLoading = false,
}) => {
  const pm = metrics?.server.processMemory;
  const v8 = metrics?.server.v8Heap;

  const getStatusBadge = (status?: 'normal' | 'warning' | 'critical') => {
    switch (status) {
      case 'normal':
        return (
          <Badge variant="outline" className="text-emerald-500 border-emerald-500/30 bg-emerald-500/10 flex items-center gap-1 whitespace-nowrap shrink-0">
            <CheckCircle2 className="h-3 w-3" />
            健康稳定
          </Badge>
        );
      case 'warning':
        return (
          <Badge variant="outline" className="text-amber-500 border-amber-500/30 bg-amber-500/10 flex items-center gap-1 whitespace-nowrap shrink-0">
            <AlertTriangle className="h-3 w-3" />
            高负载关注
          </Badge>
        );
      case 'critical':
        return (
          <Badge variant="outline" className="text-rose-500 border-rose-500/30 bg-rose-500/10 flex items-center gap-1 whitespace-nowrap shrink-0">
            <AlertTriangle className="h-3 w-3" />
            内存告警
          </Badge>
        );
      default:
        return <Badge variant="outline" className="text-muted-foreground whitespace-nowrap shrink-0">采集同步中</Badge>;
    }
  };

  const heapLimitUsage = pm?.heapLimitUsagePercent ?? 0;
  const heapCommitted = pm?.heapCommittedPercent ?? 0;

  return (
    <Card className="h-full flex flex-col justify-between overflow-hidden border-border/70 bg-card/95 shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-500">
              <Server className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <CardTitle className="text-sm font-semibold truncate">后端服务进程内存 (Node.js / V8)</CardTitle>
              <CardDescription className="text-xs truncate">RSS & V8 Heap Allocations</CardDescription>
            </div>
          </div>
          {getStatusBadge(pm?.status)}
        </div>
      </CardHeader>

      <CardContent className="space-y-4 text-xs">
        {/* Node.js 核心堆内存占用 */}
        <div className="rounded-lg border border-border/60 bg-muted/30 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground font-medium">V8 堆使用（相对运行上限）</span>
            <span className="font-mono font-semibold text-foreground">
              {pm && v8 ? `${pm.heapUsedFormatted} / ${formatBytes(v8.heapSizeLimit)}` : '--'} ({heapLimitUsage}%)
            </span>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-secondary/80">
            <div
              className={`h-full transition-all duration-500 rounded-full ${
                heapLimitUsage > 85 ? 'bg-rose-500' : heapLimitUsage > 70 ? 'bg-amber-500' : 'bg-emerald-500'
              }`}
              style={{ width: `${Math.max(4, heapLimitUsage)}%` }}
            />
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] text-muted-foreground">
            <div className="flex flex-col">
              <span>常驻物理内存 (RSS):</span>
              <span className="font-mono font-medium text-foreground">{pm?.rssFormatted || '--'}</span>
            </div>
            <div className="flex flex-col">
              <span>占服务器总内存:</span>
              <span className="font-mono font-medium text-foreground">{pm ? `${pm.processMemoryOfSystemPercent}%` : '--'}</span>
            </div>
            <div className="flex flex-col">
              <span>已提交堆（填充度）:</span>
              <span className="font-mono font-medium text-foreground">
                {pm ? `${pm.heapTotalFormatted} (${heapCommitted}%)` : '--'}
              </span>
            </div>
          </div>
        </div>

        {/* V8 细粒度指标 */}
        <div className="grid grid-cols-3 gap-2 text-[11px]">
          <div className="rounded-lg border border-border/50 bg-background/50 p-2 flex flex-col justify-between">
            <span className="text-muted-foreground">外部 C++ 绑定</span>
            <span className="font-mono font-semibold text-foreground mt-1">
              {pm ? formatBytes(pm.external) : '--'}
            </span>
          </div>

          <div className="rounded-lg border border-border/50 bg-background/50 p-2 flex flex-col justify-between">
            <span className="text-muted-foreground">ArrayBuffers</span>
            <span className="font-mono font-semibold text-foreground mt-1">
              {pm ? formatBytes(pm.arrayBuffers) : '--'}
            </span>
          </div>

          <div className="rounded-lg border border-border/50 bg-background/50 p-2 flex flex-col justify-between">
            <span className="text-muted-foreground">V8 堆大小上限</span>
            <span className="font-mono font-semibold text-foreground mt-1">
              {v8 ? formatBytes(v8.heapSizeLimit) : '--'}
            </span>
          </div>
        </div>

        {/* 垃圾回收控制区 */}
        <div className="flex items-center justify-between rounded-lg border border-border/40 bg-muted/20 p-2.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <Cpu className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <span className="text-muted-foreground text-[11px] truncate">
              Malloc 已申请: <span className="font-mono text-foreground">{v8 ? formatBytes(v8.mallocedMemory) : '--'}</span>
            </span>
          </div>

          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs gap-1.5 shrink-0 hover:bg-rose-500/10 hover:text-rose-500 hover:border-rose-500/30 transition-colors"
            onClick={onTriggerGc}
            disabled={isGcLoading}
            title="手动向 Node.js 运行时触发一次 V8 垃圾回收 (GC)"
          >
            {isGcLoading ? (
              <RotateCw className="h-3 w-3 animate-spin" />
            ) : (
              <Trash2 className="h-3 w-3" />
            )}
            触发 GC 回收
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

export default BackendMemoryCard;

