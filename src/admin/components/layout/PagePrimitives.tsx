import React from 'react';
import { cn } from '../../lib/utils';

/**
 * 极简控制台公共布局原语（Linear / Vercel 风：细线分割 + 排版层级 + 高信息密度）。
 * 后续管理端所有页面统一复用这组原语，告别各页自绘横幅与多层嵌套卡片。
 */

export interface PageHeaderProps {
  title: string;
  description?: string;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  description,
  meta,
  actions,
  className,
}) => (
  <div
    className={cn(
      'flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border/60 shrink-0',
      className
    )}
  >
    <div className="min-w-0 space-y-0.5">
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <h1 className="text-base font-semibold tracking-tight text-foreground truncate">
          {title}
        </h1>
        {meta}
      </div>
      {description && (
        <p className="text-xs text-muted-foreground truncate">{description}</p>
      )}
    </div>
    {actions && (
      <div className="flex flex-wrap items-center gap-2 shrink-0 max-w-full">
        {actions}
      </div>
    )}
  </div>
);

export interface KpiItem {
  label: string;
  value: string | number;
  unit?: string;
  hint?: string;
  tone?: 'default' | 'positive' | 'warning' | 'danger';
  onClick?: () => void;
  active?: boolean;
}

export const KpiStrip: React.FC<{
  items: KpiItem[];
  footer?: React.ReactNode;
  className?: string;
}> = ({ items, footer, className }) => {
  const toneClass: Record<NonNullable<KpiItem['tone']>, string> = {
    default: 'text-foreground',
    positive: 'text-emerald-600 dark:text-emerald-400',
    warning: 'text-amber-600 dark:text-amber-400',
    danger: 'text-destructive',
  };

  return (
    <div
      className={cn(
        'rounded-lg border border-border/70 bg-card/60 overflow-hidden',
        className
      )}
    >
      <div
        className={cn(
          'grid divide-y sm:divide-y-0 sm:divide-x divide-border/60',
          items.length === 5
            ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
            : items.length === 4
              ? 'grid-cols-2 lg:grid-cols-4'
              : 'grid-cols-2 sm:grid-cols-3'
        )}
      >
        {items.map((item) => {
          const content = (
            <>
              <span className="text-[11px] font-medium text-muted-foreground block truncate">
                {item.label}
              </span>
              <div className="mt-1.5 flex items-baseline gap-1 min-w-0">
                <strong
                  className={cn(
                    'text-2xl font-semibold tracking-tight font-mono tabular-nums leading-none',
                    toneClass[item.tone ?? 'default']
                  )}
                >
                  {typeof item.value === 'number' ? item.value.toLocaleString() : item.value}
                </strong>
                {item.unit && (
                  <span className="text-[11px] text-muted-foreground shrink-0">
                    {item.unit}
                  </span>
                )}
              </div>
              {item.hint && (
                <span className="mt-1.5 block text-[11px] text-muted-foreground/85 truncate">
                  {item.hint}
                </span>
              )}
            </>
          );

          if (item.onClick) {
            return (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className={cn(
                  'p-3.5 sm:px-4 text-start transition-colors hover:bg-muted/40 cursor-pointer outline-none focus-visible:bg-muted/50',
                  item.active && 'bg-muted/50'
                )}
              >
                {content}
              </button>
            );
          }

          return (
            <div key={item.label} className="p-3.5 sm:px-4 min-w-0">
              {content}
            </div>
          );
        })}
      </div>
      {footer && (
        <div className="px-3.5 sm:px-4 py-2 border-t border-border/60 bg-muted/20 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
          {footer}
        </div>
      )}
    </div>
  );
};

export interface SurfacePanelProps {
  title: string;
  description?: string;
  trailing?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}

export const SurfacePanel: React.FC<SurfacePanelProps> = ({
  title,
  description,
  trailing,
  className,
  bodyClassName,
  children,
}) => (
  <section
    className={cn(
      'rounded-lg border border-border/70 bg-card/60 flex flex-col min-w-0 overflow-hidden',
      className
    )}
  >
    <header className="px-4 py-3 border-b border-border/50 flex flex-wrap items-center justify-between gap-2 shrink-0">
      <div className="min-w-0">
        <h2 className="text-[13px] font-semibold tracking-tight text-foreground truncate">
          {title}
        </h2>
        {description && (
          <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
            {description}
          </p>
        )}
      </div>
      {trailing && <div className="shrink-0 flex items-center gap-2">{trailing}</div>}
    </header>
    <div className={cn('p-4 flex-1 min-w-0', bodyClassName)}>{children}</div>
  </section>
);
