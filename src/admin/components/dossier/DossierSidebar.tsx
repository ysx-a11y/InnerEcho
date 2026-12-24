import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  RefreshCw,
  Trash2,
  Save,
  Loader2,
  ChevronRight,
  ArrowUpRight,
} from 'lucide-react';
import type { AdminDossier } from '../../adminTypes';
import { formatDuration } from '../../adminApi';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Textarea } from '../ui/textarea';
import { adminNotify } from '../ui/adminNotify';
import { cn } from '../../lib/utils';

interface DossierSidebarProps {
  dossier: AdminDossier;
  isReanalyzing: boolean;
  onUpdateParams?: (id: string, patch: { adminNotes?: string }) => Promise<void> | void;
  onReanalyze?: (id: string) => void;
  onDelete?: (id: string) => void;
  onZoomImage?: (url: string) => void;
  onOpenPersonaTab?: () => void;
  onOpenLlmLogs?: () => void;
}

/**
 * 极简检查器 Inspector：单层浅底色 + 左侧 1px 分割线 + 内部细线分段（零套娃卡片）。
 */
export const DossierSidebar: React.FC<DossierSidebarProps> = ({
  dossier,
  isReanalyzing,
  onUpdateParams,
  onReanalyze,
  onDelete,
  onZoomImage,
  onOpenPersonaTab,
  onOpenLlmLogs,
}) => {
  const [notesDraft, setNotesDraft] = useState(dossier.adminNotes || '');
  const [savingNotes, setSavingNotes] = useState(false);

  useEffect(() => {
    setNotesDraft(dossier.adminNotes || '');
  }, [dossier.id, dossier.adminNotes]);

  const savedNotes = dossier.adminNotes || '';
  const isNotesDirty = notesDraft !== savedNotes;

  const handleSaveNotes = async () => {
    if (!onUpdateParams || savingNotes || !isNotesDirty) return;
    setSavingNotes(true);
    try {
      await onUpdateParams(dossier.id, { adminNotes: notesDraft });
      adminNotify.success('管理备注已保存');
    } catch (err) {
      adminNotify.error(err instanceof Error ? err.message : '保存备注失败');
    } finally {
      setSavingNotes(false);
    }
  };

  const credibilityReasons = ((dossier.diagnosticResult?.credibilityReasons ?? []) as unknown[])
    .filter((reason): reason is string => typeof reason === 'string' && reason.trim() !== '');

  const score = dossier.credibilityScore ?? 0;
  const occupation = dossier.q_occupation || dossier.occupation || '';
  const personaTrait = dossier.personaTrait || dossier.q_surfaceTrait || '';
  const profileSummary = [
    dossier.gender,
    dossier.age ? `${dossier.age}岁` : '',
    dossier.maritalStatus,
  ].filter(Boolean).join(' · ');

  return (
    <aside className="w-full lg:w-[292px] xl:w-[312px] shrink-0 border-t lg:border-t-0 lg:border-l border-border/60 bg-muted/15 divide-y divide-border/60 flex flex-col lg:sticky lg:top-0 lg:self-start">
      {/* 1. 常驻作答者速览 */}
      <section className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            作答者速览
          </h3>
          {onOpenPersonaTab && (
            <button
              type="button"
              onClick={onOpenPersonaTab}
              className="inline-flex items-center gap-0.5 text-[11px] text-primary hover:underline cursor-pointer"
            >
              <span>完整自白</span>
              <ChevronRight className="size-3" />
            </button>
          )}
        </div>

        <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-xs">
          <div className="min-w-0">
            <dt className="text-[10px] text-muted-foreground">真实职业</dt>
            <dd className="font-medium text-foreground break-words">{occupation || '未填写'}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[10px] text-muted-foreground">基础属性</dt>
            <dd className="text-foreground break-words">
              {profileSummary || '未填写'}
              {dossier.hasBoyfriend ? `（${dossier.hasBoyfriend}）` : ''}
            </dd>
          </div>
          <div className="col-span-2 min-w-0">
            <dt className="text-[10px] text-muted-foreground">人前特质</dt>
            <dd className="font-medium text-foreground break-words leading-snug">{personaTrait || '未填写'}</dd>
          </div>
          {dossier.email && (
            <div className="col-span-2 min-w-0">
              <dt className="text-[10px] text-muted-foreground">邮箱</dt>
              <dd className="font-mono text-[11px] text-foreground truncate">{dossier.email}</dd>
            </div>
          )}
        </dl>

        {dossier.avatarUrls && dossier.avatarUrls.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {dossier.avatarUrls.slice(0, 4).map((url, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onZoomImage?.(url)}
                className="size-10 rounded overflow-hidden border border-border/70 hover:ring-2 hover:ring-primary transition-all cursor-zoom-in shrink-0"
                title="点击放大查看照片"
              >
                <img src={url} alt={`照片 ${idx + 1}`} className="w-full h-full object-cover" />
              </button>
            ))}
            {dossier.avatarUrls.length > 4 && (
              <button
                type="button"
                onClick={onOpenPersonaTab}
                className="size-10 rounded border border-dashed border-border flex items-center justify-center text-[10px] text-muted-foreground hover:text-foreground cursor-pointer"
              >
                +{dossier.avatarUrls.length - 4}
              </button>
            )}
          </div>
        )}
      </section>

      {/* 2. 遥测与可信度 */}
      <section className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            遥测与可信度
          </h3>
          <Badge
            variant="outline"
            className={cn(
              'text-[10px] px-1.5 py-0 h-4.5 font-mono tabular-nums',
              score >= 80
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'border-destructive/40 bg-destructive/10 text-destructive'
            )}
          >
            {(dossier.credibilityLevel || 'LOW').toUpperCase()} · {score}
          </Badge>
        </div>

        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground">作答总耗时</span>
          <span className="font-mono font-medium tabular-nums text-foreground">
            {formatDuration(dossier.durationSeconds)}
          </span>
        </div>

        <div className="space-y-1.5">
          <span className="text-[10px] text-muted-foreground block">判定依据</span>
          {credibilityReasons.length > 0 ? (
            credibilityReasons.map((reason) => (
              <div key={reason} className="text-[11px] text-foreground/90 flex items-start gap-1.5 leading-snug">
                <AlertCircle className="size-3 text-amber-500 shrink-0 mt-0.5" />
                <span>{reason}</span>
              </div>
            ))
          ) : (
            <p className="text-[11px] text-muted-foreground leading-snug">
              暂无判定依据记录，可重新运行诊断。
            </p>
          )}
        </div>
      </section>

      {/* 3. 内部管理备注 */}
      <section className="p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            内部备注
          </h3>
          {isNotesDirty && (
            <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">
              未保存
            </span>
          )}
        </div>
        <Textarea
          placeholder="填写内部追踪备注（Ctrl+Enter 保存）"
          value={notesDraft}
          onChange={(e) => setNotesDraft(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              void handleSaveNotes();
            }
          }}
          className="min-h-[88px] bg-background text-xs resize-y leading-relaxed"
        />
        {onUpdateParams && (
          <Button
            variant={isNotesDirty ? 'default' : 'outline'}
            size="sm"
            onClick={() => void handleSaveNotes()}
            disabled={!isNotesDirty || savingNotes}
            className="w-full text-xs h-8 gap-1.5"
          >
            {savingNotes ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Save className="size-3.5" />
            )}
            <span>{savingNotes ? '保存中...' : isNotesDirty ? '保存备注' : '已保存'}</span>
          </Button>
        )}
      </section>

      {/* 4. 操作 */}
      <section className="p-4 space-y-2">
        {onReanalyze && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => onReanalyze(dossier.id)}
            disabled={isReanalyzing}
            className="w-full text-xs h-8 gap-1.5"
          >
            <RefreshCw className={`size-3.5 ${isReanalyzing ? 'animate-spin' : ''}`} />
            <span>{isReanalyzing ? '重新诊断中...' : '重新运行 LLM 诊断'}</span>
          </Button>
        )}

        {onOpenLlmLogs && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onOpenLlmLogs}
            className="w-full text-xs h-8 gap-1.5 text-muted-foreground hover:text-foreground"
          >
            <span>查看 LLM 调用日志</span>
            <ArrowUpRight className="size-3.5" />
          </Button>
        )}

        {onDelete && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onDelete(dossier.id)}
            className="w-full text-xs h-8 gap-1.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 className="size-3.5" />
            <span>物理删除此卷宗</span>
          </Button>
        )}
      </section>
    </aside>
  );
};
export default DossierSidebar;
