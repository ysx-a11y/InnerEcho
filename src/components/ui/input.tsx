import * as React from 'react';
import { cn } from '../../lib/utils';

export interface LuxuryInputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {}

export const LuxuryInput = React.forwardRef<HTMLInputElement, LuxuryInputProps>(
  ({ className, type = 'text', ...props }, ref) => (
    <input
      type={type}
      className={cn(
        'input-field w-full rounded-xl border border-[rgba(208,168,142,0.25)] bg-[rgba(12,10,14,0.8)] px-3.5 py-2.5 text-sm text-[#f5efe9] placeholder:text-[rgba(217,181,120,0.35)] outline-none transition-all duration-200 box-border max-w-full focus:border-[var(--accent-rose)] focus:bg-[rgba(18,16,20,0.9)] focus:shadow-[0_0_16px_rgba(208,168,142,0.35)] disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      ref={ref}
      {...props}
    />
  )
);
LuxuryInput.displayName = 'LuxuryInput';

export interface LuxuryTextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {}

export const LuxuryTextarea = React.forwardRef<HTMLTextAreaElement, LuxuryTextareaProps>(
  ({ className, ...props }, ref) => (
    <textarea
      className={cn(
        'w-full min-h-[108px] rounded-xl border border-[rgba(208,168,142,0.25)] bg-[rgba(12,10,14,0.8)] p-3 text-sm text-[#f5efe9] placeholder:text-[rgba(217,181,120,0.35)] outline-none transition-all duration-200 box-border max-w-full [word-break:break-word] [overflow-wrap:break-word] overflow-y-auto focus:border-[var(--accent-rose)] focus:bg-[rgba(18,16,20,0.9)] focus:shadow-[0_0_16px_rgba(208,168,142,0.35)] disabled:cursor-not-allowed disabled:opacity-50 resize-y',
        className
      )}
      ref={ref}
      {...props}
    />
  )
);
LuxuryTextarea.displayName = 'LuxuryTextarea';

export { LuxuryInput as Input, LuxuryTextarea as Textarea };

