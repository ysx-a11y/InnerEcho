import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { AdminDossier } from '../../adminTypes';
import { formatTime } from '../../adminApi';
import { Badge } from '../ui/badge';

interface DossierAnalysisTabProps {
  dossier: AdminDossier;
  onOpenLlmLogs?: () => void;
}

const RESONANCE_META: Record<string, { label: string; toneClass: string }> = {
  exact: { label: '90% 精准击中 · 深度共鸣', toneClass: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' },
  partial: { label: '60% 隐约触碰 · 部分触动', toneClass: 'border-sky-500/35 bg-sky-500/10 text-sky-600 dark:text-sky-400' },
  guarded: { label: '尚有防备 · 未完全敞开', toneClass: 'border-border bg-muted/40 text-muted-foreground' },
  custom: { label: '手写补充自白', toneClass: 'border-primary/35 bg-primary/10 text-primary' },
};

export const DossierAnalysisTab: React.FC<DossierAnalysisTabProps> = ({
  dossier,
  onOpenLlmLogs,
}) => {
  const dimensions = [
    { label: '支配', value: Math.max(0, Math.min(100, Math.round(dossier.dominanceIndex || 0))) },
    { label: '克制', value: Math.max(0, Math.min(100, Math.round(dossier.restraintIndex || 0))) },
    { label: '臣服', value: Math.max(0, Math.min(100, Math.round(dossier.submissionIndex || 0))) },
    { label: '感官', value: Math.max(0, Math.min(100, Math.round(dossier.sensoryThreshold || 0))) },
  ];
  const hasAnyScore = dimensions.some((d) => d.value > 0);

  const sections = [
    {
      title: '人格面具解构',
      accentClass: 'border-l-sky-500/80',
      body: dossier.personaDeconstruction || '暂无该维度的面具解构内容。',
      emphasis: false,
    },
    {
      title: '潜意识阴暗面与隐秘渴望',
      accentClass: 'border-l-rose-500/80',
      body: dossier.shadowDeconstruction || '暂无该维度的阴暗面解构内容。',
      emphasis: true,
    },
    {
      title: '心理升华与心流指引',
      accentClass: 'border-l-primary/70',
      body: dossier.psychologicalSublimation || '暂无心理升华指引内容。',
      emphasis: false,
    },
  ];

  const resonanceMeta = dossier.resonanceLevel ? RESONANCE_META[dossier.resonanceLevel] : null;

  return (
    <article className="w-full space-y-6">
      {/* 1. 核心原型标题与四维条形分布（取代空荡荡的 0 分暗圈雷达图） */}
      <header className="space-y-4 pb-5 border-b border-border/60">
        <div className="space-y-1">
          <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
            Primary Archetype
          </div>
          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground leading-snug">
            {dossier.archetypeTitle || '倾向评估中'}
          </h2>
          {dossier.archetypeSubtitle && (
            <p className="text-xs text-muted-foreground leading-relaxed">
              {dossier.archetypeSubtitle}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-3 pt-1">
          {dimensions.map((dim) => (
            <div key={dim.label} className="space-y-1.5">
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-muted-foreground">{dim.label}</span>
                <span className="font-mono font-semibold tabular-nums text-foreground">
                  {dim.value}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-300"
                  style={{ width: `${dim.value}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        {!hasAnyScore && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300">
            <span>该卷宗四维量化分值均为 0（可能触发了兜底报告或模型返回异常结果）。</span>
            {onOpenLlmLogs && (
              <button
                type="button"
                onClick={onOpenLlmLogs}
                className="inline-flex items-center gap-0.5 font-medium underline underline-offset-2 hover:opacity-80 cursor-pointer shrink-0"
              >
                <span>查看 LLM 日志</span>
                <ArrowUpRight className="size-3" />
              </button>
            )}
          </div>
        )}
      </header>

      {/* 2. 三大解构正文：纯净文档流 + 细语义色条 */}
      <div className="divide-y divide-border/50">
        {sections.map((sec) => (
          <section
            key={sec.title}
            className={`py-4 first:pt-0 last:pb-0 pl-4 border-l-2 ${sec.accentClass}`}
          >
            <h3 className="text-xs font-semibold tracking-tight text-foreground mb-2">
              {sec.title}
            </h3>
            <p
              className={`text-[13.5px] leading-7 whitespace-pre-wrap break-words ${
                sec.emphasis ? 'text-foreground' : 'text-foreground/85'
              }`}
            >
              {sec.body}
            </p>
          </section>
        ))}
      </div>

      {/* 3. 关键词与暗面标签 */}
      {(Boolean(dossier.resonanceKeywords?.length) || Boolean(dossier.selectedShadowTags?.length)) && (
        <section className="pt-5 border-t border-border/60 flex flex-wrap gap-x-8 gap-y-4">
          {dossier.resonanceKeywords && dossier.resonanceKeywords.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-medium text-muted-foreground">共鸣关键词</div>
              <div className="flex flex-wrap gap-1.5">
                {dossier.resonanceKeywords.map((kw, i) => (
                  <Badge key={i} variant="secondary" className="text-[11px] font-normal px-2 py-0.5">
                    #{kw}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {dossier.selectedShadowTags && dossier.selectedShadowTags.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-medium text-muted-foreground">暗面标签</div>
              <div className="flex flex-wrap gap-1.5">
                {dossier.selectedShadowTags.map((tag, i) => (
                  <Badge key={i} variant="outline" className="text-[11px] font-normal px-2 py-0.5">
                    {tag}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* 4. 镜像共鸣与用户反馈 */}
      <section className="pt-5 border-t border-border/60 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-foreground">镜像共鸣反馈</h3>
          <div className="flex items-center gap-2">
            {resonanceMeta ? (
              <Badge variant="outline" className={`text-[11px] font-normal ${resonanceMeta.toneClass}`}>
                {resonanceMeta.label}
              </Badge>
            ) : (
              <span className="text-[11px] text-muted-foreground">尚未选择共鸣印记</span>
            )}
            {dossier.resonanceAt && (
              <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                {formatTime(dossier.resonanceAt)}
              </span>
            )}
          </div>
        </div>

        {dossier.resonanceText && (
          <blockquote className="pl-3.5 border-l-2 border-border text-[13px] text-foreground/90 leading-relaxed whitespace-pre-wrap">
            {dossier.resonanceText}
          </blockquote>
        )}
      </section>
    </article>
  );
};
export default DossierAnalysisTab;
