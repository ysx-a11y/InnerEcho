import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { db } from '../db.js';
import { asyncHandler } from '../http/asyncHandler.js';
import { getClientIp } from '../utils/clientIp.js';
import { config } from '../config.js';
import type { GlobalStatsContract, GlobalStatsResponse } from '../../shared/apiContracts.js';

export const statsRouter = Router();

const statsLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: config.nodeEnv === 'test' ? 1000 : 60,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => getClientIp(req),
  message: { success: false, message: '请求过于频繁，请稍后再试。' },
});

let cachedStats: GlobalStatsContract | null = null;
let cachedTimestamp = 0;
let inFlight: Promise<GlobalStatsContract> | null = null;
// 大盘是阶梯模糊化的累计数据，5 分钟粒度足够新鲜，同时把 SQLite 冷查询挡在缓存后面。
const CACHE_TTL_MS = 5 * 60 * 1000;

async function loadGlobalStats(now: number): Promise<GlobalStatsContract> {
  const freshStats = await db.getGlobalPublicStats();
  cachedStats = freshStats;
  cachedTimestamp = now;
  return freshStats;
}

/**
 * 取公开统计：优先内存缓存；缓存失效时同一进程内只允许一次 SQLite 查询，
 * 并发的首个请求共享同一个 Promise，避免冷启动瞬间把重查询放大 N 倍。
 */
async function getGlobalStats(now: number): Promise<GlobalStatsContract> {
  if (cachedStats && now - cachedTimestamp < CACHE_TTL_MS && config.nodeEnv !== 'test') {
    return cachedStats;
  }
  if (!inFlight) {
    inFlight = loadGlobalStats(now).finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}

/**
 * 启动预热：进程刚起来时先把大盘算好，避免部署后/重启后的首位访客
 * 独自承担 1s+ 的冷查询（dossiers 行存很大，冷页缓存时尤其明显）。
 */
export async function primeGlobalStatsCache(): Promise<void> {
  if (config.nodeEnv === 'test') return;
  await getGlobalStats(Date.now());
}

/**
 * 获取全网公开模糊化统计大盘数据：
 * - 仅输出脱敏与阶梯模糊化指标
 * - 绝不返回任何用户自白文本、内部可信度评分或未脱敏数据
 */
statsRouter.get('/global', statsLimiter, asyncHandler(async (_req, res) => {
  const freshStats = await getGlobalStats(Date.now());

  const response: GlobalStatsResponse = {
    success: true,
    stats: freshStats,
  };
  return res.json(response);
}));
