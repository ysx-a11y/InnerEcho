import React from 'react';
import { cn } from '../../lib/utils';

export interface AdminWorkbenchShellProps {
  title?: string;
  description?: string;
  icon?: React.ReactNode;
  loading?: boolean;
  onRefresh?: () => void | Promise<void>;
  actions?: React.ReactNode;
  fullHeight?: boolean;
  className?: string;
  children: React.ReactNode;
}

/**
 * 标准化管理端工作台外壳组件（高密度纯净容器，移除多余占位横幅卡片，聚焦核心内容）
 */
export const AdminWorkbenchShell: React.FC<AdminWorkbenchShellProps> = ({
  actions,
  fullHeight = false,
  className,
  children,
}) => {
  return (
    <div
      className={cn(
        'flex flex-col gap-2.5 w-full',
        fullHeight && 'md:h-full md:min-h-0',
        className
      )}
    >
      {actions && (
        <div className="flex items-center justify-end gap-2 shrink-0">
          {actions}
        </div>
      )}
      <div
        className={cn(
          'w-full',
          fullHeight && 'flex flex-col md:flex-1 md:min-h-0'
        )}
      >
        {children}
      </div>
    </div>
  );
};
export default AdminWorkbenchShell;
