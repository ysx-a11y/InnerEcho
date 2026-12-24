import React, { useState } from 'react';
import { ChevronDown, ChevronRight, EyeOff, Filter } from 'lucide-react';
import type {
  AdminSecurityEventSummary,
  SecurityEventSeverity,
} from '../../adminTypes';
import { KpiStrip, SurfacePanel } from '../layout/PagePrimitives';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { cn } from '../../lib/utils';

interface SecurityEventAnalyticsStripProps {
  total: number;
  summary: AdminSecurityEventSummary;
  severity: string;
  selectedIp: string;
  selectedEventType: string;
  currentIp: string;
  ignoredIps: string[];
  eventLabels: Record<string, string>;
  onToggleSeverity: (value: SecurityEventSeverity) => void;
  onSelectIp: (ip: string) => void;
  onIgnoreIp: (ip: string) => void;
  onSelectEventType: (eventType: string) => void;
}

export const SecurityEventAnalyticsStrip: React.FC<SecurityEventAnalyticsStripProps> = ({
  total,
  summary,
  severity,
  selectedIp,
  selectedEventType,
  currentIp,
  ignoredIps,
  eventLabels,
  onToggleSeverity,
  onSelectIp,
  onIgnoreIp,
  onSelectEventType,
}) => {
  const [showRankings, setShowRankings] = useState(true);
  const maxIpCount = Math.max(1, ...summary.topIps.map((item) => item.count));
  const maxTypeCount = Math.max(1, ...summary.topEventTypes.map((item) => item.count));

  return (
    <div className="flex flex-col gap-3">
      <KpiStrip
        items={[
          {
            label: '可见事件总数',
            value: total,
            hint:
              summary.hiddenCount > 0
                ? `已隐藏 ${summary.hiddenCount} 条过滤 IP 事件`
                : '当前筛选范围总计',
            active: severity === 'all',
            onClick:
              severity !== 'all'
                ? () => onToggleSeverity(severity as SecurityEventSeverity)
                : undefined,
          },
          {
            label: '严重',
            value: summary.severityCounts.critical,
            tone: summary.severityCounts.critical > 0 ? 'danger' : 'default',
            hint: '点击筛选严重事件',
            active: severity === 'critical',
            onClick: () => onToggleSeverity('critical'),
          },
          {
            label: '警告',
            value: summary.severityCounts.warning,
            tone: summary.severityCounts.warning > 0 ? 'warning' : 'default',
            hint: '点击筛选警告事件',
            active: severity === 'warning',
            onClick: () => onToggleSeverity('warning'),
          },
          {
            label: '信息',
            value: summary.severityCounts.info,
            hint: '点击筛选常规记录',
            active: severity === 'info',
            onClick: () => onToggleSeverity('info'),
          },
        ]}
      />

      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setShowRankings((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
        >
          {showRankings ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
          <span>{showRankings ? '收起排行与分布' : '展开排行与分布'}</span>
        </button>
        <span className="text-[11px] text-muted-foreground">
          仅作展示筛选与排名统计，底层哈希审计链照常完整记录
        </span>
      </div>

      {showRankings && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <SurfacePanel
            title="来源 IP 排行 Top 10"
            description="点击 IP 只看该来源，点右侧按钮加入过滤"
            bodyClassName="p-0"
          >
            {summary.topIps.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted-foreground">暂无来源 IP 数据</div>
            ) : (
              <div className="divide-y divide-border/50">
                {summary.topIps.map((item, idx) => {
                  const pct = Math.max(4, Math.round((item.count / maxIpCount) * 100));
                  const isSelected = selectedIp === item.ipAddress;
                  const isSelf = Boolean(currentIp) && item.ipAddress === currentIp;
                  const isIgnored = ignoredIps.includes(item.ipAddress);

                  return (
                    <div
                      key={item.ipAddress}
                      className={cn(
                        'px-3.5 py-2 flex items-center gap-2.5 text-xs transition-colors hover:bg-muted/35',
                        isSelected && 'bg-muted/60'
                      )}
                    >
                      <span className="w-4 text-[10px] font-mono tabular-nums text-muted-foreground shrink-0">
                        {idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectIp(item.ipAddress)}
                        className="flex-1 min-w-0 text-start cursor-pointer group"
                        title={`只看 ${item.ipAddress}`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-mono text-[11px] text-foreground truncate group-hover:underline">
                            {item.ipAddress}
                          </span>
                          {isSelf && (
                            <Badge variant="outline" className="h-4 px-1 text-[10px] font-normal shrink-0">
                              本机
                            </Badge>
                          )}
                          {isIgnored && (
                            <Badge variant="secondary" className="h-4 px-1 text-[10px] font-normal shrink-0">
                              已过滤
                            </Badge>
                          )}
                          {item.criticalCount > 0 && (
                            <span className="text-[10px] font-mono tabular-nums text-destructive shrink-0">
                              严{item.criticalCount}
                            </span>
                          )}
                          {item.warningCount > 0 && (
                            <span className="text-[10px] font-mono tabular-nums text-amber-600 dark:text-amber-400 shrink-0">
                              警{item.warningCount}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 h-1 w-full rounded-full bg-muted overflow-hidden">
                          <div
                            className={cn(
                              'h-full rounded-full transition-all',
                              item.criticalCount > 0
                                ? 'bg-destructive/75'
                                : item.warningCount > 0
                                  ? 'bg-amber-500/75'
                                  : 'bg-foreground/45'
                            )}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </button>
                      <span className="font-mono text-[11px] tabular-nums text-foreground font-medium shrink-0 w-10 text-end">
                        {item.count}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => onIgnoreIp(item.ipAddress)}
                        disabled={isIgnored}
                        className="h-6 px-1.5 text-[10px] text-muted-foreground hover:text-foreground shrink-0 gap-1"
                        title={isIgnored ? '已在过滤列表中' : `隐藏 ${item.ipAddress}`}
                      >
                        <EyeOff className="size-3" />
                        <span className="hidden sm:inline">{isIgnored ? '已滤' : '过滤'}</span>
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </SurfacePanel>

          <SurfacePanel
            title="事件类型排行 Top 8"
            description="点击类型直接筛选对应事件"
            bodyClassName="p-0"
          >
            {summary.topEventTypes.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted-foreground">暂无事件类型统计</div>
            ) : (
              <div className="divide-y divide-border/50">
                {summary.topEventTypes.map((item) => {
                  const pct = Math.max(4, Math.round((item.count / maxTypeCount) * 100));
                  const isSelected = selectedEventType === item.eventType;
                  const label = eventLabels[item.eventType] ?? item.eventType;

                  return (
                    <button
                      key={item.eventType}
                      type="button"
                      onClick={() => onSelectEventType(item.eventType)}
                      className={cn(
                        'w-full px-3.5 py-2 text-start flex items-center gap-3 text-xs transition-colors hover:bg-muted/35 cursor-pointer',
                        isSelected && 'bg-muted/60'
                      )}
                    >
                      <Filter
                        className={cn(
                          'size-3 shrink-0',
                          isSelected ? 'text-foreground' : 'text-muted-foreground/60'
                        )}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-foreground truncate">
                            {label}
                          </span>
                          <span className="font-mono text-[11px] tabular-nums text-muted-foreground shrink-0">
                            {item.count}
                          </span>
                        </div>
                        <div className="mt-1 h-1 w-full rounded-full bg-muted overflow-hidden">
                          <div
                            className={cn(
                              'h-full rounded-full transition-all',
                              isSelected ? 'bg-foreground' : 'bg-foreground/40'
                            )}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </SurfacePanel>
        </div>
      )}
    </div>
  );
};
