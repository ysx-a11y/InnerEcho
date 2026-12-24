import React, { useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  X,
  Loader2,
  Maximize2,
  PanelLeft,
  PanelRight,
} from 'lucide-react';
import type { AdminDossier } from '../../adminTypes';
import { formatTime } from '../../adminApi';
import { DossierAnalysisTab } from './DossierAnalysisTab';
import { DossierQuizTab, type QuizCompletedBank, type QuizMediaEntry, type QuizQuestionLog } from './DossierQuizTab';
import { DossierPersonaTab } from './DossierPersonaTab';
import { DossierSidebar } from './DossierSidebar';
import { Button } from '../ui/button';
import { adminNotify } from '../ui/adminNotify';
import { cn } from '../../lib/utils';

export interface DossierAuditViewProps {
  dossier: AdminDossier | null;
  loading?: boolean;
  /** 是否在 Modal 内渲染（右侧显示标准关闭按钮）。 */
  variant?: 'pane' | 'modal';
  onBack?: () => void;
  onClose?: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
  queuePositionLabel?: string;
  /** 左侧队列显隐控制（仅分栏连审模式传入）。 */
  queueOpen?: boolean;
  onToggleQueue?: () => void;
  /** 弹窗快速展开当前卷宗。 */
  onOpenModal?: () => void;
  onUpdateParams?: (id: string, patch: { adminNotes?: string }) => Promise<void> | void;
  onReanalyze?: (id: string) => void;
  onDelete?: (id: string) => void;
  reanalyzingId?: string | null;
  onZoomImage?: (url: string) => void;
  onOpenLlmLogs?: () => void;
}

/**
 * 统一的卷宗审计视图内核（极简文档流 + 可折叠右侧检查器 + 单一整体滚动）。
 * 正文区与检查器共享同一个滚动容器，避免「只有中间一小块在动」的局促感。
 */
export const DossierAuditView: React.FC<DossierAuditViewProps> = ({
  dossier,
  loading = false,
  variant = 'pane',
  onBack,
  onClose,
  onPrev,
  onNext,
  hasPrev = false,
  hasNext = false,
  queuePositionLabel,
  queueOpen,
  onToggleQueue,
  onOpenModal,
  onUpdateParams,
  onReanalyze,
  onDelete,
  reanalyzingId,
  onZoomImage,
  onOpenLlmLogs,
}) => {
  const [activeTab, setActiveTab] = useState<'analysis' | 'quiz' | 'persona'>('analysis');
  const [copiedId, setCopiedId] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(true);

  if (loading && !dossier) {
    return (
      <div className="flex flex-1 h-full min-h-[320px] items-center justify-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="size-4 animate-spin text-primary" />
        <span>正在加载卷宗档案...</span>
      </div>
    );
  }

  if (!dossier) {
    return (
      <div className="flex flex-1 h-full min-h-[320px] items-center justify-center text-xs text-muted-foreground">
        从左侧选择一份卷宗开始审阅
      </div>
    );
  }

  const isReanalyzing = reanalyzingId === dossier.id;
  const quizPayload = dossier.quizPayload || {};
  const completedBanks = (Array.isArray(quizPayload.completedBanks) ? quizPayload.completedBanks : []) as QuizCompletedBank[];
  const questionLogs = (Array.isArray(quizPayload.questionLogs) ? quizPayload.questionLogs : []) as QuizQuestionLog[];
  const userTextAnswers = (quizPayload.userTextAnswers || {}) as Record<string, string>;
  const userMediaAttachments = (quizPayload.userMediaAttachments || {}) as Record<string, QuizMediaEntry[]>;

  const allMediaEntries = Object.entries(userMediaAttachments).flatMap(([qId, list]) =>
    Array.isArray(list) ? list.map((item) => ({ ...item, qId })) : []
  );

  const totalQuestionsCount =
    completedBanks.reduce((acc, b) => acc + (b.questions?.length || 0), 0) || questionLogs.length;

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(dossier.id);
      setCopiedId(true);
      adminNotify.info('已复制卷宗 ID');
      setTimeout(() => setCopiedId(false), 1600);
    } catch {
      adminNotify.error('复制失败，请手动选中复制');
    }
  };

  const tabs: { key: 'analysis' | 'quiz' | 'persona'; label: string }[] = [
    { key: 'analysis', label: '分析报告' },
    { key: 'quiz', label: `答卷明细 (${totalQuestionsCount})` },
    { key: 'persona', label: '身份与自白' },
  ];

  return (
    <div className="flex flex-1 flex-col min-h-0 min-w-0 bg-background">
      {/* 单行超紧凑工具栏：最大化阅读视口 */}
      <header className="h-11 px-3 sm:px-4 border-b border-border/70 bg-background shrink-0 flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          {onToggleQueue && (
            <Button
              variant="ghost"
              size="icon"
              className="hidden lg:inline-flex size-7 text-muted-foreground hover:text-foreground shrink-0"
              onClick={onToggleQueue}
              title={queueOpen ? '收起卷宗队列' : '展开卷宗队列'}
              aria-label={queueOpen ? '收起卷宗队列' : '展开卷宗队列'}
            >
              <PanelLeft className={cn('size-3.5', queueOpen && 'text-foreground')} />
            </Button>
          )}
          {onBack && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onBack}
              className="h-7 px-2 text-xs gap-1 shrink-0 text-muted-foreground hover:text-foreground"
              title="返回列表 (Esc)"
            >
              <ArrowLeft className="size-3.5" />
              <span className="hidden sm:inline">返回</span>
            </Button>
          )}
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-sm font-semibold tracking-tight text-foreground truncate">
              {dossier.nickname || '匿名访客'}
            </h2>
            <button
              type="button"
              onClick={() => void handleCopyId()}
              title="点击复制卷宗 ID"
              className="hidden sm:inline-flex items-center gap-1 rounded border border-border/70 bg-muted/30 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
            >
              <span>#{dossier.id.slice(-10)}</span>
              {copiedId ? (
                <Check className="size-2.5 text-emerald-500" />
              ) : (
                <Copy className="size-2.5" />
              )}
            </button>
            {loading && <Loader2 className="size-3 animate-spin text-primary shrink-0" />}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {(onPrev || onNext) && (
            <div className="flex items-center gap-1 mr-1">
              {queuePositionLabel && (
                <span className="font-mono text-[10px] text-muted-foreground mr-0.5 hidden sm:inline tabular-nums">
                  {queuePositionLabel}
                </span>
              )}
              <Button
                variant="outline"
                size="icon"
                className="size-7"
                disabled={!hasPrev}
                onClick={onPrev}
                title="上一份 (K / ↑)"
                aria-label="上一份卷宗"
              >
                <ChevronLeft className="size-3.5" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="size-7"
                disabled={!hasNext}
                onClick={onNext}
                title="下一份 (J / ↓)"
                aria-label="下一份卷宗"
              >
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          )}

          {onOpenModal && variant === 'pane' && (
            <Button
              variant="ghost"
              size="icon"
              className="size-7 text-muted-foreground hover:text-foreground"
              onClick={onOpenModal}
              title="弹窗放大打开"
              aria-label="弹窗放大打开"
            >
              <Maximize2 className="size-3.5" />
            </Button>
          )}

          <Button
            variant="ghost"
            size="icon"
            className="size-7 text-muted-foreground hover:text-foreground"
            onClick={() => setInspectorOpen((v) => !v)}
            title={inspectorOpen ? '收起右侧属性栏' : '展开右侧属性栏'}
            aria-label={inspectorOpen ? '收起右侧属性栏' : '展开右侧属性栏'}
          >
            <PanelRight className={cn('size-3.5', inspectorOpen && 'text-foreground')} />
          </Button>

          {variant === 'modal' && onClose && (
            <Button
              variant="ghost"
              size="icon"
              className="size-7 text-muted-foreground hover:text-foreground ml-0.5"
              onClick={onClose}
              aria-label="关闭"
            >
              <X className="size-4" />
            </Button>
          )}
        </div>
      </header>

      {/* 单一整体滚动区：元信息 + 吸顶下划线标签 + 正文与检查器同步滚动 */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div
          className={cn(
            'flex flex-col min-h-full',
            inspectorOpen && 'lg:flex-row'
          )}
        >
          {/* 左主阅读区 */}
          <div className="flex-1 min-w-0 flex flex-col">
            {/* 极简吸顶 Tab 栏 + 时间戳（随阅读区无缝衔接） */}
            <div className="sticky top-0 z-10 px-4 sm:px-6 pt-2 border-b border-border/60 bg-background/95 backdrop-blur-xs flex flex-wrap items-center justify-between gap-3">
              <nav className="flex items-center gap-5 -mb-px overflow-x-auto" aria-label="卷宗详情视图">
                {tabs.map((tab) => {
                  const active = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveTab(tab.key)}
                      className={cn(
                        'pb-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                        active
                          ? 'border-foreground text-foreground'
                          : 'border-transparent text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </nav>
              <span className="font-mono text-[10px] text-muted-foreground pb-2 truncate hidden sm:inline tabular-nums">
                {formatTime(dossier.createdAt)} · {dossier.deviceId || '未记录设备'}
              </span>
            </div>

            <div className="px-4 sm:px-5 py-4 flex-1">
              {activeTab === 'analysis' && (
                <DossierAnalysisTab dossier={dossier} onOpenLlmLogs={onOpenLlmLogs} />
              )}
              {activeTab === 'quiz' && (
                <DossierQuizTab
                  completedBanks={completedBanks}
                  questionLogs={questionLogs}
                  userTextAnswers={userTextAnswers}
                  userMediaAttachments={userMediaAttachments}
                  allMediaEntries={allMediaEntries}
                  totalQuestionsCount={totalQuestionsCount}
                  onZoomImage={onZoomImage}
                />
              )}
              {activeTab === 'persona' && (
                <DossierPersonaTab dossier={dossier} onZoomImage={onZoomImage} />
              )}
            </div>
          </div>

          {/* 右检查器 Inspector：与正文共用外层滚动容器，滑滚轮任意位置都能顺畅滑动 */}
          {inspectorOpen && (
            <DossierSidebar
              dossier={dossier}
              isReanalyzing={isReanalyzing}
              onUpdateParams={onUpdateParams}
              onReanalyze={onReanalyze}
              onDelete={onDelete}
              onZoomImage={onZoomImage}
              onOpenPersonaTab={() => setActiveTab('persona')}
              onOpenLlmLogs={onOpenLlmLogs}
            />
          )}
        </div>
      </div>
    </div>
  );
};

export default DossierAuditView;
