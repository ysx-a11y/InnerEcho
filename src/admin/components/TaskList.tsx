import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { adminApi, formatTime } from '../adminApi';
import type { AdminTaskSummary } from '../adminTypes';
import { SpecialPriceLadder } from './tasks/SpecialPriceLadder';
import { QuickChoiceRecordsPanel } from './tasks/QuickChoiceRecordsPanel';
import { TaskDetailModal } from './tasks/TaskDetailModal';
import { PageHeader } from './layout/PagePrimitives';
import { DictBadge } from './ui/DictBadge';
import { Button } from './ui/button';
import { Input } from './ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './ui/table';
import { cn, getPageNumbers } from '../lib/utils';

interface TaskListProps {
  refreshTrigger?: number;
}

const CATEGORY_LABELS: Record<string, string> = {
  routine: '日常记录',
  persona: '日常记录',
  subconscious: '潜意识探索',
  secret: '隐秘想法',
  shadow: '隐秘想法',
  dream: '梦境记录',
};

function getCategoryLabel(category: string): string {
  return CATEGORY_LABELS[category] || '常规任务';
}

export const TaskList: React.FC<TaskListProps> = ({ refreshTrigger }) => {
  const [activeTab, setActiveTab] = useState<'regular' | 'special_ladder' | 'quick_choice'>('regular');
  const [tasks, setTasks] = useState<AdminTaskSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState<number>(20);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');

  // Detail Modal State
  const [selectedTask, setSelectedTask] = useState<AdminTaskSummary | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listTasks({
        limit: pageSize,
        offset: page * pageSize,
        status: filterStatus !== 'all' ? filterStatus : undefined,
        category: filterCategory !== 'all' ? filterCategory : undefined,
      });
      setTasks(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : '获取任务列表失败');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, filterStatus, filterCategory]);

  useEffect(() => {
    void load();
  }, [load, refreshTrigger]);

  // 当前页客户端关键词筛选
  const filteredTasks = useMemo(() => {
    if (!search.trim()) return tasks;
    const term = search.toLowerCase().trim();
    return tasks.filter((t) => {
      const matchTitle = t.title?.toLowerCase().includes(term);
      const matchDesc = t.description?.toLowerCase().includes(term);
      const matchUser = t.nickname?.toLowerCase().includes(term);
      const matchEmail = t.email?.toLowerCase().includes(term);
      const matchId = t.id?.toLowerCase().includes(term);
      return matchTitle || matchDesc || matchUser || matchEmail || matchId;
    });
  }, [tasks, search]);

  const hasFilters = Boolean(search.trim() || filterCategory !== 'all' || filterStatus !== 'all');
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const pageNumbers = getPageNumbers(page + 1, pageCount);

  return (
    <div className="flex flex-col gap-4 w-full">
      <PageHeader
        title="任务记录"
        description="常规任务交付流、自白附件核验与身价天梯榜单"
        meta={
          activeTab === 'regular' ? (
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              {total} 条
            </span>
          ) : undefined
        }
      />

      {/* 极简下划线子视图切换 */}
      <div
        role="tablist"
        aria-label="任务视图"
        className="flex items-center gap-5 border-b border-border/60 overflow-x-auto"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'regular'}
          onClick={() => setActiveTab('regular')}
          className={cn(
            'pb-2 text-xs font-medium border-b-2 -mb-px transition-colors whitespace-nowrap shrink-0 cursor-pointer',
            activeTab === 'regular'
              ? 'border-foreground text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          )}
        >
          常规任务流
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'special_ladder'}
          onClick={() => setActiveTab('special_ladder')}
          className={cn(
            'pb-2 text-xs font-medium border-b-2 -mb-px transition-colors whitespace-nowrap shrink-0 cursor-pointer',
            activeTab === 'special_ladder'
              ? 'border-foreground text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          )}
        >
          身价天梯榜单
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'quick_choice'}
          onClick={() => setActiveTab('quick_choice')}
          className={cn(
            'pb-2 text-xs font-medium border-b-2 -mb-px transition-colors whitespace-nowrap shrink-0 cursor-pointer',
            activeTab === 'quick_choice'
              ? 'border-foreground text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          )}
        >
          直觉二选一
        </button>
      </div>

      {activeTab === 'special_ladder' ? (
        <SpecialPriceLadder refreshTrigger={refreshTrigger} />
      ) : activeTab === 'quick_choice' ? (
        <QuickChoiceRecordsPanel refreshTrigger={refreshTrigger} />
      ) : (
        <>
          {/* 筛选工具栏 */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-64 max-w-full">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                <Input
                  type="text"
                  placeholder="筛选当前页任务、用户或 ID..."
                  className="h-8 pl-8 pr-7 text-xs bg-background"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search && (
                  <button
                    type="button"
                    aria-label="清空搜索"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                    onClick={() => setSearch('')}
                  >
                    <X className="size-3" />
                  </button>
                )}
              </div>

              <Select
                value={filterCategory}
                onValueChange={(val) => {
                  setFilterCategory(val);
                  setPage(0);
                }}
              >
                <SelectTrigger size="sm" className="h-8 w-auto min-w-[118px] px-2.5 text-xs whitespace-nowrap bg-background">
                  <SelectValue placeholder="全部分类" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" className="text-xs">全部分类</SelectItem>
                  <SelectItem value="routine" className="text-xs">日常记录</SelectItem>
                  <SelectItem value="secret" className="text-xs">隐秘想法</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={filterStatus}
                onValueChange={(val) => {
                  setFilterStatus(val);
                  setPage(0);
                }}
              >
                <SelectTrigger size="sm" className="h-8 w-auto min-w-[118px] px-2.5 text-xs whitespace-nowrap bg-background">
                  <SelectValue placeholder="全部状态" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" className="text-xs">全部状态</SelectItem>
                  <SelectItem value="accepted" className="text-xs">进行中</SelectItem>
                  <SelectItem value="completed" className="text-xs">已完成</SelectItem>
                  <SelectItem value="abandoned" className="text-xs">已放弃</SelectItem>
                </SelectContent>
              </Select>

              {hasFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearch('');
                    setFilterCategory('all');
                    setFilterStatus('all');
                    setPage(0);
                  }}
                  className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  重置筛选
                </Button>
              )}
            </div>

            {search.trim() && (
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                当前页匹配 {filteredTasks.length} / {tasks.length} 条
              </span>
            )}
          </div>

          {/* 单层极简数据表 */}
          <div className="rounded-lg border border-border/70 bg-card/40 overflow-hidden">
            <Table>
              <TableHeader className="bg-muted/25">
                <TableRow className="hover:bg-transparent text-[11px]">
                  <TableHead className="h-9 min-w-[260px]">任务</TableHead>
                  <TableHead className="h-9 w-40">接取用户</TableHead>
                  <TableHead className="h-9 w-24">分类</TableHead>
                  <TableHead className="h-9 w-24">状态</TableHead>
                  <TableHead className="h-9 min-w-[200px]">交付概况</TableHead>
                  <TableHead className="h-9 w-36">接取时间</TableHead>
                  <TableHead className="h-9 w-16 text-right">操作</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {loading && tasks.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-44 text-center text-xs text-muted-foreground">
                      <div className="flex items-center justify-center gap-2">
                        <Loader2 className="size-4 animate-spin text-primary" />
                        <span>正在加载任务流...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : error ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-44 text-center text-xs text-destructive">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <AlertTriangle className="size-5" />
                        <span>{error}</span>
                        <Button variant="outline" size="sm" onClick={() => void load()} className="h-7 text-xs">
                          重试
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : filteredTasks.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-44 text-center text-xs text-muted-foreground">
                      暂无符合筛选条件的任务记录
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredTasks.map((task) => {
                    const isCompleted = task.status === 'completed';
                    const isAbandoned = task.status === 'abandoned';
                    const imageCount = task.attachments?.filter(
                      (a) => a.type === 'image' || a.dataUrl?.startsWith('data:image')
                    ).length ?? 0;
                    const audioCount = task.attachments?.filter(
                      (a) => a.type === 'audio' || a.dataUrl?.startsWith('data:audio') || a.type?.startsWith('audio/')
                    ).length ?? 0;
                    const videoCount = task.attachments?.filter(
                      (a) => a.type === 'video' || a.dataUrl?.startsWith('data:video') || a.type?.startsWith('video/')
                    ).length ?? 0;
                    const mediaParts = [
                      imageCount > 0 ? `图 ${imageCount}` : '',
                      audioCount > 0 ? `音 ${audioCount}` : '',
                      videoCount > 0 ? `视 ${videoCount}` : '',
                    ].filter(Boolean);

                    return (
                      <TableRow
                        key={task.id}
                        className="cursor-pointer hover:bg-muted/40"
                        onClick={() => setSelectedTask(task)}
                      >
                        <TableCell className="py-2.5 max-w-[360px]">
                          <div className="space-y-0.5 min-w-0">
                            <span className="font-medium text-foreground text-xs block truncate" title={task.title}>
                              {task.title || '无标题任务'}
                            </span>
                            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground min-w-0">
                              <span className="truncate" title={task.description}>
                                {task.description || '无预设说明'}
                              </span>
                              <span className="font-mono text-[10px] text-muted-foreground/70 shrink-0">
                                #{task.id.slice(-6)}
                              </span>
                            </div>
                          </div>
                        </TableCell>

                        <TableCell className="py-2.5">
                          <div className="min-w-0 leading-tight space-y-0.5">
                            <span className="font-medium text-foreground text-xs block truncate" title={task.nickname}>
                              {task.nickname || '神秘客'}
                            </span>
                            {task.email && (
                              <span className="text-[10px] text-muted-foreground block truncate font-mono" title={task.email}>
                                {task.email}
                              </span>
                            )}
                          </div>
                        </TableCell>

                        <TableCell className="py-2.5">
                          <span className="text-xs text-muted-foreground whitespace-nowrap">
                            {getCategoryLabel(task.category)}
                          </span>
                        </TableCell>

                        <TableCell className="py-2.5">
                          <DictBadge dictCode="task_progress_status" value={task.status} size="xs" />
                        </TableCell>

                        <TableCell className="py-2.5 max-w-[280px]">
                          {isCompleted ? (
                            <div className="flex items-center gap-2 text-xs min-w-0">
                              <span className="text-foreground truncate" title={task.textContent || ''}>
                                {task.textContent || '已提交成果'}
                              </span>
                              {mediaParts.length > 0 && (
                                <span className="font-mono text-[10px] text-muted-foreground border border-border/70 rounded px-1.5 py-0.5 shrink-0 tabular-nums">
                                  {mediaParts.join(' · ')}
                                </span>
                              )}
                            </div>
                          ) : isAbandoned ? (
                            <span className="text-xs text-muted-foreground">未提交</span>
                          ) : (
                            <span className="text-xs text-muted-foreground">撰写中</span>
                          )}
                        </TableCell>

                        <TableCell className="py-2.5 text-[11px] font-mono text-muted-foreground whitespace-nowrap tabular-nums">
                          {formatTime(task.acceptedAt)}
                        </TableCell>

                        <TableCell className="py-2.5 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTask(task);
                            }}
                            className="h-7 px-2 text-xs text-foreground"
                          >
                            详情
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>

            {/* 统一极简分页器 */}
            {total > 0 && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-3 py-2 border-t border-border/60 bg-background/70 text-xs text-muted-foreground">
                <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-start">
                  <span className="font-medium text-foreground whitespace-nowrap tabular-nums">
                    共 {total} 条记录
                  </span>
                  <Select
                    value={`${pageSize}`}
                    onValueChange={(val) => {
                      setPageSize(Number(val));
                      setPage(0);
                    }}
                  >
                    <SelectTrigger className="h-8 w-auto min-w-[96px] px-2.5 text-xs whitespace-nowrap bg-background">
                      <SelectValue placeholder={`${pageSize} 条/页`} />
                    </SelectTrigger>
                    <SelectContent side="top">
                      {[10, 20, 30, 50, 100].map((size) => (
                        <SelectItem key={size} value={`${size}`} className="text-xs">
                          {size} 条/页
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center space-x-2 sm:space-x-4">
                  <span className="text-xs font-medium text-muted-foreground whitespace-nowrap tabular-nums">
                    第 {page + 1} 页 / 共 {pageCount} 页
                  </span>
                  <div className="flex items-center space-x-1">
                    <Button
                      variant="outline"
                      className="size-8 p-0"
                      onClick={() => setPage(0)}
                      disabled={page <= 0}
                      aria-label="首页"
                    >
                      <ChevronsLeft className="size-4" />
                    </Button>
                    <Button
                      variant="outline"
                      className="size-8 p-0"
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                      disabled={page <= 0}
                      aria-label="上一页"
                    >
                      <ChevronLeft className="size-4" />
                    </Button>

                    {pageNumbers.map((pageNumber, idx) => (
                      <React.Fragment key={`${pageNumber}-${idx}`}>
                        {pageNumber === '...' ? (
                          <span className="px-1 text-xs text-muted-foreground">...</span>
                        ) : (
                          <Button
                            variant={page + 1 === pageNumber ? 'default' : 'outline'}
                            className="h-8 min-w-8 px-2 text-xs tabular-nums"
                            onClick={() => setPage(Number(pageNumber) - 1)}
                          >
                            {pageNumber}
                          </Button>
                        )}
                      </React.Fragment>
                    ))}

                    <Button
                      variant="outline"
                      className="size-8 p-0"
                      onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
                      disabled={page + 1 >= pageCount}
                      aria-label="下一页"
                    >
                      <ChevronRight className="size-4" />
                    </Button>
                    <Button
                      variant="outline"
                      className="size-8 p-0"
                      onClick={() => setPage(pageCount - 1)}
                      disabled={page + 1 >= pageCount}
                      aria-label="末页"
                    >
                      <ChevronsRight className="size-4" />
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <TaskDetailModal
            task={selectedTask}
            onClose={() => setSelectedTask(null)}
          />
        </>
      )}
    </div>
  );
};

export default TaskList;
