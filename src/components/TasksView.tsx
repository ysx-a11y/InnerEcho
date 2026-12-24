import React, { useState } from 'react';
import { 
  Loader2, 
  Compass, 
  Eye, 
  Plus,
  Bookmark,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react';
import type { MediaAttachment } from '../types/quizEngine';
import { useTasksData } from '../hooks/useTasksData';
import { useSpecialPriceTask } from '../hooks/useSpecialPriceTask';
import type { CompletedTask, TaskCategory, TaskInfo } from './tasks/taskTypes';
import { TaskCompletionModal } from './tasks/TaskCompletionModal';
import { SpecialPriceTaskCard } from './tasks/SpecialPriceTaskCard';
import { SpecialPriceTaskModal } from './tasks/SpecialPriceTaskModal';
import { SpecialPriceLeaderboardModal } from './tasks/SpecialPriceLeaderboardModal';
import { CompletedTaskDetail } from './tasks/CompletedTaskDetail';
import { PublishTaskPage } from './tasks/PublishTaskPage';
import { TaskPreviewSubpage } from './tasks/TaskPreviewSubpage';

interface TasksViewProps {
  user?: { id: string; email: string } | null;
  onLoginClick: () => void;
  onSessionExpired: () => void;
}

export const TasksView: React.FC<TasksViewProps> = ({ user, onLoginClick, onSessionExpired }) => {
  const {
    tasks,
    completedCount,
    totalAcceptedCount,
    completedHistory,
    status: tasksStatus,
    error: tasksError,
    acceptingId,
    submittingId,
    abandoningId,
    publishing: publishLoading,
    fetchTasks,
    acceptTask,
    abandonTask,
    completeTask,
    createTask,
  } = useTasksData({ user, onSessionExpired });

  const [formError, setFormError] = useState<string | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);

  // Special price task hook & modal (身价自评)
  const {
    evaluation: specialEvaluation,
    countdown: specialCountdown,
    canEdit: specialCanEdit,
    submitting: specialSubmitting,
    submitEvaluation: submitSpecialEvaluation,
    leaderboard,
    myLeaderboardStatus,
    leaderboardLoading,
    leaderboardError,
    fetchLeaderboard,
    vote: voteSpecialEvaluation,
  } = useSpecialPriceTask('price_tag');
  const [isSpecialModalOpen, setIsSpecialModalOpen] = useState(false);
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState(false);

  // Special betrothal gift task hook & modal (彩礼与伴侣自白)
  const {
    evaluation: betrothalEvaluation,
    countdown: betrothalCountdown,
    canEdit: betrothalCanEdit,
    submitting: betrothalSubmitting,
    submitEvaluation: submitBetrothalEvaluation,
    leaderboard: betrothalLeaderboard,
    myLeaderboardStatus: betrothalMyLeaderboardStatus,
    leaderboardLoading: betrothalLeaderboardLoading,
    leaderboardError: betrothalLeaderboardError,
    fetchLeaderboard: fetchBetrothalLeaderboard,
    vote: voteBetrothalEvaluation,
  } = useSpecialPriceTask('betrothal_gift');
  const [isBetrothalModalOpen, setIsBetrothalModalOpen] = useState(false);
  const [isBetrothalLeaderboardOpen, setIsBetrothalLeaderboardOpen] = useState(false);

  // Sub-page navigation router (detail pages & lists)
  // 'list' | 'accepted_list' | 'completed_list' | 'publish' | 'task_preview' | 'completed_detail'
  const [subPage, setSubPage] = useState<'list' | 'accepted_list' | 'completed_list' | 'publish' | 'task_preview' | 'completed_detail'>('list');
  const [selectedTask, setSelectedTask] = useState<TaskInfo | null>(null);
  const [selectedRecord, setSelectedRecord] = useState<CompletedTask | null>(null);
  
  // Task completion Modal state (instead of independent page)
  const [isCompletionModalOpen, setIsCompletionModalOpen] = useState(false);

  // Track back target
  const [backTarget, setBackTarget] = useState<'list' | 'accepted_list' | 'completed_list'>('list');

  // Publish Task form state
  const [publishTitle, setPublishTitle] = useState('');
  const [publishDesc, setPublishDesc] = useState('');
  const [publishCategory, setPublishCategory] = useState<TaskCategory>('subconscious');

  // Completion Form state (inside completion modal)
  const [formText, setFormText] = useState('');
  const [formAttachments, setFormAttachments] = useState<MediaAttachment[]>([]);

  // Audio Playback state
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [audioRef] = useState<{ current: HTMLAudioElement | null }>({ current: null });

  // Handle Accept Task
  const handleAcceptTask = async (taskId: string) => {
    if (!user) {
      onLoginClick();
      return;
    }

    // Check if user has already accepted 2 tasks
    const activeTasksCount = tasks.filter(t => t.status === 'accepted').length;
    if (activeTasksCount >= 2) {
      setFormError('同时最多只能接取两个任务，请先完成已有任务。');
      return;
    }

    const targetTask = tasks.find(t => t.id === taskId) || selectedTask;
    const result = await acceptTask(taskId);
    if (!result.ok) {
      setFormError(result.message || '接取任务失败');
      return;
    }

    // 接取任务后直接进入任务界面（打开任务作答/提交模态框）
    if (targetTask) {
      setSelectedTask({ ...targetTask, status: 'accepted' });
      setBackTarget('list');
      setFormText('');
      setFormAttachments([]);
      setFormError(null);
      setIsCompletionModalOpen(true);
      setSubPage('list');
    } else {
      setSubPage('accepted_list');
      setSelectedTask(null);
    }
  };

  // Handle Abandon Task
  const handleAbandonTask = async (taskId: string) => {
    if (!user) return;
    const result = await abandonTask(taskId);
    if (!result.ok) {
      setFormError(result.message || '放弃任务失败');
      return;
    }
    setIsCompletionModalOpen(false);
    setSelectedTask(null);
  };

  // Handle Complete Task
  const handleCompleteTask = async (e: React.FormEvent, taskId: string) => {
    e.preventDefault();
    if (!user) return;

    // Enforce audio requirement if task specifies requireAudio
    if (selectedTask?.requireAudio) {
      const hasAudio = formAttachments.some((a) => a.type === 'audio');
      if (!hasAudio) {
        setFormError('该任务要求必须录制并上传语音音频成果');
        return;
      }
    }

    // Enforce substantial content
    if (!formText.trim()) {
      setFormError('必须填写任务文字成果内容以提交');
      return;
    }

    setFormError(null);
    const result = await completeTask(taskId, formText, formAttachments);
    if (!result.ok) {
      setFormError(result.message || '完成任务失败');
      return;
    }
    setFormText('');
    setFormAttachments([]);
    setIsCompletionModalOpen(false);
    setSubPage('completed_list');
    setSelectedTask(null);
  };

  // Handle Create Custom Task
  const handleCreateCustomTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onLoginClick();
      return;
    }

    if (!publishTitle.trim() || !publishDesc.trim()) {
      setPublishError('请完整填写标题与描述');
      return;
    }

    setPublishError(null);
    const result = await createTask(publishTitle, publishDesc, publishCategory);
    if (!result.ok) {
      setPublishError(result.message || '发布任务失败');
      return;
    }
    setPublishTitle('');
    setPublishDesc('');
    setPublishCategory('subconscious');
    setSubPage('list');
  };

  // Audio Playback helper
  const handlePlayAudio = (attachmentId: string, dataUrl: string) => {
    if (playingAudioId === attachmentId) {
      audioRef.current?.pause();
      setPlayingAudioId(null);
    } else {
      audioRef.current?.pause();
      const audio = new Audio(dataUrl);
      audioRef.current = audio;
      audio.play();
      setPlayingAudioId(attachmentId);
      audio.onended = () => setPlayingAudioId(null);
    }
  };

  // Level mapper
  const getTaskLevelDetails = (taskId: string) => {
    if (taskId.includes('subconscious') || taskId.includes('persona') || taskId.includes('daily')) {
      return {
        level: 1,
        label: 'L1 · 日常记录',
        color: 'var(--accent-rose)',
      };
    }
    return {
      level: 2,
      label: 'L2 · 隐秘想法',
      color: '#9ec0b6',
    };
  };

  // Category Details Mapper (统一收敛为「日常记录」与「隐秘想法」两类)
  const getCategoryDetails = (category: 'subconscious' | 'dream' | 'shadow' | 'persona') => {
    switch (category) {
      case 'subconscious':
      case 'persona':
      default:
        return {
          icon: <Compass size={12} stroke="url(#rose-magenta-gradient)" />,
          label: '日常记录',
          color: 'rgba(208, 168, 142, 0.05)',
          border: 'rgba(208, 168, 142, 0.15)',
          textColor: 'var(--accent-rose)',
        };
      case 'dream':
      case 'shadow':
        return {
          icon: <Eye size={12} stroke="url(#cyan-blue-gradient)" />,
          label: '隐秘想法',
          color: 'rgba(158,192,182, 0.05)',
          border: 'rgba(158,192,182, 0.15)',
          textColor: '#9ec0b6',
        };
    }
  };

  const formatDate = (isoStr: string) => {
    try {
      const date = new Date(isoStr);
      return `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
    } catch {
      return isoStr;
    }
  };

  const activeTasks = tasks.filter((t) => t.status === 'accepted');

  return (
    <div className="animate-fade-in mx-auto box-border max-w-[440px] px-3 pb-10 pt-3 break-words [overflow-wrap:break-word]">
      {tasksStatus === 'error' && tasks.length > 0 && (
        <div className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-[#fb923c]/25 bg-[#fb923c]/10 px-3.5 py-2 text-[0.74rem] text-[#fed7aa]">
          <span>{tasksError || '最新任务刷新失败，已显示缓存记录'}</span>
          <button
            type="button"
            onClick={() => { void fetchTasks(); }}
            className="shrink-0 cursor-pointer border-0 bg-transparent text-[0.74rem] font-semibold text-[#fb923c] underline hover:opacity-80"
          >
            重试
          </button>
        </div>
      )}
      
      {/* ===================== SUB-PAGE 1: MAIN LIST ===================== */}
      {subPage === 'list' && (
        <>
          {/* Header Row */}
          <div className="mb-3.5 flex items-center justify-between px-1">
            <div>
              <h2 className="text-gradient m-0 font-[var(--font-heading)] text-[1.25rem] font-extrabold text-white">
                我的任务清单
              </h2>
            </div>
            
            <button
              onClick={() => {
                if (!user) {
                  onLoginClick();
                  return;
                }
                setPublishTitle('');
                setPublishDesc('');
                setPublishCategory('subconscious');
                setPublishError(null);
                setSubPage('publish');
              }}
              className="btn-secondary gap-1 rounded-[14px] px-3 py-1.5 text-[0.74rem]"
            >
              <Plus size={12} />
              <span>发布新任务</span>
            </button>
          </div>

          {/* Top Dashboard Metrics */}
          <div className="mb-3.5 flex gap-2">
            {/* 1. 已接取 */}
            <button
              onClick={() => setSubPage('accepted_list')}
              className="portal-base-card flex flex-1 cursor-pointer flex-col items-center gap-0.5 rounded-[14px] border border-[#e6b8a2]/32 bg-gradient-to-br from-[#e6b8a2]/12 to-[#100f12]/78 px-2 py-2.5 text-center outline-none transition-colors hover:border-[#e6b8a2]/60"
            >
              <span className="inline-flex items-center gap-0.5 text-[0.64rem] font-bold text-[var(--accent-rose)]">
                <span>已接取</span>
                <ChevronRight size={11} />
              </span>
              <span className="text-[1.02rem] font-extrabold text-white">
                {activeTasks.length} / 2
              </span>
            </button>

            {/* 2. 接取次数 */}
            <div className="portal-base-card flex flex-1 flex-col items-center gap-0.5 rounded-[14px] border border-white/10 bg-[#100f12]/68 px-2 py-2.5 text-center">
              <span className="text-[0.64rem] font-semibold text-[var(--text-muted)]">
                接取次数
              </span>
              <span className="text-[1.02rem] font-extrabold text-[var(--text-secondary)]">
                {totalAcceptedCount} 次
              </span>
            </div>

            {/* 3. 已完成 */}
            <button
              onClick={() => setSubPage('completed_list')}
              className="portal-base-card flex flex-1 cursor-pointer flex-col items-center gap-0.5 rounded-[14px] border border-[#d0b892]/34 bg-gradient-to-br from-[#d0b892]/12 to-[#100f12]/78 px-2 py-2.5 text-center outline-none transition-colors hover:border-[#d0b892]/60"
            >
              <span className="inline-flex items-center gap-0.5 text-[0.64rem] font-bold text-[var(--accent-purple)]">
                <span>已完成</span>
                <ChevronRight size={11} />
              </span>
              <span className="text-[1.02rem] font-extrabold text-white">
                {completedCount} 次
              </span>
            </button>
          </div>

          {/* Special Ranking Tasks (Pinned at Top) */}
          <SpecialPriceTaskCard
            evaluation={specialEvaluation}
            countdown={specialCountdown}
            canEdit={specialCanEdit}
            onClick={() => {
              if (!user) {
                onLoginClick();
                return;
              }
              setIsSpecialModalOpen(true);
            }}
            onOpenLeaderboard={() => {
              setIsLeaderboardOpen(true);
              void fetchLeaderboard();
            }}
          />

          <SpecialPriceTaskCard
            evaluation={betrothalEvaluation}
            countdown={betrothalCountdown}
            canEdit={betrothalCanEdit}
            title="你的彩礼是多少，你觉得你的老公是什么"
            defaultDescription="撕开婚姻与温情面具，为你的彩礼明码标价，写下对伴侣最真实的隐秘定义"
            badgeText="SPECIAL · 仪式级特殊排位"
            pricePrefix="我的彩礼"
            evalPrefix="伴侣自白"
            leaderboardButtonText="查看 Top 10 彩礼自白榜"
            submitButtonText="自评"
            onClick={() => {
              if (!user) {
                onLoginClick();
                return;
              }
              setIsBetrothalModalOpen(true);
            }}
            onOpenLeaderboard={() => {
              setIsBetrothalLeaderboardOpen(true);
              void fetchBetrothalLeaderboard();
            }}
          />

          {/* List Section Title */}
          <div className="mb-2.5 flex items-center gap-1.5 px-1">
            <Bookmark size={13} color="var(--accent-gold)" />
            <h4 className="m-0 font-[var(--font-heading)] text-[0.8rem] font-extrabold text-[var(--text-secondary)]">
              全部回响任务
            </h4>
          </div>

          {/* List all tasks */}
          {tasksStatus === 'loading' && tasks.length === 0 ? (
            <div className="flex min-h-[15dvh] flex-col items-center justify-center gap-2 text-[var(--accent-rose)]">
              <Loader2 className="animate-spin" size={16} />
              <span className="text-[0.72rem] text-[var(--text-muted)]">加载中...</span>
            </div>
          ) : tasksStatus === 'error' && tasks.length === 0 ? (
            <div className="glass-card box-border p-8 text-center">
              <div className="mb-3 text-[0.82rem] text-[#ef4444]">
                {tasksError || '任务列表加载失败'}
              </div>
              <button
                onClick={() => { void fetchTasks(); }}
                className="btn-secondary rounded-[14px] px-5 py-1.5 text-[0.78rem]"
              >
                点击重试
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {tasksStatus === 'refreshing' && (
                <div className="flex items-center gap-1.5 px-2 py-1 text-[0.72rem] text-[var(--accent-rose)]">
                  <Loader2 className="animate-spin" size={12} />
                  <span>正在刷新...</span>
                </div>
              )}
              {tasks.length === 0 ? (
                <div className="glass-card p-8 text-center text-[0.8rem] text-[var(--text-muted)]">
                  暂无可用任务
                </div>
              ) : (
                tasks.map((task) => {
                  const cat = getCategoryDetails(task.category);
                  const lvl = getTaskLevelDetails(task.id);
                  
                  const handleTaskCardClick = () => {
                    setSelectedTask(task);
                    setBackTarget('list');
                    if (task.status === 'accepted') {
                      setFormText('');
                      setFormAttachments([]);
                      setFormError(null);
                      setIsCompletionModalOpen(true); // Open Modal popup!
                    } else if (task.status === 'completed') {
                      const record = completedHistory.find(ch => ch.taskId === task.id);
                      setSelectedRecord(record || null);
                      setSubPage('completed_detail');
                    } else {
                      setSubPage('task_preview');
                    }
                  };

                  let statusText = '可接取';
                  let statusColor = 'rgba(255,255,255,0.4)';
                  if (task.status === 'accepted') {
                    statusText = '进行中';
                    statusColor = 'var(--accent-gold)';
                  } else if (task.status === 'completed') {
                    statusText = '已完成';
                    statusColor = 'var(--accent-rose)';
                  }

                  return (
                    <div
                      key={task.id}
                      onClick={handleTaskCardClick}
                      className="glass-card portal-base-card flex cursor-pointer items-center justify-between gap-3 rounded-2xl px-4 py-3 transition-transform hover:-translate-y-0.5"
                      style={{ borderLeft: `3.5px solid ${lvl.color}` }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex flex-wrap items-center gap-1.5">
                          <span
                            className="inline-flex items-center rounded-md border border-white/10 bg-white/4 px-1.5 py-0.5 text-[0.6rem] font-bold"
                            style={{ color: statusColor }}
                          >
                            {statusText}
                          </span>
                          <span
                            className="inline-flex items-center rounded-md px-1.5 py-0.5 text-[0.6rem] font-bold"
                            style={{ background: `${lvl.color}20`, border: `1px solid ${lvl.color}48`, color: lvl.color }}
                          >
                            {lvl.label}
                          </span>
                          <span
                            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[0.6rem] font-bold"
                            style={{ background: cat.color, border: `1px solid ${cat.border}`, color: cat.textColor }}
                          >
                            {cat.icon}
                            {cat.label}
                          </span>
                        </div>
                        <h4 className="m-0 truncate font-[var(--font-heading)] text-[0.86rem] font-extrabold text-white">
                          {task.title}
                        </h4>
                        <p className="mt-0.5 truncate text-[0.72rem] leading-snug text-[var(--text-secondary)]">
                          {task.description}
                        </p>
                      </div>
                      <ChevronRight size={15} color="rgba(255,255,255,0.35)" className="shrink-0" />
                    </div>
                  );
                })
              )}
            </div>
          )}
        </>
      )}

      {/* ===================== SUB-PAGE 2: ACCEPTED TASKS LIST ===================== */}
      {subPage === 'accepted_list' && (
        <div className="animate-fade-in flex flex-col gap-3.5">
          <div className="mb-1 flex items-center">
            <button onClick={() => setSubPage('list')} className="ie-back-btn">
              <ChevronLeft size={16} />
              <span>返回任务清单</span>
            </button>
          </div>

          <h3 className="text-gradient m-0 mb-1 font-[var(--font-heading)] text-[1.1rem] font-extrabold text-white">
            进行中的任务 ({activeTasks.length} / 2)
          </h3>

          <div className="flex flex-col gap-2.5">
            {activeTasks.length === 0 ? (
              <div className="ie-empty ie-empty--compact rounded-[18px] px-6 py-10 text-[0.8rem]">
                您当前没有正在进行中的任务。请在主页面接取新任务。
              </div>
            ) : (
              activeTasks.map((task) => {
                const cat = getCategoryDetails(task.category);
                const lvl = getTaskLevelDetails(task.id);
                return (
                  <div 
                    key={task.id}
                    onClick={() => {
                      setSelectedTask(task);
                      setBackTarget('accepted_list');
                      setFormText('');
                      setFormAttachments([]);
                      setFormError(null);
                      setIsCompletionModalOpen(true); // Open completion modal!
                    }}
                    className="glass-card flex cursor-pointer items-center justify-between gap-3 rounded-2xl rounded-l px-3.5 py-3 transition-transform hover:-translate-y-0.5"
                    style={{ borderLeft: `4px solid ${lvl.color}` }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex gap-1.5">
                        <span
                          className="rounded px-1.5 py-0.5 text-[0.58rem] font-extrabold text-black"
                          style={{ background: lvl.color }}
                        >
                          {lvl.label}
                        </span>
                        <span
                          className="rounded px-1.5 py-0.5 text-[0.58rem] font-bold"
                          style={{ background: cat.color, border: `1px solid ${cat.border}`, color: cat.textColor }}
                        >
                          {cat.label}
                        </span>
                      </div>
                      <h4 className="m-0 text-[0.84rem] font-extrabold text-white">{task.title}</h4>
                      <p className="mt-0.5 truncate text-[0.72rem] text-[var(--text-secondary)]">
                        {task.description}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleAbandonTask(task.id);
                        }}
                        disabled={abandoningId === task.id}
                        className="cursor-pointer rounded-md border border-white/10 bg-white/4 px-2 py-0.5 text-[0.68rem] text-[#8d879e] transition-all hover:border-[#ff4d4d]/40 hover:text-[#ff4d4d] disabled:cursor-not-allowed"
                      >
                        {abandoningId === task.id ? '放弃中...' : '放弃'}
                      </button>
                      <span className="flex items-center gap-0.5 text-[0.72rem] font-semibold text-[var(--accent-rose)]">
                        提交 <ChevronRight size={14} color="var(--accent-rose)" />
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ===================== SUB-PAGE 3: COMPLETED TASKS LIST ===================== */}
      {subPage === 'completed_list' && (
        <div className="animate-fade-in flex flex-col gap-3.5">
          <div className="mb-1 flex items-center">
            <button onClick={() => setSubPage('list')} className="ie-back-btn">
              <ChevronLeft size={16} />
              <span>返回任务清单</span>
            </button>
          </div>

          <h3 className="text-gradient m-0 mb-1 font-[var(--font-heading)] text-[1.1rem] font-extrabold text-white">
            已完成任务历史
          </h3>

          <div className="flex flex-col gap-2.5">
            {completedHistory.length === 0 ? (
              <div className="ie-empty ie-empty--compact rounded-[18px] px-6 py-10 text-[0.8rem]">
                您暂无已完成的成果档案。
              </div>
            ) : (
              completedHistory.map((record) => {
                const taskDef = tasks.find(t => t.id === record.taskId);
                const cat = taskDef ? getCategoryDetails(taskDef.category) : null;
                return (
                  <div 
                    key={record.id}
                    onClick={() => {
                      setSelectedRecord(record);
                      setSelectedTask(taskDef || null);
                      setBackTarget('completed_list');
                      setSubPage('completed_detail');
                    }}
                    className="glass-card flex cursor-pointer items-center justify-between gap-3 rounded-2xl px-3.5 py-3 transition-transform hover:-translate-y-0.5"
                  >
                    <div className="min-w-0 flex-1">
                      {cat && (
                        <div className="mb-1 flex gap-1.5">
                          <span
                            className="rounded px-1.5 py-0.5 text-[0.58rem] font-bold"
                            style={{ background: cat.color, border: `1px solid ${cat.border}`, color: cat.textColor }}
                          >
                            {cat.label}
                          </span>
                        </div>
                      )}
                      <h4 className="m-0 text-[0.84rem] font-extrabold text-white">{record.title}</h4>
                      <p className="mt-0.5 truncate text-[0.72rem] text-[var(--text-secondary)]">
                        {record.textContent}
                      </p>
                    </div>
                    <ChevronRight size={14} color="rgba(255,255,255,0.25)" className="shrink-0" />
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ===================== SUB-PAGE 4: TASK PREVIEW / ACCEPT PAGE ===================== */}
      {subPage === 'task_preview' && selectedTask && (
        <TaskPreviewSubpage
          task={selectedTask}
          onBack={() => {
            setSubPage('list');
            setSelectedTask(null);
          }}
          onAccept={handleAcceptTask}
          acceptingId={acceptingId}
          levelDetails={getTaskLevelDetails(selectedTask.id)}
          categoryDetails={getCategoryDetails(selectedTask.category)}
        />
      )}

      {/* ===================== SUB-PAGE 5: COMPLETED TASK DETAILS VIEW ===================== */}
      {subPage === 'completed_detail' && selectedRecord && (
        <CompletedTaskDetail
          record={selectedRecord}
          task={selectedTask}
          playingAudioId={playingAudioId}
          onPlayAudio={handlePlayAudio}
          onBack={() => {
            setSubPage(backTarget);
            setSelectedRecord(null);
            setSelectedTask(null);
          }}
          getTaskLevelDetails={getTaskLevelDetails}
          getCategoryDetails={getCategoryDetails}
          formatDate={formatDate}
        />
      )}

      {/* ===================== SUB-PAGE 6: PUBLISH CUSTOM TASK PAGE ===================== */}
      {subPage === 'publish' && (
        <PublishTaskPage
          title={publishTitle}
          description={publishDesc}
          category={publishCategory}
          error={publishError}
          loading={publishLoading}
          onTitleChange={setPublishTitle}
          onDescriptionChange={setPublishDesc}
          onCategoryChange={setPublishCategory}
          onSubmit={handleCreateCustomTask}
          onBack={() => setSubPage('list')}
        />
      )}

      {/* ===================== TASK COMPLETION MODAL POPUP (进行中点击提交) ===================== */}
      {isCompletionModalOpen && selectedTask && (
        <TaskCompletionModal
          task={selectedTask}
          text={formText}
          attachments={formAttachments}
          error={formError}
          submitting={submittingId === selectedTask.id}
          abandoning={abandoningId === selectedTask.id}
          level={getTaskLevelDetails(selectedTask.id)}
          category={getCategoryDetails(selectedTask.category)}
          onTextChange={setFormText}
          onAttachmentsChange={setFormAttachments}
          onClose={() => setIsCompletionModalOpen(false)}
          onSubmit={(event) => handleCompleteTask(event, selectedTask.id)}
          onAbandon={() => handleAbandonTask(selectedTask.id)}
        />
      )}

      {/* ===================== SPECIAL PRICE TASK MODAL (身价排位自评) ===================== */}
      <SpecialPriceTaskModal
        isOpen={isSpecialModalOpen}
        onClose={() => setIsSpecialModalOpen(false)}
        evaluation={specialEvaluation}
        countdown={specialCountdown}
        canEdit={specialCanEdit}
        submitting={specialSubmitting}
        onSubmit={submitSpecialEvaluation}
      />

      {/* ===================== SPECIAL PRICE LEADERBOARD MODAL (Top 10 身价榜) ===================== */}
      <SpecialPriceLeaderboardModal
        isOpen={isLeaderboardOpen}
        onClose={() => setIsLeaderboardOpen(false)}
        items={leaderboard}
        myStatus={myLeaderboardStatus}
        loading={leaderboardLoading}
        error={leaderboardError}
        onVote={voteSpecialEvaluation}
        onOpenSubmitModal={() => {
          if (!user) {
            onLoginClick();
            return;
          }
          setIsLeaderboardOpen(false);
          setIsSpecialModalOpen(true);
        }}
        onRefresh={() => { void fetchLeaderboard(); }}
      />

      {/* ===================== SPECIAL BETROTHAL GIFT TASK MODAL (彩礼与伴侣自白) ===================== */}
      <SpecialPriceTaskModal
        isOpen={isBetrothalModalOpen}
        onClose={() => setIsBetrothalModalOpen(false)}
        evaluation={betrothalEvaluation}
        countdown={betrothalCountdown}
        canEdit={betrothalCanEdit}
        submitting={betrothalSubmitting}
        onSubmit={submitBetrothalEvaluation}
        title="你的彩礼是多少，你觉得你的老公是什么"
        badgeText="SPECIAL · 仪式级特殊排位"
        descriptionPrompt="撕开婚姻与温情面具。假设在没有任何道德谴责的私密深处，面对内心的真实感知，你的彩礼是多少？你觉得你的老公到底是什么？"
        priceLabel="① 你的彩礼是多少（元）"
        pricePlaceholder="输入你的彩礼金额（元，未收/无彩礼可填 0）"
        priceStatLabel="彩礼金额"
        priceErrorText="请输入有效的彩礼金额（不能小于0）"
        selfEvalLabel="② 你觉得你的老公是什么（写下真实内心自白）"
        selfEvalPlaceholder="撕下体面与道德修饰，写下你潜意识里对老公最直白、最不加修饰的真实定义与内心自白..."
        selfEvalErrorText="请填写文字自评，写下你对老公的真实看法与内心自白"
        successToastText="彩礼与伴侣自白排位测算完成！"
        submitButtonText="测算我的全网彩礼排位"
        publicNoticeText="提交后，你的昵称、自白内容与彩礼金额将公开出现在全网榜单。请勿填写真实姓名、联系方式或其他可识别身份的信息。"
      />

      {/* ===================== SPECIAL BETROTHAL LEADERBOARD MODAL (Top 10 彩礼自白榜) ===================== */}
      <SpecialPriceLeaderboardModal
        isOpen={isBetrothalLeaderboardOpen}
        onClose={() => setIsBetrothalLeaderboardOpen(false)}
        items={betrothalLeaderboard}
        myStatus={betrothalMyLeaderboardStatus}
        loading={betrothalLeaderboardLoading}
        error={betrothalLeaderboardError}
        onVote={voteBetrothalEvaluation}
        title="全网彩礼与伴侣自白天梯 · Top 10"
        subtitle="展示近 7 天净赞数（赞 - 踩）最高的前十位彩礼与伴侣自白档案"
        loadingText="正在同步全网彩礼与伴侣自白排位..."
        priceLabel="彩礼金额"
        unsubmittedText="你尚未参与彩礼与伴侣自白评定"
        onOpenSubmitModal={() => {
          if (!user) {
            onLoginClick();
            return;
          }
          setIsBetrothalLeaderboardOpen(false);
          setIsBetrothalModalOpen(true);
        }}
        onRefresh={() => { void fetchBetrothalLeaderboard(); }}
      />

    </div>
  );
};
