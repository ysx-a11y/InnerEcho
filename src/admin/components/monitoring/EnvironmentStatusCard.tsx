import React from 'react';
import { Terminal, Clock, ShieldCheck, CheckCircle2, AlertTriangle, XCircle, Sparkles, Database, Globe } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../ui/card';
import { Badge } from '../ui/badge';
import type { SystemMetricsReport } from '../../adminTypes';

interface EnvironmentStatusCardProps {
  metrics: SystemMetricsReport | null;
}

function formatUptime(seconds: number): string {
  if (seconds <= 0 || !Number.isFinite(seconds)) return '0秒';
  const d = Math.floor(seconds / (3600 * 24));
  const h = Math.floor((seconds % (3600 * 24)) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);

  const parts: string[] = [];
  if (d > 0) parts.push(`${d}天`);
  if (h > 0 || d > 0) parts.push(`${h}时`);
  if (m > 0 || h > 0 || d > 0) parts.push(`${m}分`);
  parts.push(`${s}秒`);
  return parts.join(' ');
}

export const EnvironmentStatusCard: React.FC<EnvironmentStatusCardProps> = ({ metrics }) => {
  const srv = metrics?.server;
  const evLoop = srv?.eventLoop;
  const env = srv?.environmentChecks;

  const getEventLoopBadge = (lagMs?: number, status?: 'healthy' | 'busy' | 'stalled') => {
    if (lagMs === undefined) return <Badge variant="outline" className="text-muted-foreground whitespace-nowrap shrink-0">测算中</Badge>;
    if (status === 'stalled' || lagMs >= 200) {
      return (
        <Badge variant="outline" className="text-rose-500 border-rose-500/30 bg-rose-500/10 whitespace-nowrap shrink-0">
          {lagMs.toFixed(1)}ms · 阻塞
        </Badge>
      );
    }
    if (status === 'busy' || lagMs >= 50) {
      return (
        <Badge variant="outline" className="text-amber-500 border-amber-500/30 bg-amber-500/10 whitespace-nowrap shrink-0">
          {lagMs.toFixed(1)}ms · 繁忙
        </Badge>
      );
    }
    return (
      <Badge variant="outline" className="text-emerald-500 border-emerald-500/30 bg-emerald-500/10 whitespace-nowrap shrink-0">
        {lagMs.toFixed(1)}ms · 极速
      </Badge>
    );
  };

  const getOverallBadge = (status?: 'healthy' | 'warning' | 'critical') => {
    switch (status) {
      case 'healthy':
        return (
          <Badge variant="outline" className="text-emerald-500 border-emerald-500/30 bg-emerald-500/10 flex items-center gap-1 whitespace-nowrap shrink-0">
            <CheckCircle2 className="h-3 w-3" /> 全部就绪
          </Badge>
        );
      case 'warning':
        return (
          <Badge variant="outline" className="text-amber-500 border-amber-500/30 bg-amber-500/10 flex items-center gap-1 whitespace-nowrap shrink-0">
            <AlertTriangle className="h-3 w-3" /> 降级运行
          </Badge>
        );
      case 'critical':
        return (
          <Badge variant="outline" className="text-rose-500 border-rose-500/30 bg-rose-500/10 flex items-center gap-1 whitespace-nowrap shrink-0">
            <XCircle className="h-3 w-3" /> 环境异常
          </Badge>
        );
      default:
        return <Badge variant="outline" className="text-muted-foreground whitespace-nowrap shrink-0">监测中</Badge>;
    }
  };

  return (
    <Card className="h-full flex flex-col justify-between overflow-hidden border-border/70 bg-card/95 shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-500">
              <Terminal className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <CardTitle className="text-sm font-semibold truncate">运行环境与就绪门禁</CardTitle>
              <CardDescription className="text-xs truncate">Runtime Versions, Event Loop & Services</CardDescription>
            </div>
          </div>
          {getOverallBadge(env?.overallStatus)}
        </div>
      </CardHeader>

      <CardContent className="space-y-4 text-xs">
        {/* Node.js 与操作系统运行时 */}
        <div className="rounded-lg border border-border/60 bg-muted/30 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground font-medium">Node.js 运行时</span>
            <span className="font-mono font-semibold text-foreground">
              {srv?.nodeVersion || '--'} (V8 {srv?.v8Version || '--'})
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-muted-foreground">
            <div className="flex flex-col">
              <span>系统平台 / 架构:</span>
              <span className="font-mono font-medium text-foreground">{srv ? `${srv.platform} (${srv.arch})` : '--'}</span>
            </div>
            <div className="flex flex-col">
              <span>进程 PID:</span>
              <span className="font-mono font-medium text-foreground">#{srv?.pid || '--'} ({srv?.environment || 'prod'})</span>
            </div>
          </div>
        </div>

        {/* 运行时间与事件循环延迟 */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-lg border border-border/50 bg-background/50 p-2.5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1 mb-1">
              <span className="text-muted-foreground flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-amber-500" />
                服务运行时间
              </span>
            </div>
            <div className="font-mono text-sm font-bold text-foreground truncate" title={srv ? formatUptime(srv.uptimeSeconds) : '--'}>
              {srv ? formatUptime(srv.uptimeSeconds) : '--'}
            </div>
          </div>

          <div className="rounded-lg border border-border/50 bg-background/50 p-2.5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1 mb-1">
              <span className="text-muted-foreground flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-amber-500" />
                事件循环延迟
              </span>
              {getEventLoopBadge(evLoop?.lagMs, evLoop?.status)}
            </div>
            <div className="font-mono text-sm font-bold text-foreground">
              {evLoop ? `${evLoop.lagMs.toFixed(1)} ms` : '--'}
            </div>
          </div>
        </div>

        {/* 依赖就绪清单 */}
        <div className="rounded-lg border border-border/40 bg-muted/20 p-2.5 space-y-1.5 text-[11px]">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <Database className="h-3.5 w-3.5 text-amber-500" />
              SQLite 数据库引擎
            </span>
            <span className="font-mono text-foreground font-medium flex items-center gap-1">
              {env?.database.status === 'healthy' ? (
                <span className="text-emerald-500">● 正常连通</span>
              ) : (
                <span className="text-rose-500">● 异常</span>
              )}
            </span>
          </div>

          <div className="flex items-center justify-between pt-1 border-t border-border/40">
            <span className="flex items-center gap-1.5 text-muted-foreground truncate">
              <Sparkles className="h-3.5 w-3.5 text-amber-500 shrink-0" />
              <span className="truncate">LLM 智能体 ({env?.llmProvider.model || '--'})</span>
            </span>
            <span className="font-mono text-foreground shrink-0 flex items-center gap-1">
              {env?.llmProvider.hasCustomApiKey ? (
                <Badge variant="outline" className="text-[10px] text-emerald-500 border-emerald-500/30 bg-emerald-500/10 px-1 py-0 whitespace-nowrap shrink-0">
                  Custom Key
                </Badge>
              ) : (
                <Badge variant="outline" className="text-[10px] text-amber-500 border-amber-500/30 bg-amber-500/10 px-1 py-0 whitespace-nowrap shrink-0">
                  Fallback
                </Badge>
              )}
            </span>
          </div>

          <div className="flex items-center justify-between pt-1 border-t border-border/40">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <Globe className="h-3.5 w-3.5 text-amber-500" />
              GeoIP 地理库 & Sentry 审计
            </span>
            <span className="font-mono text-foreground text-[10px]">
              GeoIP: {env?.geoIpDatabase.status === 'loaded' ? '已装载' : '未装载'} | Sentry: {env?.sentry.enabled ? '已启用' : '未配置'}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default EnvironmentStatusCard;

