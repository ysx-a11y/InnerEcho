import React from 'react';
import { AdminHeader } from './AdminHeader';
import { AdminSidebar, type TabType } from './AdminSidebar';
import { SidebarInset, SidebarProvider } from '../ui/sidebar';
import { cn } from '../../lib/utils';

interface AdminLayoutProps {
  activeTab: TabType;
  onSelectTab: (tab: TabType) => void;
  onLogout: () => void;
  onRefresh: () => void;
  isRefreshing?: boolean;
  pendingCounts?: { banks: number; echoes: number; mailbox: number; llmErrors24h?: number };
  runtimeEnv?: string | null;
  /** 双栏分栏工作台在桌面端直接撑满主视口并自行管理内部滚动 */
  fullHeight?: boolean;
  children: React.ReactNode;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  activeTab,
  onSelectTab,
  onLogout,
  onRefresh,
  isRefreshing = false,
  pendingCounts,
  runtimeEnv,
  fullHeight = false,
  children,
}) => {
  return (
    <SidebarProvider defaultOpen={true}>
      <AdminSidebar
        activeTab={activeTab}
        onSelectTab={onSelectTab}
        onLogout={onLogout}
        pendingCounts={pendingCounts}
      />
      <SidebarInset className="min-w-0 min-h-0 flex flex-1 flex-col md:overflow-hidden">
        <AdminHeader
          activeTab={activeTab}
          onRefresh={onRefresh}
          isRefreshing={isRefreshing}
          runtimeEnv={runtimeEnv}
        />
        <main
          className={cn(
            'flex-1 min-h-0 w-full px-3 sm:px-5 py-3',
            fullHeight
              ? 'flex flex-col overflow-y-auto md:overflow-hidden'
              : 'overflow-y-auto'
          )}
        >
          <div
            className={cn(
              'w-full flex flex-col gap-3',
              fullHeight && 'md:flex-1 md:min-h-0'
            )}
          >
            {children}
          </div>
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
};
