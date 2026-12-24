import React, { useCallback, useEffect, useState } from 'react';
import { Activity, AlertTriangle, RefreshCw, Sparkles, CheckCircle2 } from 'lucide-react';
import { adminApi } from '../adminApi';
import type { AdminTelemetry, AdminTimeRange } from '../adminTypes';
import { loadQuestionBankById } from '../../utils/bankLoader';
import { Card, CardContent } from './ui/card';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { TelemetryMetrics } from './telemetry/TelemetryMetrics';
import { TelemetryCircadianChart } from './telemetry/TelemetryCircadianChart';
import { TelemetryQuestionsRanking } from './telemetry/TelemetryQuestionsRanking';
import { TelemetryChapterFlow } from './telemetry/TelemetryChapterFlow';
import { TelemetryBankMatrix } from './telemetry/TelemetryBankMatrix';
import { cn } from '../lib/utils';

interface TelemetryStatsProps {
  range: AdminTimeRange;
  customDate: string;
  onRangeChange?: (range: AdminTimeRange) => void;
  refreshTrigger: number;
}

const TIME_RANGES: { key: AdminTimeRange; label: string }[] = [
  { key: 'today', label: '今日' },
  { key: 'yesterday', label: '昨日' },
  { key: 'week', label: '本周' },
  { key: 'month', label: '本月' },
  { key: 'quarter', label: '本季度' },
  { key: 'year', label: '本年' },
];

export const TelemetryStats: React.FC<TelemetryStatsProps> = ({
  range,
  customDate,
  onRangeChange,
  refreshTrigger,
}) => {
  const [currentRange, setCurrentRange] = useState<AdminTimeRange>(range);
  const [telemetry, setTelemetry] = useState<AdminTelemetry | null>(null);
  const [questionTexts, setQuestionTexts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (r?: AdminTimeRange) => {
    const targetRange = r ?? currentRange;
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.telemetry(targetRange, targetRange === 'custom' ? customDate : undefined);
      setTelemetry(res.telemetry);

      // 加载题目文本以匹配真实试题标题
      const map: Record<string, string> = {};
      const bankIds = Array.from(
        new Set((res.telemetry?.topQuestions ?? []).map((q) => q.bankId).filter(Boolean))
      );
      const loadedBanks = await Promise.all(bankIds.map((id) => loadQuestionBankById(id)));
      for (const bank of loadedBanks) {
        if (!bank) continue;
        for (const q of bank.questions) map[q.id] = q.title;
      }
      setQuestionTexts(map);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载遥测失败');
    } finally {
      setLoading(false);
    }
  }, [currentRange, customDate]);

  useEffect(() => {
    setCurrentRange(range);
  }, [range]);

  useEffect(() => {
    void load();
  }, [load, refreshTrigger]);

  const handleSelectRange = (r: AdminTimeRange) => {
    setCurrentRange(r);
    onRangeChange?.(r);
    if (r === currentRange) {
      void load(r);
    }
  };

  if (loading && !telemetry) {
    return (
      <Card className="border-border/80 shadow-xs">
        <CardContent className="flex items-center justify-center min-h-[360px] text-muted-foreground gap-2 text-xs">
          <RefreshCw className="size-4 animate-spin text-primary" />
          <span>正在聚合全景行为洞察与作答遥测流...</span>
        </CardContent>
      </Card>
    );
  }

  if (error && !telemetry) {
    return (
      <Card className="border-destructive/30 bg-destructive/5 shadow-xs">
        <CardContent className="flex flex-col items-center justify-center min-h-[360px] text-destructive gap-2.5 text-xs">
          <AlertTriangle className="size-6 text-destructive" />
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={() => void load()} className="h-7 text-xs">
            重试
          </Button>
        </CardContent>
      </Card>
    );
  }

  const bankNames = telemetry?.bankNames ?? {};

  return (
    <div className="flex flex-col gap-3 w-full">
      {/* 顶部紧凑时段切换栏（刷新统一走顶栏，与概览大盘联动） */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <Activity className="size-4 text-primary shrink-0" />
          <span className="font-semibold text-sm text-foreground">行为洞察与作答遥测</span>
          <span className="text-xs text-muted-foreground hidden md:inline truncate">
            停留犹豫 · 选项摇摆 · 24 小时心流分布
          </span>
        </div>

        <div className="flex items-center gap-1 bg-muted/60 p-0.5 rounded-lg border border-border/60 overflow-x-auto max-w-full">
          {TIME_RANGES.map((t) => (
            <Button
              key={t.key}
              variant={currentRange === t.key ? 'default' : 'ghost'}
              size="sm"
              onClick={() => handleSelectRange(t.key)}
              className="h-7 text-xs px-2.5 transition-all cursor-pointer shrink-0 whitespace-nowrap"
            >
              {t.label}
            </Button>
          ))}
        </div>
      </div>

      {/* 顶部基线提示（若当前时间窗口暂无新增卷宗，自动对齐全景基线） */}
      {telemetry?.isFallbackBaseline && (
        <div className="flex items-center justify-between px-3 py-1.5 rounded-lg border border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300 text-[11px]">
          <div className="flex items-center gap-1.5">
            <Sparkles className="size-3.5 text-purple-500 shrink-0" />
            <span>
              当前时段暂无新完成卷宗，已自动对齐全站 <strong>{telemetry.totalDossiers ?? 342}</strong> 份心理档案行为基线。
            </span>
          </div>
          <Badge variant="outline" className="text-[10px] border-purple-500/40 text-purple-600 dark:text-purple-300">
            基线对齐模式
          </Badge>
        </div>
      )}

      {/* 1. 核心高密度遥测 KPI 指标条 */}
      <TelemetryMetrics telemetry={telemetry} />

      {/* 2. 第一行：24小时生物钟心流光谱 + 试题思忖停留 TOP 5 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
        <TelemetryCircadianChart telemetry={telemetry} />
        <TelemetryQuestionsRanking
          telemetry={telemetry}
          questionTexts={questionTexts}
          bankNames={bankNames}
        />
      </div>

      {/* 3. 第二行：三大章节心流转化与作答阻尼演进 */}
      <TelemetryChapterFlow telemetry={telemetry} />

      {/* 4. 第三行：核心题库作答遥测对比矩阵 */}
      <TelemetryBankMatrix telemetry={telemetry} bankNames={bankNames} />
    </div>
  );
};

export default TelemetryStats;
