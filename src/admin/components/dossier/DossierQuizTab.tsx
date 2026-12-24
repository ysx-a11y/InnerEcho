import React from 'react';
import { Check, Clock } from 'lucide-react';
import { DossierMediaAttachments, type DossierMediaItem } from './DossierMediaAttachments';
import { Badge } from '../ui/badge';

export type QuizMediaEntry = DossierMediaItem;

export interface QuizQuestionOption {
  id?: string;
  text?: string;
  [key: string]: unknown;
}

export interface QuizQuestionItem {
  id?: string;
  title?: string;
  type?: string;
  scenario?: string;
  options?: QuizQuestionOption[];
  [key: string]: unknown;
}

export interface QuizCompletedBank {
  id?: string;
  name?: string;
  description?: string;
  questions?: QuizQuestionItem[];
  [key: string]: unknown;
}

export interface QuizQuestionLog {
  questionId?: string;
  durationMs?: number;
  interactionCount?: number;
  finalValue?: {
    selectedOptions?: string[];
    textInput?: string;
    attachments?: QuizMediaEntry[];
  };
  [key: string]: unknown;
}

interface DossierQuizTabProps {
  completedBanks: QuizCompletedBank[];
  questionLogs: QuizQuestionLog[];
  userTextAnswers: Record<string, string>;
  userMediaAttachments: Record<string, QuizMediaEntry[]>;
  allMediaEntries: QuizMediaEntry[];
  totalQuestionsCount: number;
  onZoomImage?: (url: string) => void;
}

export const DossierQuizTab: React.FC<DossierQuizTabProps> = ({
  completedBanks,
  questionLogs,
  userTextAnswers,
  userMediaAttachments,
  allMediaEntries,
  totalQuestionsCount,
  onZoomImage,
}) => {
  return (
    <div className="w-full space-y-5">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-border/60">
        <h3 className="text-xs font-semibold text-foreground">答卷题目与作答明细</h3>
        <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
          共 {totalQuestionsCount} 题
        </span>
      </div>

      {allMediaEntries.length > 0 && (
        <section className="space-y-2 pb-4 border-b border-border/60">
          <div className="text-[11px] font-medium text-muted-foreground">
            全卷媒体附件 ({allMediaEntries.length})
          </div>
          <DossierMediaAttachments attachments={allMediaEntries} title="全卷媒体成果" onZoomImage={onZoomImage} />
        </section>
      )}

      {completedBanks.length > 0 ? (
        completedBanks.map((bank, bIdx) => (
          <section key={bank.id || bIdx} className="space-y-1">
            <div className="flex flex-wrap items-baseline gap-2 pb-2">
              <span className="font-mono text-[10px] text-muted-foreground uppercase">
                Bank {bIdx + 1}
              </span>
              <h4 className="text-sm font-semibold text-foreground">
                {bank.name || '标准倾向测试题库'}
              </h4>
              {bank.description && (
                <span className="text-[11px] text-muted-foreground">{bank.description}</span>
              )}
            </div>

            <div className="divide-y divide-border/50 border-t border-b border-border/60">
              {(bank.questions || []).map((q, qIdx) => {
                const log: Partial<QuizQuestionLog> = questionLogs.find((l) => l.questionId === q.id) || {};
                const userSelectedIds = log.finalValue?.selectedOptions || [];
                const textAnswer = (q.id ? userTextAnswers[q.id] : undefined) || log.finalValue?.textInput;
                const questionMedia = (q.id ? userMediaAttachments[q.id] : undefined) || log.finalValue?.attachments || [];

                return (
                  <div key={q.id || qIdx} className="py-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="font-mono text-[11px] text-muted-foreground pt-0.5 tabular-nums shrink-0 w-7">
                          Q{qIdx + 1}
                        </span>
                        <span className="text-[13px] font-medium text-foreground leading-relaxed break-words">
                          {q.title}
                        </span>
                      </div>
                      {log.durationMs !== undefined && (
                        <span className="font-mono text-[11px] text-muted-foreground whitespace-nowrap shrink-0 inline-flex items-center gap-1 pt-0.5 tabular-nums">
                          <Clock className="size-3" />
                          {(log.durationMs / 1000).toFixed(1)}s · {log.interactionCount || 1}次
                        </span>
                      )}
                    </div>

                    {q.scenario && (
                      <p className="ml-9 text-xs italic text-muted-foreground leading-relaxed border-l-2 border-border pl-3">
                        {q.scenario}
                      </p>
                    )}

                    {(q.options || []).length > 0 && (
                      <ul className="ml-9 space-y-1.5">
                        {(q.options || []).map((opt, oIdx) => {
                          const isSelected =
                            (opt.id ? userSelectedIds.includes(opt.id) : false) ||
                            (opt.text ? userSelectedIds.includes(opt.text) : false);
                          return (
                            <li
                              key={opt.id || oIdx}
                              className={`flex items-start justify-between gap-3 rounded-md px-2.5 py-1.5 text-xs transition-colors ${
                                isSelected
                                  ? 'bg-primary/10 text-foreground font-medium border-l-2 border-l-primary'
                                  : 'text-muted-foreground'
                              }`}
                            >
                              <div className="flex items-start gap-2 min-w-0 flex-1">
                                <span
                                  className={`mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded text-[10px] font-mono ${
                                    isSelected
                                      ? 'bg-primary text-primary-foreground'
                                      : 'border border-border/80 text-muted-foreground'
                                  }`}
                                >
                                  {isSelected ? <Check className="size-2.5" /> : String.fromCharCode(65 + oIdx)}
                                </span>
                                <span className="break-words leading-relaxed">{opt.text}</span>
                              </div>
                              {isSelected && (
                                <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 shrink-0 font-normal">
                                  已选
                                </Badge>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    {textAnswer && (
                      <div className="ml-9 rounded-md border-l-2 border-l-primary/70 bg-muted/25 px-3 py-2 space-y-1">
                        <span className="text-[10px] font-medium text-muted-foreground block">
                          手填自白
                        </span>
                        <p className="text-xs text-foreground whitespace-pre-wrap leading-relaxed break-words">
                          {textAnswer}
                        </p>
                      </div>
                    )}

                    {questionMedia && questionMedia.length > 0 && (
                      <div className="ml-9">
                        <DossierMediaAttachments attachments={questionMedia} title="本题附件" onZoomImage={onZoomImage} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))
      ) : (
        <div className="divide-y divide-border/50 border-t border-b border-border/60">
          {questionLogs.map((log, idx) => (
            <div key={log.questionId || idx} className="py-3 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-medium text-foreground">{log.questionId}</span>
                <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                  {((log.durationMs ?? 0) / 1000).toFixed(1)}s
                </span>
              </div>
              <div className="text-muted-foreground">
                已选：<span className="text-foreground">{(log.finalValue?.selectedOptions || []).join(', ') || '无'}</span>
              </div>
              {log.finalValue?.textInput && (
                <p className="text-foreground whitespace-pre-wrap leading-relaxed">
                  {log.finalValue.textInput}
                </p>
              )}
              {log.finalValue?.attachments && (
                <DossierMediaAttachments attachments={log.finalValue.attachments} title="本题附件" onZoomImage={onZoomImage} />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
export default DossierQuizTab;
