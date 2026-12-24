import React from 'react';
import type { AdminUserStats } from '../../adminTypes';
import { KpiStrip, type KpiItem } from '../layout/PagePrimitives';
import { cn } from '../../lib/utils';

export type UserFilterTab = 'all' | 'with_dossier' | 'without_dossier' | 'deleted';

interface UserStatsHeaderProps {
  stats: AdminUserStats | null;
  activeTab: UserFilterTab;
  onTabChange: (tab: UserFilterTab) => void;
}

const FILTER_TABS: { key: UserFilterTab; label: string }[] = [
  { key: 'all', label: '全部用户' },
  { key: 'with_dossier', label: '已填卷用户' },
  { key: 'without_dossier', label: '未填卷潜客' },
  { key: 'deleted', label: '已注销' },
];

export const UserStatsHeader: React.FC<UserStatsHeaderProps> = ({
  stats,
  activeTab,
  onTabChange,
}) => {
  const conversionRate =
    stats && stats.totalUsers > 0
      ? Math.round((stats.withDossierCount / stats.totalUsers) * 100)
      : 0;

  const kpiItems: KpiItem[] = [
    {
      label: '总注册用户',
      value: stats?.totalUsers ?? 0,
      hint: stats ? `活跃 ${(stats.activeUsers ?? 0).toLocaleString()} 人` : undefined,
      active: activeTab === 'all',
      onClick: () => onTabChange('all'),
    },
    {
      label: '已测算卷宗',
      value: stats?.withDossierCount ?? 0,
      hint: stats ? `累计生成 ${(stats.totalRegisteredDossiers ?? 0).toLocaleString()} 份` : undefined,
      tone: 'positive',
      active: activeTab === 'with_dossier',
      onClick: () => onTabChange('with_dossier'),
    },
    {
      label: '未答卷潜客',
      value: stats?.withoutDossierCount ?? 0,
      hint: '已完成注册，尚未提交卷宗',
      active: activeTab === 'without_dossier',
      onClick: () => onTabChange('without_dossier'),
    },
    {
      label: '已注销账号',
      value: stats?.deletedUsers ?? 0,
      hint: '历史数据受合规留痕保留',
      tone: (stats?.deletedUsers ?? 0) > 0 ? 'warning' : 'default',
      active: activeTab === 'deleted',
      onClick: () => onTabChange('deleted'),
    },
  ];

  return (
    <div className="space-y-3 w-full">
      <KpiStrip
        items={kpiItems}
        footer={
          <>
            <span>点击任意指标卡片可直接筛选对应人群</span>
            <span className="font-mono tabular-nums">
              注册→填卷转化率{' '}
              <strong className="text-foreground">{conversionRate}%</strong>
            </span>
          </>
        }
      />

      {/* 极简下划线筛选 Tabs */}
      <div
        role="tablist"
        aria-label="用户状态筛选"
        className="flex items-center gap-5 border-b border-border/60 overflow-x-auto"
      >
        {FILTER_TABS.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onTabChange(tab.key)}
              className={cn(
                'pb-2 text-xs font-medium border-b-2 -mb-px transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                active
                  ? 'border-foreground text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default UserStatsHeader;
