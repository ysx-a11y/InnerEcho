import { Router, type Request, type Response } from 'express';
import { asyncHandler } from '../../http/asyncHandler.js';
import { collectSystemMetrics } from '../../services/systemMonitorService.js';

export const adminSystemMonitoringRouter = Router();

/**
 * 获取完整的服务器与环境指标：
 * 包括前后端内存消耗、CPU负载、物理内存、SQLite存储大小、事件循环延迟与第三方依赖就绪检测。
 */
adminSystemMonitoringRouter.get('/metrics', asyncHandler(async (_req: Request, res: Response) => {
  const data = await collectSystemMetrics();
  return res.json({
    success: true,
    ...data,
  });
}));

/**
 * 手动触发垃圾回收（若 Node 启动时启用了 --expose-gc）
 */
adminSystemMonitoringRouter.post('/gc', asyncHandler(async (_req: Request, res: Response) => {
  const gc = (globalThis as { gc?: () => void }).gc;
  if (typeof gc === 'function') {
    gc();
    const data = await collectSystemMetrics();
    return res.json({
      success: true,
      gcExecuted: true,
      message: '已触发 V8 引擎垃圾回收 (Manual GC Triggered)',
      data,
    });
  }

  return res.json({
    success: false,
    gcExecuted: false,
    message: 'Node.js 未开启 --expose-gc 启动参数，V8 引擎将按内置策略自适应执行内存回收',
  });
}));
