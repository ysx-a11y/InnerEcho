import React from 'react';
import { ExternalLink, RotateCw } from 'lucide-react';
import { Button } from '../ui/button';
import { Separator } from '../ui/separator';
import { SidebarTrigger } from '../ui/sidebar';
import { ThemeSwitch } from '../ThemeSwitch';
import { ConfigDrawer } from '../ConfigDrawer';
import type { TabType } from './AdminSidebar';
import { cn } from '../../lib/utils';
import { Z_LAYER } from '../../../utils/zLayers';

interface AdminHeaderProps {
  activeTab: TabType;
  onRefresh: () => void;
  isRefreshing?: boolean;
  runtimeEnv?: string | null;
}

const TAB_TITLES: Record<TabType, { section: string; title: string }> = {
  dashboard: { section: '数据与大盘', title: '概览大盘' },
  telemetry: { section: '数据与大盘', title: '行为洞察' },
  monitoring: { section: '数据与大盘', title: '资源与环境监控' },
  dossiers: { section: '核心业务管控', title: '卷宗档案库' },
  users: { section: '核心业务管控', title: '用户与世系' },
  echoes: { section: '核心业务管控', title: '回响审核' },
  mailbox: { section: '核心业务管控', title: '暗室信箱' },
  banks: { section: '内容与智能体', title: '题库管理' },
  tasks: { section: '内容与智能体', title: '任务记录' },
  prompts: { section: '内容与智能体', title: 'AI 智能体中台' },
  interrogation: { section: '内容与智能体', title: '审讯室沙盒' },
  dicts: { section: '系统与安全', title: '字典与状态机' },
  security: { section: '系统与安全', title: '安全审计链' },
  llm_logs: { section: '系统与安全', title: 'LLM 调用日志' },
};

export const AdminHeader: React.FC<AdminHeaderProps> = ({
  activeTab,
  onRefresh,
  isRefreshing = false,
  runtimeEnv = null,
}) => {
  const meta = TAB_TITLES[activeTab] || { section: '控制台', title: activeTab };
  const isProd = runtimeEnv === 'production';

  return (
    <header
      style={{ zIndex: Z_LAYER.adminHeader }}
      className="sticky top-0 flex h-12 shrink-0 items-center gap-2 border-b border-border/60 bg-background/95 px-3 sm:px-5 backdrop-blur-md"
    >
      <SidebarTrigger className="shrink-0" />
      <Separator orientation="vertical" className="mr-1 h-4 shrink-0" />

      {/* Breadcrumb Info */}
      <div className="flex items-center gap-1.5 text-xs min-w-0">
        <span className="text-muted-foreground hidden sm:inline whitespace-nowrap shrink-0">{meta.section}</span>
        <span className="text-muted-foreground/50 hidden sm:inline shrink-0">/</span>
        <span className="font-semibold text-foreground tracking-tight truncate">{meta.title}</span>
      </div>

      {/* Right Actions */}
      <div className="ms-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
        {runtimeEnv && (
          <div
            title={`后端运行环境：${runtimeEnv}`}
            className="hidden xl:flex items-center gap-1.5 rounded-full border border-border/60 bg-muted/40 px-2 py-0.5 text-[10px] text-muted-foreground whitespace-nowrap"
          >
            <span
              className={cn(
                'size-1.5 rounded-full shrink-0',
                isProd ? 'bg-emerald-500' : 'bg-amber-500'
              )}
            />
            <span className="font-mono uppercase">{isProd ? 'PROD' : runtimeEnv}</span>
          </div>
        )}

        <Button
          variant="outline"
          size="sm"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="h-7 gap-1 text-xs px-2 sm:px-2.5 cursor-pointer shrink-0"
          title="同步刷新当前工作台"
        >
          <RotateCw
            className={cn('size-3', isRefreshing && 'animate-spin')}
          />
          <span className="hidden sm:inline">{isRefreshing ? '同步中...' : '刷新'}</span>
        </Button>

        <a
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          title="访问前台站点"
          className="inline-flex h-7 items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors px-2 rounded-md hover:bg-accent shrink-0 whitespace-nowrap"
        >
          <span className="hidden md:inline">访问前台</span>
          <ExternalLink className="size-3.5" />
        </a>

        <Separator orientation="vertical" className="h-4 shrink-0" />

        <ThemeSwitch />
        <ConfigDrawer />
      </div>
    </header>
  );
};
