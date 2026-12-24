import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, RotateCcw, Save } from 'lucide-react';
import { interrogationApi, formatTime } from '../adminApi';
import type { AdminInterrogationConfig, AdminInterrogationSession } from '../adminTypes';
import { PageHeader } from './layout/PagePrimitives';
import { InterrogationSessionsPanel } from './interrogation/InterrogationSessionsPanel';
import { adminNotify } from './ui/adminNotify';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';
import { cn } from '../lib/utils';

const TURN_RANGE = { min: 1, max: 20 };
const INPUT_RANGE = { min: 64, max: 8000 };
const OUTPUT_RANGE = { min: 32, max: 2000 };
const PROMPT_LIMITS = { interrogatorPrompt: 4000, summaryPrompt: 1600 } as const;

export const InterrogationWorkbench: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'config' | 'sessions'>('config');
  const [config, setConfig] = useState<AdminInterrogationConfig | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState<string>('');
  const [sessions, setSessions] = useState<AdminInterrogationSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [configRes, sessionsRes] = await Promise.all([
        interrogationApi.getConfig(),
        interrogationApi.listSessions(30),
      ]);
      if (configRes.success) {
        setConfig(configRes.config);
        setSavedSnapshot(JSON.stringify(configRes.config));
      }
      if (sessionsRes.success) setSessions(sessionsRes.items);
    } catch {
      adminNotify.error('加载审讯室配置失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const updateField = (key: 'maxTurns' | 'maxInputTokens' | 'maxOutputTokens', raw: string) => {
    if (!config) return;
    const value = Number(raw);
    setConfig({ ...config, [key]: Number.isFinite(value) ? value : 0 });
  };

  const updatePrompt = (key: 'interrogatorPrompt' | 'summaryPrompt', raw: string) => {
    if (!config) return;
    setConfig({ ...config, [key]: raw });
  };

  const isDirty = Boolean(config && JSON.stringify(config) !== savedSnapshot);

  const validate = (): string | null => {
    if (!config) return '配置未加载';
    if (config.maxTurns < TURN_RANGE.min || config.maxTurns > TURN_RANGE.max) {
      return `对话轮数需在 ${TURN_RANGE.min}-${TURN_RANGE.max} 之间`;
    }
    if (config.maxInputTokens < INPUT_RANGE.min || config.maxInputTokens > INPUT_RANGE.max) {
      return `输入 token 需在 ${INPUT_RANGE.min}-${INPUT_RANGE.max} 之间`;
    }
    if (config.maxOutputTokens < OUTPUT_RANGE.min || config.maxOutputTokens > OUTPUT_RANGE.max) {
      return `输出 token 需在 ${OUTPUT_RANGE.min}-${OUTPUT_RANGE.max} 之间`;
    }
    if (config.interrogatorPrompt.length > PROMPT_LIMITS.interrogatorPrompt) {
      return `审讯者提示词不能超过 ${PROMPT_LIMITS.interrogatorPrompt} 个字符`;
    }
    if (config.summaryPrompt.length > PROMPT_LIMITS.summaryPrompt) {
      return `总结提示词不能超过 ${PROMPT_LIMITS.summaryPrompt} 个字符`;
    }
    return null;
  };

  const handleSave = async () => {
    if (!config) return;
    const error = validate();
    if (error) {
      adminNotify.error(error);
      return;
    }
    try {
      setSaving(true);
      const res = await interrogationApi.updateConfig({
        maxTurns: config.maxTurns,
        maxInputTokens: config.maxInputTokens,
        maxOutputTokens: config.maxOutputTokens,
        interrogatorPrompt: config.interrogatorPrompt,
        summaryPrompt: config.summaryPrompt,
      });
      if (res.success) {
        setConfig(res.config);
        setSavedSnapshot(JSON.stringify(res.config));
        adminNotify.success('审讯室配置已保存，下一轮对话即刻生效');
      } else {
        adminNotify.error('保存失败');
      }
    } catch {
      adminNotify.error('保存失败，请检查网络');
    } finally {
      setSaving(false);
    }
  };

  const handleResetPrompt = async (key: 'interrogatorPrompt' | 'summaryPrompt') => {
    if (!config) return;
    try {
      setSaving(true);
      const res = await interrogationApi.updateConfig(
        key === 'interrogatorPrompt' ? { interrogatorPrompt: '' } : { summaryPrompt: '' }
      );
      if (res.success) {
        setConfig(res.config);
        setSavedSnapshot(JSON.stringify(res.config));
        adminNotify.success(key === 'interrogatorPrompt' ? '审讯者提示词已恢复默认' : '总结提示词已恢复默认');
      } else {
        adminNotify.error('恢复默认失败，请稍后重试');
      }
    } catch {
      adminNotify.error('网络异常，恢复失败');
    } finally {
      setSaving(false);
    }
  };

  const promptFields = [
    {
      key: 'interrogatorPrompt' as const,
      title: '审讯者系统提示词',
      sub: '{{dossier}} 自动替换为受访者档案',
      limit: PROMPT_LIMITS.interrogatorPrompt,
    },
    {
      key: 'summaryPrompt' as const,
      title: '总结系统提示词',
      sub: '整理核心矛盾、回避问题与追问',
      limit: PROMPT_LIMITS.summaryPrompt,
    },
  ];

  return (
    <div className="flex flex-1 flex-col min-h-0 h-full w-full gap-3">
      <PageHeader
        title="审讯室沙盒"
        description={`单场最多 ${config?.maxTurns ?? 5} 轮对话，提示词保存后下一轮即刻生效`}
        meta={
          config?.updatedAt ? (
            <span className="font-mono text-[11px] text-muted-foreground tabular-nums hidden sm:inline">
              保存于 {formatTime(config.updatedAt)}
            </span>
          ) : undefined
        }
        actions={
          <>
            {isDirty && (
              <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                有未保存修改
              </span>
            )}
            <Button
              size="sm"
              variant={isDirty ? 'default' : 'outline'}
              onClick={() => void handleSave()}
              disabled={saving || !config || !isDirty}
              className="h-8 gap-1.5 text-xs px-3"
            >
              {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
              <span>{saving ? '保存中…' : isDirty ? '保存配置' : '已保存'}</span>
            </Button>
          </>
        }
      />

      {/* 下划线子视图切换 + 右侧内联超参数（不占整行） */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 shrink-0">
        <div role="tablist" aria-label="审讯室视图" className="flex items-center gap-5">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'config'}
            onClick={() => setActiveTab('config')}
            className={cn(
              'pb-2 text-xs font-medium border-b-2 -mb-px transition-colors whitespace-nowrap shrink-0 cursor-pointer',
              activeTab === 'config'
                ? 'border-foreground text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            提示词配置
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'sessions'}
            onClick={() => setActiveTab('sessions')}
            className={cn(
              'pb-2 text-xs font-medium border-b-2 -mb-px transition-colors whitespace-nowrap shrink-0 cursor-pointer',
              activeTab === 'sessions'
                ? 'border-foreground text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            会话记录 ({sessions.length})
          </button>
        </div>

        {activeTab === 'config' && config && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pb-2 text-xs">
            <label className="flex items-center gap-1.5 text-muted-foreground">
              <span>轮数</span>
              <Input
                type="number"
                min={TURN_RANGE.min}
                max={TURN_RANGE.max}
                value={config.maxTurns}
                onChange={(event) => updateField('maxTurns', event.target.value)}
                className="h-7 w-14 bg-background px-1.5 text-center text-xs font-mono tabular-nums text-foreground"
              />
            </label>
            <label className="flex items-center gap-1.5 text-muted-foreground">
              <span>输入上限</span>
              <Input
                type="number"
                min={INPUT_RANGE.min}
                max={INPUT_RANGE.max}
                step={64}
                value={config.maxInputTokens}
                onChange={(event) => updateField('maxInputTokens', event.target.value)}
                className="h-7 w-[72px] bg-background px-1.5 text-center text-xs font-mono tabular-nums text-foreground"
              />
              <span className="text-[10px]">tok</span>
            </label>
            <label className="flex items-center gap-1.5 text-muted-foreground">
              <span>输出上限</span>
              <Input
                type="number"
                min={OUTPUT_RANGE.min}
                max={OUTPUT_RANGE.max}
                step={32}
                value={config.maxOutputTokens}
                onChange={(event) => updateField('maxOutputTokens', event.target.value)}
                className="h-7 w-[72px] bg-background px-1.5 text-center text-xs font-mono tabular-nums text-foreground"
              />
              <span className="text-[10px]">tok</span>
            </label>
          </div>
        )}
      </div>

      {loading && !config ? (
        <div className="flex flex-1 items-center justify-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="size-4 animate-spin text-primary" />
          <span>正在读取审讯室配置…</span>
        </div>
      ) : activeTab === 'config' ? (
        /* 撑满剩余视口高度的双列编辑器（单层边框 + 1px 中线分割，告别矮框与套娃） */
        <div className="flex-1 min-h-[360px] rounded-lg border border-border/70 bg-card/40 overflow-hidden grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-border/60">
          {promptFields.map((item) => {
            const len = config?.[item.key].length ?? 0;
            const isOver = len > item.limit;
            return (
              <section key={item.key} className="flex flex-col min-h-0 h-full">
                <header className="px-4 py-2.5 border-b border-border/50 flex items-center justify-between gap-2 shrink-0 bg-muted/15">
                  <div className="min-w-0">
                    <h2 className="text-xs font-semibold text-foreground truncate">{item.title}</h2>
                    <p className="text-[11px] text-muted-foreground truncate">{item.sub}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={cn(
                        'font-mono text-[11px] tabular-nums',
                        isOver ? 'text-destructive font-semibold' : 'text-muted-foreground'
                      )}
                    >
                      {len} / {item.limit}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void handleResetPrompt(item.key)}
                      disabled={saving}
                      className="h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground gap-1"
                      title="恢复默认提示词模板"
                    >
                      <RotateCcw className="size-3" />
                      <span>恢复默认</span>
                    </Button>
                  </div>
                </header>
                <Textarea
                  value={config?.[item.key] ?? ''}
                  onChange={(event) => updatePrompt(item.key, event.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                      e.preventDefault();
                      void handleSave();
                    }
                  }}
                  spellCheck={false}
                  className="flex-1 min-h-[260px] w-full rounded-none border-0 bg-transparent px-4 py-3 text-[13px] leading-relaxed font-mono resize-none focus-visible:ring-0 focus-visible:ring-offset-0"
                  placeholder="在此配置系统提示词..."
                />
              </section>
            );
          })}
        </div>
      ) : (
        <InterrogationSessionsPanel sessions={sessions} />
      )}
    </div>
  );
};

export default InterrogationWorkbench;
