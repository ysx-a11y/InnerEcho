import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { adminNotify, type ToastItem } from './adminNotify';
import { Z_LAYER } from '../../../utils/zLayers';

export const AdminToaster: React.FC = () => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  useEffect(() => {
    const unsubscribe = adminNotify.subscribe((toast) => {
      setToasts((prev) => [...prev, toast]);
      const timer = setTimeout(() => {
        timersRef.current.delete(toast.id);
        setToasts((prev) => prev.filter((t) => t.id !== toast.id));
      }, toast.type === 'error' ? 4500 : 3000);
      timersRef.current.set(toast.id, timer);
    });

    return () => {
      unsubscribe();
      for (const timer of timersRef.current.values()) {
        clearTimeout(timer);
      }
      timersRef.current.clear();
    };
  }, []);

  const dismiss = (id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  if (toasts.length === 0) return null;

  return createPortal(
    <div
      style={{ zIndex: Z_LAYER.adminToast }}
      className="fixed bottom-4 end-4 sm:bottom-5 sm:end-5 flex flex-col gap-2 pointer-events-none max-w-[calc(100vw-2rem)]"
      role="status"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto min-w-[260px] max-w-[380px] p-3 rounded-lg border border-border bg-background/95 backdrop-blur-sm text-foreground shadow-xl flex items-start justify-between gap-3 text-xs animate-in fade-in-0 slide-in-from-bottom-2 duration-200"
        >
          <div className="flex items-start gap-2.5 min-w-0 pt-0.5">
            {toast.type === 'success' && (
              <CheckCircle2 className="size-4 text-emerald-500 shrink-0 mt-0.5" />
            )}
            {toast.type === 'error' && (
              <AlertCircle className="size-4 text-destructive shrink-0 mt-0.5" />
            )}
            {toast.type === 'info' && (
              <Info className="size-4 text-primary shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5 min-w-0">
              {toast.title && <div className="font-semibold text-foreground">{toast.title}</div>}
              <div className="text-muted-foreground leading-relaxed break-words">{toast.message}</div>
            </div>
          </div>

          <button
            type="button"
            aria-label="关闭通知"
            onClick={() => dismiss(toast.id)}
            className="text-muted-foreground hover:text-foreground p-0.5 rounded transition-colors cursor-pointer shrink-0"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </div>,
    document.body
  );
};

export default AdminToaster;

