import React, { useEffect, useState, useRef } from 'react';
import { Laptop, Gauge, Layers, HardDrive, RefreshCw } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../ui/card';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';

interface MemoryMetrics {
  usedJSHeapSize: number;
  totalJSHeapSize: number;
  jsHeapSizeLimit: number;
}

function formatBytes(bytes: number): string {
  if (bytes <= 0 || !Number.isFinite(bytes)) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i] || 'MB'}`;
}

export const FrontendMemoryCard: React.FC = () => {
  const [heapInfo, setHeapInfo] = useState<MemoryMetrics | null>(null);
  const [domNodesCount, setDomNodesCount] = useState<number>(0);
  const [imageCount, setImageCount] = useState<number>(0);
  const [fps, setFps] = useState<number>(60);
  const [storageEstimate, setStorageEstimate] = useState<{ usage: number; quota: number } | null>(null);
  const [screenInfo, setScreenInfo] = useState<{ width: number; height: number; dpr: number }>({
    width: 0,
    height: 0,
    dpr: 1,
  });

  const animFrameId = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(performance.now());
  const frameCountRef = useRef<number>(0);

  const measureFrontendMetrics = () => {
    // 1. 采集 Chromium JS Heap 内存
    const perf = window.performance as unknown as { memory?: MemoryMetrics };
    if (perf && perf.memory) {
      setHeapInfo({
        usedJSHeapSize: perf.memory.usedJSHeapSize,
        totalJSHeapSize: perf.memory.totalJSHeapSize,
        jsHeapSizeLimit: perf.memory.jsHeapSizeLimit,
      });
    }

    // 2. 采集 DOM 节点数与媒体数
    if (typeof document !== 'undefined') {
      try {
        setDomNodesCount(document.getElementsByTagName('*').length);
        setImageCount(document.images ? document.images.length : 0);
      } catch {
        // 忽略异常
      }
    }

    // 3. 屏幕与视口尺寸
    if (typeof window !== 'undefined') {
      setScreenInfo({
        width: window.innerWidth,
        height: window.innerHeight,
        dpr: window.devicePixelRatio || 1,
      });
    }

    // 4. 浏览器持久化存储配额 (Storage API)
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
      navigator.storage.estimate().then((est) => {
        if (est.usage !== undefined && est.quota !== undefined) {
          setStorageEstimate({ usage: est.usage, quota: est.quota });
        }
      }).catch(() => {
        // 忽略存储估算失败
      });
    }
  };

  // FPS 采样器
  useEffect(() => {
    let active = true;

    const loop = (now: number) => {
      if (!active) return;
      frameCountRef.current++;
      const delta = now - lastTimeRef.current;
      if (delta >= 1000) {
        const currentFps = Math.round((frameCountRef.current * 1000) / delta);
        setFps(Math.min(currentFps, 120)); // 支持高刷屏
        frameCountRef.current = 0;
        lastTimeRef.current = now;
      }
      animFrameId.current = requestAnimationFrame(loop);
    };

    animFrameId.current = requestAnimationFrame(loop);

    return () => {
      active = false;
      if (animFrameId.current !== null) {
        cancelAnimationFrame(animFrameId.current);
      }
    };
  }, []);

  // 定时采样前端指标
  useEffect(() => {
    measureFrontendMetrics();
    const timer = setInterval(measureFrontendMetrics, 3000);
    return () => clearInterval(timer);
  }, []);

  const heapUsagePercent = heapInfo && heapInfo.jsHeapSizeLimit > 0
    ? Math.min(100, Math.round((heapInfo.usedJSHeapSize / heapInfo.jsHeapSizeLimit) * 100))
    : 0;

  const heapAllocatedPercent = heapInfo && heapInfo.totalJSHeapSize > 0
    ? Math.min(100, Math.round((heapInfo.usedJSHeapSize / heapInfo.totalJSHeapSize) * 100))
    : 0;

  const getFpsBadge = (f: number) => {
    if (f >= 55) return <Badge variant="outline" className="text-emerald-500 border-emerald-500/30 bg-emerald-500/10 whitespace-nowrap shrink-0">{f} FPS · 丝滑</Badge>;
    if (f >= 40) return <Badge variant="outline" className="text-amber-500 border-amber-500/30 bg-amber-500/10 whitespace-nowrap shrink-0">{f} FPS · 良好</Badge>;
    return <Badge variant="outline" className="text-rose-500 border-rose-500/30 bg-rose-500/10 whitespace-nowrap shrink-0">{f} FPS · 掉帧</Badge>;
  };

  const getDomBadge = (nodes: number) => {
    if (nodes < 1500) return <Badge variant="outline" className="text-emerald-500 border-emerald-500/30 bg-emerald-500/10 whitespace-nowrap shrink-0">精简</Badge>;
    if (nodes < 3000) return <Badge variant="outline" className="text-amber-500 border-amber-500/30 bg-amber-500/10 whitespace-nowrap shrink-0">适中</Badge>;
    return <Badge variant="outline" className="text-rose-500 border-rose-500/30 bg-rose-500/10 whitespace-nowrap shrink-0">庞大</Badge>;
  };

  return (
    <Card className="h-full flex flex-col justify-between overflow-hidden border-border/70 bg-card/95 shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Laptop className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <CardTitle className="text-sm font-semibold truncate">前端客户端内存与性能</CardTitle>
              <CardDescription className="text-xs truncate">Browser JS Heap & Rendering</CardDescription>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0 shrink-0 text-muted-foreground hover:text-foreground"
            onClick={measureFrontendMetrics}
            title="手动刷新客户端指标"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 text-xs">
        {/* JS Heap 内存指标 */}
        <div className="rounded-lg border border-border/60 bg-muted/30 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground font-medium">JS Heap 已分配占用</span>
            <span className="font-mono font-semibold text-foreground">
              {heapInfo ? formatBytes(heapInfo.usedJSHeapSize) : '未授权 / 非 Chromium'}
            </span>
          </div>

          {heapInfo ? (
            <>
              <div className="h-2 w-full overflow-hidden rounded-full bg-secondary/80">
                <div
                  className={`h-full transition-all duration-500 rounded-full ${
                    heapUsagePercent > 80 ? 'bg-rose-500' : heapUsagePercent > 60 ? 'bg-amber-500' : 'bg-primary'
                  }`}
                  style={{ width: `${Math.max(4, heapUsagePercent)}%` }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-muted-foreground">
                <div className="flex flex-col">
                  <span>V8 已提交堆内存:</span>
                  <span className="font-mono font-medium text-foreground">{formatBytes(heapInfo.totalJSHeapSize)} ({heapAllocatedPercent}%)</span>
                </div>
                <div className="flex flex-col">
                  <span>浏览器进程上限:</span>
                  <span className="font-mono font-medium text-foreground">{formatBytes(heapInfo.jsHeapSizeLimit)}</span>
                </div>
              </div>
            </>
          ) : (
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              基于 W3C 安全规范，非 Chromium 引擎（Firefox/Safari）限制开放 performance.memory。当前运行指标依据 DOM 与帧率正常追踪。
            </p>
          )}
        </div>

        {/* 渲染与 DOM 节点指标 */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-lg border border-border/50 bg-background/50 p-2.5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1 mb-1">
              <span className="text-muted-foreground flex items-center gap-1">
                <Gauge className="h-3.5 w-3.5 text-primary" />
                实时帧率
              </span>
              {getFpsBadge(fps)}
            </div>
            <div className="font-mono text-lg font-bold text-foreground">
              {fps} <span className="text-xs font-normal text-muted-foreground">FPS</span>
            </div>
          </div>

          <div className="rounded-lg border border-border/50 bg-background/50 p-2.5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1 mb-1">
              <span className="text-muted-foreground flex items-center gap-1">
                <Layers className="h-3.5 w-3.5 text-primary" />
                DOM 节点
              </span>
              {getDomBadge(domNodesCount)}
            </div>
            <div className="font-mono text-lg font-bold text-foreground">
              {domNodesCount} <span className="text-xs font-normal text-muted-foreground">节点 ({imageCount} 图)</span>
            </div>
          </div>
        </div>

        {/* 客户端存储与视口指标 */}
        <div className="rounded-lg border border-border/40 bg-muted/20 p-2.5 flex flex-col gap-1.5 text-[11px]">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="flex items-center gap-1">
              <HardDrive className="h-3 w-3" />
              本地 Cache/Storage
            </span>
            <span className="font-mono text-foreground">
              {storageEstimate ? `${formatBytes(storageEstimate.usage)} / ${formatBytes(storageEstimate.quota)}` : '计算中...'}
            </span>
          </div>
          <div className="flex items-center justify-between text-muted-foreground">
            <span>视口分辨率 / DPR</span>
            <span className="font-mono text-foreground">
              {screenInfo.width}×{screenInfo.height} @ {screenInfo.dpr}x
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default FrontendMemoryCard;

