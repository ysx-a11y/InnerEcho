import React from 'react';
import { Cpu, HardDrive, Database, Activity, FileSpreadsheet, Users, MessageSquareQuote, CheckSquare } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../ui/card';
import { Badge } from '../ui/badge';
import type { SystemMetricsReport } from '../../adminTypes';

interface ServerResourcesCardProps {
  metrics: SystemMetricsReport | null;
}

export const ServerResourcesCard: React.FC<ServerResourcesCardProps> = ({ metrics }) => {
  const srv = metrics?.server;
  const cpu = srv?.cpu;
  const sysMem = srv?.systemMemory;
  const storage = srv?.storage;

  const memUsagePercent = sysMem?.usagePercent ?? 0;

  return (
    <Card className="h-full flex flex-col justify-between overflow-hidden border-border/70 bg-card/95 shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/10 text-sky-500">
              <Cpu className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <CardTitle className="text-sm font-semibold truncate">服务器硬件与存储资源</CardTitle>
              <CardDescription className="text-xs truncate">Host CPU, System RAM & SQLite Files</CardDescription>
            </div>
          </div>
          <Badge variant="outline" className="text-sky-500 border-sky-500/30 bg-sky-500/10 whitespace-nowrap shrink-0">
            {cpu ? `${cpu.cores} 核心` : '--'}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 text-xs">
        {/* 宿主机物理内存 */}
        <div className="rounded-lg border border-border/60 bg-muted/30 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground font-medium">宿主机物理 RAM 使用</span>
            <span className="font-mono font-semibold text-foreground">
              {sysMem ? `${sysMem.usedFormatted} / ${sysMem.totalFormatted}` : '--'} ({memUsagePercent}%)
            </span>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-secondary/80">
            <div
              className={`h-full transition-all duration-500 rounded-full ${
                memUsagePercent > 85 ? 'bg-rose-500' : memUsagePercent > 70 ? 'bg-amber-500' : 'bg-sky-500'
              }`}
              style={{ width: `${Math.max(4, memUsagePercent)}%` }}
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-muted-foreground">
            <div className="flex flex-col">
              <span>空闲可用物理内存:</span>
              <span className="font-mono font-medium text-foreground">{sysMem?.freeFormatted || '--'}</span>
            </div>
            <div className="flex flex-col">
              <span>进程 CPU 占用:</span>
              <span className="font-mono font-medium text-foreground">{cpu ? `${cpu.processCpuPercent}%` : '--'}</span>
            </div>
          </div>
        </div>

        {/* CPU 与负载指标 */}
        <div className="rounded-lg border border-border/50 bg-background/50 p-2.5 space-y-1.5 text-[11px]">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="flex items-center gap-1.5 truncate">
              <Activity className="h-3.5 w-3.5 text-sky-500 shrink-0" />
              <span className="truncate">{cpu?.model || '未知 CPU 型号'}</span>
            </span>
            <span className="font-mono text-foreground shrink-0">{cpu ? `${cpu.speedMHz} MHz` : '--'}</span>
          </div>

          <div className="flex items-center justify-between text-muted-foreground pt-1 border-t border-border/40">
            <span>系统平均负载 (LoadAvg 1m / 5m / 15m):</span>
            <span className="font-mono text-foreground font-medium">
              {cpu?.loadAvg ? cpu.loadAvg.map((n) => n.toFixed(2)).join(' / ') : '--'}
            </span>
          </div>
        </div>

        {/* SQLite 存储与数据体量 */}
        <div className="rounded-lg border border-border/40 bg-muted/20 p-2.5 space-y-2 text-[11px]">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <HardDrive className="h-3.5 w-3.5 text-sky-500" />
              SQLite 数据库物理文件
            </span>
            <div className="flex items-center gap-2 font-mono text-foreground">
              <span>DB: <strong className="font-semibold">{storage?.dbSizeFormatted || '--'}</strong></span>
              <span>WAL: <strong className="font-semibold">{storage?.walSizeFormatted || '--'}</strong></span>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5 pt-1 border-t border-border/40 text-center text-[10px]">
            <div className="rounded border border-border/40 bg-background/70 py-1 px-1">
              <div className="text-muted-foreground flex items-center justify-center gap-0.5">
                <FileSpreadsheet className="h-2.5 w-2.5" /> 卷宗
              </div>
              <div className="font-mono font-semibold text-foreground text-xs mt-0.5">{storage?.totalDossiers ?? '--'}</div>
            </div>
            <div className="rounded border border-border/40 bg-background/70 py-1 px-1">
              <div className="text-muted-foreground flex items-center justify-center gap-0.5">
                <Users className="h-2.5 w-2.5" /> 用户
              </div>
              <div className="font-mono font-semibold text-foreground text-xs mt-0.5">{storage?.totalUsers ?? '--'}</div>
            </div>
            <div className="rounded border border-border/40 bg-background/70 py-1 px-1">
              <div className="text-muted-foreground flex items-center justify-center gap-0.5">
                <MessageSquareQuote className="h-2.5 w-2.5" /> 回响
              </div>
              <div className="font-mono font-semibold text-foreground text-xs mt-0.5">{storage?.totalEchoes ?? '--'}</div>
            </div>
            <div className="rounded border border-border/40 bg-background/70 py-1 px-1">
              <div className="text-muted-foreground flex items-center justify-center gap-0.5">
                <CheckSquare className="h-2.5 w-2.5" /> 任务
              </div>
              <div className="font-mono font-semibold text-foreground text-xs mt-0.5">{storage?.totalTasks ?? '--'}</div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default ServerResourcesCard;

