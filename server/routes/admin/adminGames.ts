import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import { logger } from '../../logger.js';

export const adminGamesRouter = Router();

const gameRecordsQuerySchema = z.object({
  gameType: z.enum(['quick_choice']).optional().default('quick_choice'),
  search: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  offset: z.coerce.number().int().min(0).max(100_000).optional().default(0),
});

/** 管理端查询互动小游戏记录与词对倾向聚合。 */
adminGamesRouter.get('/records', (req, res) => {
  try {
    const parsed = gameRecordsQuerySchema.parse(req.query ?? {});
    const result = db.gameRecords.list(parsed);
    return res.json({
      success: true,
      items: result.items,
      total: result.total,
      summary: result.summary,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ success: false, message: err.issues[0]?.message ?? '查询参数无效' });
    }
    logger.error({ err: err instanceof Error ? err.message : String(err) }, 'list game records failed');
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});
