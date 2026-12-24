import React, { useEffect, useState, useCallback } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { usersApi, adminApi, formatTime } from '../adminApi';
import type {
  AdminUserSummary,
  AdminUserDetails,
  AdminUserStats,
  AdminUserListParams,
  AdminDossier,
  AccountLineageSummary,
} from '../adminTypes';
import { UserStatsHeader, type UserFilterTab } from './users/UserStatsHeader';
import { UserProfileModal } from './UserProfileModal';
import { DossierDetailModal } from './DossierDetailModal';
import { PageHeader } from './layout/PagePrimitives';
import { AdminImageLightbox } from './ui/AdminImageLightbox';
import { adminNotify } from './ui/adminNotify';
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { cn, getPageNumbers } from '../lib/utils';

interface UserWorkbenchProps {
  refreshTrigger?: number;
  onNavigateToLlmLogs?: () => void;
}

const DEPTH_LABELS: Record<string, string> = {
  deep: '深度回响',
  medium: '中度剖析',
  shallow: '浅度探索',
};

type UserSortField =
  | 'createdAt'
  | 'lastLoginAt'
  | 'dossierCount'
  | 'userBankCount'
  | 'taskCount'
  | 'echoCount';

export function UserWorkbench({ refreshTrigger, onNavigateToLlmLogs }: UserWorkbenchProps = {}): React.ReactElement {
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [stats, setStats] = useState<AdminUserStats | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [zoomedImg, setZoomedImg] = useState<string | null>(null);
  const [selectedDossier, setSelectedDossier] = useState<AdminDossier | null>(null);
  const [reanalyzingId, setReanalyzingId] = useState<string | null>(null);

  // Filters & Pagination
  const [activeTab, setActiveTab] = useState<UserFilterTab>('all');
  const [search, setSearch] = useState('');
  const [sortField, setSortField] = useState<UserSortField>('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Selected User Modal
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [userDetails, setUserDetails] = useState<AdminUserDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<AdminUserSummary | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params: AdminUserListParams = {
        search: search.trim() || undefined,
        sort: sortField,
        order: sortOrder,
        limit: pageSize,
        offset: (page - 1) * pageSize,
      };

      if (activeTab === 'with_dossier') {
        params.hasDossier = 'yes';
        params.status = 'active';
      } else if (activeTab === 'without_dossier') {
        params.hasDossier = 'no';
        params.status = 'active';
      } else if (activeTab === 'deleted') {
        params.status = 'deleted';
      } else {
        params.status = 'all';
      }

      const res = await usersApi.listUsers(params);
      setUsers(res.items);
      setTotal(res.total);
      if (res.stats) setStats(res.stats);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '拉取用户列表失败';
      setError(msg);
      adminNotify.error(msg, '数据加载失败');
    } finally {
      setLoading(false);
    }
  }, [search, sortField, sortOrder, page, pageSize, activeTab]);

  useEffect(() => {
    void fetchUsers();
  }, [fetchUsers, refreshTrigger]);

  const handleOpenDetails = async (userId: string) => {
    setSelectedUserId(userId);
    setDetailsLoading(true);
    try {
      const res = await usersApi.getUserDetails(userId);
      setUserDetails(res.details);
    } catch (err) {
      adminNotify.error(err instanceof Error ? err.message : '加载用户画像失败');
      setSelectedUserId(null);
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleLineageUpdated = (updated: AccountLineageSummary) => {
    setUserDetails((prev) => (prev ? { ...prev, lineage: updated } : null));
  };

  const handleDeleteUser = async () => {
    if (!deleteConfirmUser) return;
    setDeleteLoading(true);
    try {
      await usersApi.deleteUser(deleteConfirmUser.id);
      adminNotify.success(`用户 ${deleteConfirmUser.email} 已成功注销`);
      setDeleteConfirmUser(null);
      void fetchUsers();
    } catch (err) {
      adminNotify.error(err instanceof Error ? err.message : '注销失败');
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleOpenDossier = async (dossierId: string) => {
    try {
      const res = await adminApi.getDossier(dossierId);
      setSelectedDossier(res.dossier);
    } catch (err) {
      adminNotify.error(err instanceof Error ? err.message : '加载卷宗详情失败');
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const pageNumbers = getPageNumbers(page, totalPages);

  return (
    <div className="flex flex-col gap-4 w-full">
      <PageHeader
        title="用户与世系"
        description="全站注册账号、测评转化进展与跨世代血缘风控"
        meta={
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {total} 人
          </span>
        }
      />

      <UserStatsHeader
        stats={stats}
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
          setPage(1);
        }}
      />

      {/* 搜索与排序栏 */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative w-72 max-w-full">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
          <Input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="搜索邮箱、昵称、职业或 ID..."
            className="pl-8 pr-7 h-8 text-xs bg-background"
          />
          {search && (
            <button
              type="button"
              aria-label="清空搜索"
              onClick={() => {
                setSearch('');
                setPage(1);
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="size-3" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          <Select
            value={sortField}
            onValueChange={(val) => {
              setSortField(val as UserSortField);
              setPage(1);
            }}
          >
            <SelectTrigger size="sm" className="h-8 w-auto min-w-[126px] px-2.5 text-xs whitespace-nowrap bg-background">
              <SelectValue placeholder="排序维度" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="createdAt" className="text-xs">注册时间</SelectItem>
              <SelectItem value="lastLoginAt" className="text-xs">最后活跃</SelectItem>
              <SelectItem value="dossierCount" className="text-xs">卷宗数量</SelectItem>
              <SelectItem value="userBankCount" className="text-xs">自建题库</SelectItem>
              <SelectItem value="taskCount" className="text-xs">接取任务</SelectItem>
              <SelectItem value="echoCount" className="text-xs">投掷回响</SelectItem>
            </SelectContent>
          </Select>

          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setSortOrder((o) => (o === 'desc' ? 'asc' : 'desc'));
              setPage(1);
            }}
            className="h-8 px-2.5 text-xs gap-1"
            title={sortOrder === 'desc' ? '当前降序，点击切为升序' : '当前升序，点击切为降序'}
          >
            {sortOrder === 'desc' ? (
              <ArrowDown className="size-3.5" />
            ) : (
              <ArrowUp className="size-3.5" />
            )}
            <span>{sortOrder === 'desc' ? '降序' : '升序'}</span>
          </Button>
        </div>
      </div>

      {/* 单层极简数据表 */}
      <div className="rounded-lg border border-border/70 bg-card/40 overflow-hidden">
        <Table>
          <TableHeader className="bg-muted/25">
            <TableRow className="hover:bg-transparent text-[11px]">
              <TableHead className="h-9">账号 / 世系</TableHead>
              <TableHead className="h-9">基础档案</TableHead>
              <TableHead className="h-9 w-36">测评卷宗</TableHead>
              <TableHead className="h-9 w-24">设备</TableHead>
              <TableHead className="h-9 w-48">多维贡献</TableHead>
              <TableHead className="h-9 w-36 text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && users.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-44 text-center text-xs text-muted-foreground">
                  <div className="flex items-center justify-center gap-2">
                    <Loader2 className="size-4 animate-spin text-primary" />
                    <span>正在拉取用户列表...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : error ? (
              <TableRow>
                <TableCell colSpan={6} className="h-44 text-center text-xs text-destructive">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <span>{error}</span>
                    <Button variant="outline" size="sm" onClick={() => void fetchUsers()} className="h-7 text-xs">
                      重试
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ) : users.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-44 text-center text-xs text-muted-foreground">
                  暂无符合条件的用户
                </TableCell>
              </TableRow>
            ) : (
              users.map((u) => {
                const hasDossier = u.dossierCount > 0;
                const isDeleted = Boolean(u.deletedAt);
                const hasBasic = Boolean(u.latestNickname || u.latestOccupation);

                return (
                  <TableRow
                    key={u.id}
                    onClick={() => void handleOpenDetails(u.id)}
                    className="cursor-pointer hover:bg-muted/40"
                  >
                    <TableCell className="py-2.5">
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-medium text-xs text-foreground truncate">
                            {u.email}
                          </span>
                          <DictBadge
                            dictCode="user_account_status"
                            value={u.accountStatus || (isDeleted ? 'deleted' : 'active')}
                            size="xs"
                          />
                        </div>
                        <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                          第 {u.generation} 代 · {formatTime(u.createdAt).slice(0, 10)}
                        </span>
                      </div>
                    </TableCell>

                    <TableCell className="py-2.5">
                      {hasBasic ? (
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <div className="flex items-center gap-1.5 text-xs min-w-0">
                            <span className="font-medium text-foreground truncate">
                              {u.latestNickname || '神秘访客'}
                            </span>
                            {u.latestOccupation && (
                              <span className="text-[11px] text-muted-foreground truncate">
                                · {u.latestOccupation}
                              </span>
                            )}
                          </div>
                          {u.latestPersonaTrait && (
                            <span className="text-[11px] text-muted-foreground truncate max-w-[220px]">
                              {u.latestPersonaTrait}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">未填基础档案</span>
                      )}
                    </TableCell>

                    <TableCell className="py-2.5">
                      {hasDossier ? (
                        <div className="flex flex-col gap-0.5">
                          <span className="font-mono text-xs font-medium tabular-nums text-foreground">
                            {u.dossierCount} 份
                          </span>
                          {u.latestDepthRating && (
                            <span className="text-[11px] text-muted-foreground">
                              {DEPTH_LABELS[u.latestDepthRating] || u.latestDepthRating}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">尚未测评</span>
                      )}
                    </TableCell>

                    <TableCell className="py-2.5 font-mono text-xs tabular-nums text-muted-foreground">
                      {u.deviceCount} 台
                    </TableCell>

                    <TableCell className="py-2.5">
                      <div className="flex items-center gap-2 text-[11px] text-muted-foreground font-mono tabular-nums whitespace-nowrap">
                        <span>题库 <strong className="text-foreground font-medium">{u.userBankCount}</strong></span>
                        <span className="text-border">|</span>
                        <span>任务 <strong className="text-foreground font-medium">{u.taskCount}</strong></span>
                        <span className="text-border">|</span>
                        <span>回响 <strong className="text-foreground font-medium">{u.echoCount}</strong></span>
                      </div>
                    </TableCell>

                    <TableCell className="py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-0.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleOpenDetails(u.id)}
                          className="h-7 px-2 text-xs text-foreground"
                        >
                          全维画像
                        </Button>
                        {!isDeleted && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDeleteConfirmUser(u)}
                            className="h-7 px-2 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                            aria-label="注销"
                            title="注销"
                          >
                            注销
                          </Button>
                        )}
                      </div>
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
                共 {total} 名用户
              </span>
              <Select
                value={`${pageSize}`}
                onValueChange={(val) => {
                  setPageSize(Number(val));
                  setPage(1);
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
                第 {page} 页 / 共 {totalPages} 页
              </span>
              <div className="flex items-center space-x-1">
                <Button
                  variant="outline"
                  className="size-8 p-0"
                  onClick={() => setPage(1)}
                  disabled={page <= 1}
                  aria-label="首页"
                >
                  <ChevronsLeft className="size-4" />
                </Button>
                <Button
                  variant="outline"
                  className="size-8 p-0"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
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
                        variant={page === pageNumber ? 'default' : 'outline'}
                        className="h-8 min-w-8 px-2 text-xs tabular-nums"
                        onClick={() => setPage(Number(pageNumber))}
                      >
                        {pageNumber}
                      </Button>
                    )}
                  </React.Fragment>
                ))}

                <Button
                  variant="outline"
                  className="size-8 p-0"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  aria-label="下一页"
                >
                  <ChevronRight className="size-4" />
                </Button>
                <Button
                  variant="outline"
                  className="size-8 p-0"
                  onClick={() => setPage(totalPages)}
                  disabled={page >= totalPages}
                  aria-label="末页"
                >
                  <ChevronsRight className="size-4" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Selected User Profile Modal */}
      {selectedUserId && (
        <UserProfileModal
          userId={selectedUserId}
          userDetails={userDetails}
          loading={detailsLoading}
          onClose={() => {
            setSelectedUserId(null);
            setUserDetails(null);
          }}
          onZoomImage={(url) => setZoomedImg(url)}
          onOpenDossier={handleOpenDossier}
          onLineageUpdated={handleLineageUpdated}
        />
      )}

      {/* Nested Dossier Detail Modal */}
      {selectedDossier && (
        <DossierDetailModal
          dossier={selectedDossier}
          reanalyzingId={reanalyzingId}
          onClose={() => setSelectedDossier(null)}
          onReanalyze={async (id) => {
            setReanalyzingId(id);
            try {
              await adminApi.reanalyze(id);
              const res = await adminApi.getDossier(id);
              setSelectedDossier(res.dossier);
              adminNotify.success('LLM 重新评估完成');
            } catch (err) {
              adminNotify.error(err instanceof Error ? err.message : '重新评估失败');
            } finally {
              setReanalyzingId(null);
            }
          }}
          onUpdateParams={async (id, patch) => {
            await adminApi.updateDossier(id, patch);
            setSelectedDossier((prev) => (prev ? { ...prev, ...patch } : null));
          }}
          onDelete={async (id) => {
            await adminApi.deleteDossier(id);
            setSelectedDossier(null);
            void fetchUsers();
          }}
          onZoomImage={(url) => setZoomedImg(url)}
          onOpenLlmLogs={onNavigateToLlmLogs}
        />
      )}

      {/* Image Lightbox */}
      {zoomedImg && (
        <AdminImageLightbox imageUrl={zoomedImg} onClose={() => setZoomedImg(null)} />
      )}

      {/* Delete User Confirm Dialog */}
      <Dialog
        open={Boolean(deleteConfirmUser)}
        onOpenChange={(open) => !open && setDeleteConfirmUser(null)}
      >
        <DialogContent layer="critical" className="sm:max-w-md">
          <DialogHeader className="pe-8">
            <DialogTitle>注销用户确认</DialogTitle>
            <DialogDescription>
              确定注销用户 <strong>{deleteConfirmUser?.email}</strong> 吗？
              注销后该账号将无法再登录前台，但历史卷宗与行为轨迹将受合规保留。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setDeleteConfirmUser(null)}
              disabled={deleteLoading}
            >
              取消
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteUser}
              disabled={deleteLoading}
            >
              {deleteLoading ? '正在注销...' : '确认注销'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
export default UserWorkbench;
