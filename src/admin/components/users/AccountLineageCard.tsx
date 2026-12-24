import React, { useEffect, useState } from 'react';
import { Check, Copy, GitBranch, Loader2, Save, ShieldAlert } from 'lucide-react';
import type { AccountLineageSummary } from '../../adminTypes';
import { lineageApi, formatTime } from '../../adminApi';
import { DictBadge } from '../ui/DictBadge';
import { adminNotify } from '../ui/adminNotify';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Checkbox } from '../ui/checkbox';
import { Textarea } from '../ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select';
import { cn } from '../../lib/utils';

interface LineageGenerationItem {
  id: string;
  email: string;
  generation: number;
  accountStatus: string;
  createdAt: string;
  deletedAt: string | null;
  adminNotes: string | null;
  remark: string | null;
}

interface AccountLineageCardProps {
  currentUserId: string;
  lineage: AccountLineageSummary | null;
  generations: LineageGenerationItem[];
  onLineageUpdated?: (updated: AccountLineageSummary) => void;
}

const RISK_LEVEL_OPTIONS = [
  { value: 'normal', label: '正常' },
  { value: 'low', label: '低风险' },
  { value: 'medium', label: '中风险' },
  { value: 'high', label: '高风险' },
  { value: 'blocked', label: '全域封禁' },
];

const RISK_BADGE_CLASS: Record<string, string> = {
  normal: 'border-border bg-muted/40 text-muted-foreground',
  low: 'border-sky-500/35 bg-sky-500/10 text-sky-600 dark:text-sky-400',
  medium: 'border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-400',
  high: 'border-destructive/40 bg-destructive/10 text-destructive',
  blocked: 'border-destructive/60 bg-destructive text-destructive-foreground',
};

export const AccountLineageCard: React.FC<AccountLineageCardProps> = ({
  currentUserId,
  lineage,
  generations,
  onLineageUpdated,
}) => {
  const [riskLevel, setRiskLevel] = useState(lineage?.riskLevel || 'normal');
  const [isBlocked, setIsBlocked] = useState(lineage?.isBlocked === 1);
  const [adminNotes, setAdminNotes] = useState(lineage?.adminNotes || '');
  const [remark, setRemark] = useState(lineage?.remark || '');
  const [isSaving, setIsSaving] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  // 当 lineage 切换或异步载入时同步表单状态
  useEffect(() => {
    setRiskLevel(lineage?.riskLevel || 'normal');
    setIsBlocked(lineage?.isBlocked === 1);
    setAdminNotes(lineage?.adminNotes || '');
    setRemark(lineage?.remark || '');
  }, [lineage?.id, lineage?.riskLevel, lineage?.isBlocked, lineage?.adminNotes, lineage?.remark]);

  if (!lineage) {
    return (
      <div className="flex items-center gap-2 rounded-md border border-dashed border-border/80 bg-muted/20 p-5 text-xs text-muted-foreground">
        <GitBranch className="size-4 shrink-0" />
        <span>该用户暂无关联的根账号血缘记录（独立匿名或未初始化）。</span>
      </div>
    );
  }

  const isDirty =
    riskLevel !== (lineage.riskLevel || 'normal') ||
    isBlocked !== (lineage.isBlocked === 1) ||
    adminNotes !== (lineage.adminNotes || '') ||
    remark !== (lineage.remark || '');

  const handleCopyLineageId = async () => {
    try {
      await navigator.clipboard.writeText(lineage.id);
      setCopiedId(true);
      adminNotify.info('已复制血缘 ID');
      setTimeout(() => setCopiedId(false), 1600);
    } catch {
      adminNotify.error('复制失败，请手动选中复制');
    }
  };

  const handleSaveRisk = async () => {
    if (isSaving || !isDirty) return;
    setIsSaving(true);
    try {
      const res = await lineageApi.updateRisk(lineage.id, {
        riskLevel,
        isBlocked: isBlocked ? 1 : 0,
        adminNotes: adminNotes.trim() || undefined,
        remark: remark.trim() || undefined,
      });
      if (res.success && res.lineage) {
        onLineageUpdated?.(res.lineage);
        adminNotify.success('血缘风控配置与运营批注已保存');
      }
    } catch (err: unknown) {
      adminNotify.error(err instanceof Error ? err.message : '更新血缘风控失败');
    } finally {
      setIsSaving(false);
    }
  };

  const riskLabel = RISK_LEVEL_OPTIONS.find((o) => o.value === riskLevel)?.label ?? riskLevel;

  return (
    <div className="space-y-6">
      {/* 1. 血缘概览：细线 dl 网格（零套娃卡片） */}
      <section className="space-y-3 pb-5 border-b border-border/60">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-xs font-semibold text-foreground">根账号血缘概览</h3>
            <Badge
              variant="outline"
              className={cn('text-[10px] px-1.5 py-0 h-4.5 font-normal', RISK_BADGE_CLASS[riskLevel] || RISK_BADGE_CLASS.normal)}
            >
              风控：{riskLabel}
            </Badge>
            {isBlocked && (
              <Badge variant="destructive" className="gap-1 text-[10px] px-1.5 py-0 h-4.5 font-normal">
                <ShieldAlert className="size-2.5" />
                <span>已硬封禁</span>
              </Badge>
            )}
          </div>
          <button
            type="button"
            onClick={() => void handleCopyLineageId()}
            title="点击复制血缘 ID"
            className="inline-flex items-center gap-1 rounded border border-border/70 bg-muted/30 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            <span className="truncate max-w-[180px]">{lineage.id}</span>
            {copiedId ? <Check className="size-2.5 text-emerald-500" /> : <Copy className="size-2.5" />}
          </button>
        </div>

        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-3 text-xs pt-1">
          <div className="min-w-0">
            <dt className="text-[11px] text-muted-foreground mb-0.5">根凭据</dt>
            <dd className="font-mono font-medium text-foreground break-all">{lineage.rootKey}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[11px] text-muted-foreground mb-0.5">历经世代</dt>
            <dd className="font-mono font-medium tabular-nums text-foreground">
              {lineage.totalGenerations} 代
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[11px] text-muted-foreground mb-0.5">首次注册</dt>
            <dd className="font-mono tabular-nums text-foreground">
              {formatTime(lineage.firstRegisteredAt)}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[11px] text-muted-foreground mb-0.5">跨世代最近活跃</dt>
            <dd className="font-mono tabular-nums text-foreground">
              {formatTime(lineage.lastActiveAt)}
            </dd>
          </div>
        </dl>
      </section>

      {/* 2. 世代重生时间轴：细竖轨 + 无框列表 */}
      <section className="space-y-3 pb-5 border-b border-border/60">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-foreground">世代重生脉络</h3>
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {generations.length} 代
          </span>
        </div>

        <ol className="relative border-l border-border/70 ml-2 space-y-4 pl-5">
          {generations.map((gen) => {
            const isCurrent = gen.id === currentUserId;
            return (
              <li key={gen.id} className="relative space-y-1">
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute -left-[25px] top-1.5 size-2 rounded-full border-2 border-background',
                    isCurrent ? 'bg-foreground' : 'bg-muted-foreground/40'
                  )}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span
                      className={cn(
                        'text-xs font-medium',
                        isCurrent ? 'text-foreground' : 'text-foreground/80'
                      )}
                    >
                      第 {gen.generation} 代{isCurrent ? '（当前查看）' : ''}
                    </span>
                    <DictBadge dictCode="user_account_status" value={gen.accountStatus} size="xs" />
                    <span className="font-mono text-[11px] text-muted-foreground truncate">
                      {gen.id}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-muted-foreground tabular-nums">
                    <span>注册 {formatTime(gen.createdAt)}</span>
                    {gen.deletedAt && (
                      <span className="text-destructive">注销 {formatTime(gen.deletedAt)}</span>
                    )}
                  </div>
                </div>
                {(gen.adminNotes || gen.remark) && (
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {gen.adminNotes && <span className="mr-3">批注：{gen.adminNotes}</span>}
                    {gen.remark && <span>备注：{gen.remark}</span>}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      {/* 3. 风控与批注表单：纯中文标签 + 保存脏状态 */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-foreground">风控策略与运营批注</h3>
          {isDirty && (
            <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
              有未保存修改
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="lineage-risk-level" className="text-xs font-medium text-foreground block">
                全域风控等级
              </label>
              <p className="text-[11px] text-muted-foreground">
                作用于该邮箱跨世代的全部关联账号
              </p>
              <Select value={riskLevel} onValueChange={setRiskLevel}>
                <SelectTrigger id="lineage-risk-level" size="sm" className="bg-background h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RISK_LEVEL_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value} className="text-xs">
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-start gap-2.5 pt-1">
              <Checkbox
                id="lineage-is-blocked"
                checked={isBlocked}
                onCheckedChange={(checked) => setIsBlocked(checked === true)}
                className="mt-0.5"
              />
              <label htmlFor="lineage-is-blocked" className="space-y-0.5 cursor-pointer">
                <span className="text-xs font-medium text-foreground block">根血缘硬封禁</span>
                <span className="text-[11px] text-muted-foreground leading-snug block">
                  开启后，该邮箱所有世代（含未来重新注册）均会被强制阻断登录与注册
                </span>
              </label>
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="lineage-admin-notes" className="text-xs font-medium text-foreground block">
                私密运营批注
              </label>
              <Textarea
                id="lineage-admin-notes"
                rows={3}
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    void handleSaveRisk();
                  }
                }}
                placeholder="仅管理端可见的风控与运营留痕（Ctrl+Enter 保存）"
                className="min-h-[78px] bg-background text-xs leading-relaxed"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="lineage-remark" className="text-xs font-medium text-foreground block">
                业务备注
              </label>
              <Input
                id="lineage-remark"
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                placeholder="系统业务备忘"
                className="h-8 text-xs bg-background"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <Button
            size="sm"
            variant={isDirty ? 'default' : 'outline'}
            onClick={() => void handleSaveRisk()}
            disabled={!isDirty || isSaving}
            className="h-8 text-xs gap-1.5"
          >
            {isSaving ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Save className="size-3.5" />
            )}
            <span>{isSaving ? '保存中...' : isDirty ? '保存风控配置' : '已保存'}</span>
          </Button>
        </div>
      </section>
    </div>
  );
};

export default AccountLineageCard;
