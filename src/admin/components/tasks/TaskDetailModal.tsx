import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { formatTime } from '../../adminApi';
import type { AdminTaskSummary } from '../../adminTypes';
import { DictBadge } from '../ui/DictBadge';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { AdminImageLightbox } from '../ui/AdminImageLightbox';
import { adminNotify } from '../ui/adminNotify';

interface TaskDetailModalProps {
  task: AdminTaskSummary | null;
  onClose: () => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  routine: '日常记录',
  persona: '日常记录',
  subconscious: '潜意识探索',
  secret: '隐秘想法',
  shadow: '隐秘想法',
  dream: '梦境记录',
};

export const TaskDetailModal: React.FC<TaskDetailModalProps> = ({ task, onClose }) => {
  const [copiedText, setCopiedText] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [zoomedImg, setZoomedImg] = useState<string | null>(null);

  if (!task) return null;

  const isCompleted = task.status === 'completed';
  const isAbandoned = task.status === 'abandoned';
  const categoryLabel = CATEGORY_LABELS[task.category] || '常规任务';

  const handleCopyText = async () => {
    if (!task.textContent) return;
    try {
      await navigator.clipboard.writeText(task.textContent);
      setCopiedText(true);
      adminNotify.info('已复制自白文本');
      setTimeout(() => setCopiedText(false), 1600);
    } catch {
      adminNotify.error('复制失败，请手动选中复制');
    }
  };

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(task.id);
      setCopiedId(true);
      adminNotify.info('已复制任务 ID');
      setTimeout(() => setCopiedId(false), 1600);
    } catch {
      adminNotify.error('复制失败，请手动选中复制');
    }
  };

  return (
    <>
      <Dialog open={Boolean(task)} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="w-[calc(100%-1.5rem)] max-w-2xl max-h-[88svh] overflow-hidden flex flex-col p-0 gap-0 bg-background">
          <DialogHeader className="px-5 py-4 pe-14 border-b border-border/70 bg-background text-start shrink-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyId()}
                title="点击复制任务 ID"
                className="inline-flex items-center gap-1 rounded border border-border/70 bg-muted/30 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                <span>{task.id}</span>
                {copiedId ? <Check className="size-2.5 text-emerald-500" /> : <Copy className="size-2.5" />}
              </button>
              <DictBadge dictCode="task_progress_status" value={task.status} size="xs" />
              <span className="text-[11px] text-muted-foreground">{categoryLabel}</span>
            </div>

            <DialogTitle className="text-base font-semibold tracking-tight text-foreground leading-snug">
              {task.title || '无标题任务'}
            </DialogTitle>
            <DialogDescription className="sr-only">
              查看任务要求、接取用户信息与已提交的自白及附件成果。
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
            {/* 元信息细线条 */}
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3 pb-4 border-b border-border/60 text-xs">
              <div className="min-w-0">
                <dt className="text-[11px] text-muted-foreground mb-0.5">接取用户</dt>
                <dd className="font-medium text-foreground truncate">{task.nickname || '神秘客'}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[11px] text-muted-foreground mb-0.5">联系邮箱</dt>
                <dd className="font-mono text-[11px] text-foreground truncate">{task.email || '—'}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[11px] text-muted-foreground mb-0.5">接取时间</dt>
                <dd className="font-mono text-[11px] text-foreground tabular-nums">
                  {formatTime(task.acceptedAt)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[11px] text-muted-foreground mb-0.5">完成时间</dt>
                <dd className="font-mono text-[11px] text-foreground tabular-nums">
                  {task.completedAt ? formatTime(task.completedAt) : '—'}
                </dd>
              </div>
            </dl>

            {/* 任务预设要求 */}
            <section className="space-y-1.5">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                任务要求
              </h3>
              <p className="pl-3.5 border-l-2 border-border text-[13px] text-foreground/85 leading-relaxed whitespace-pre-wrap">
                {task.description || '无特定预设要求'}
              </p>
            </section>

            {/* 交付成果 */}
            <section className="space-y-3 pt-1">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-border/60">
                <h3 className="text-xs font-semibold text-foreground">提交自白与成果</h3>
                {task.textContent && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void handleCopyText()}
                    className="h-6 text-[11px] gap-1 px-2 text-muted-foreground hover:text-foreground"
                  >
                    {copiedText ? <Check className="size-3 text-emerald-500" /> : <Copy className="size-3" />}
                    <span>{copiedText ? '已复制' : '复制全文'}</span>
                  </Button>
                )}
              </div>

              {isCompleted ? (
                <div className="space-y-5">
                  <p className="text-[13.5px] leading-7 text-foreground whitespace-pre-wrap break-words select-text">
                    {task.textContent || '（该任务无文字描述提交）'}
                  </p>

                  {task.attachments && task.attachments.length > 0 && (
                    <div className="space-y-3 pt-4 border-t border-border/60">
                      <h4 className="text-[11px] font-medium text-muted-foreground">
                        交付附件 ({task.attachments.length})
                      </h4>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {task.attachments.map((att, idx: number) => {
                          if (att.type === 'image' || att.dataUrl?.startsWith('data:image')) {
                            return (
                              <button
                                key={att.id || idx}
                                type="button"
                                onClick={() => setZoomedImg(att.dataUrl || null)}
                                className="rounded-md border border-border/70 overflow-hidden bg-muted/20 p-2 flex items-center gap-3 text-start hover:bg-muted/40 transition-colors cursor-zoom-in"
                              >
                                <img
                                  src={att.dataUrl}
                                  alt="成果图片"
                                  className="size-16 rounded object-cover border border-border/70 shrink-0"
                                />
                                <div className="min-w-0 flex-1">
                                  <span className="text-xs font-medium block text-foreground truncate">
                                    自白图片 {idx + 1}
                                  </span>
                                  <span className="text-[11px] text-muted-foreground block">
                                    点击放大查验
                                  </span>
                                </div>
                              </button>
                            );
                          }
                          if (
                            att.type === 'audio' ||
                            att.dataUrl?.startsWith('data:audio') ||
                            att.type?.startsWith('audio/')
                          ) {
                            return (
                              <div
                                key={att.id || idx}
                                className="p-3 rounded-md border border-border/70 bg-muted/15 flex flex-col gap-2 col-span-full"
                              >
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="font-medium text-foreground">录音自白</span>
                                  {att.durationSeconds && (
                                    <span className="font-mono text-muted-foreground tabular-nums">
                                      {Math.round(att.durationSeconds)}s
                                    </span>
                                  )}
                                </div>
                                <audio src={att.dataUrl} controls className="h-8 w-full" />
                              </div>
                            );
                          }
                          if (
                            att.type === 'video' ||
                            att.dataUrl?.startsWith('data:video') ||
                            att.type?.startsWith('video/')
                          ) {
                            return (
                              <div
                                key={att.id || idx}
                                className="p-3 rounded-md border border-border/70 bg-muted/15 flex flex-col gap-2 col-span-full"
                              >
                                <span className="text-[11px] font-medium text-foreground">视频记录</span>
                                <video src={att.dataUrl} controls className="w-full max-h-60 rounded bg-black" />
                              </div>
                            );
                          }
                          return null;
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ) : isAbandoned ? (
                <div className="pl-3.5 border-l-2 border-l-destructive/70 py-1 text-xs space-y-0.5">
                  <div className="font-medium text-destructive">用户已主动放弃该任务</div>
                  <div className="text-muted-foreground">未提交任何文本自白或媒体附件。</div>
                </div>
              ) : (
                <div className="pl-3.5 border-l-2 border-l-border py-1 text-xs space-y-0.5">
                  <div className="font-medium text-foreground">任务进行中</div>
                  <div className="text-muted-foreground">用户已接取该任务，尚未提交交付成果。</div>
                </div>
              )}
            </section>
          </div>
        </DialogContent>
      </Dialog>

      <AdminImageLightbox imageUrl={zoomedImg} onClose={() => setZoomedImg(null)} />
    </>
  );
};

export default TaskDetailModal;
