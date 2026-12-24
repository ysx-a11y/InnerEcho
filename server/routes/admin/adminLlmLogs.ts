import { Router } from 'express';
import { z, ZodError } from 'zod';
import { db } from '../../db.js';
import { logError } from '../../logger.js';

export const adminLlmLogsRouter = Router();

const listQuerySchema = z
  .object({
    scene: z
      .enum([
        'all',
        'dossier_analyze',
        'dossier_reanalyze',
        'interrogation_chat',
        'interrogation_summary',
        'prompt_playground',
      ])
      .optional()
      .default('all'),
    status: z.enum(['all', 'success', 'error', 'fallback', 'retry']).optional().default('all'),
    errorCode: z.string().max(64).optional(),
    search: z.string().max(100).optional(),
    hours: z.enum(['24', '168', '720', 'all']).optional().default('168'),
    limit: z.coerce.number().int().min(1).max(200).optional().default(50),
    offset: z.coerce.number().int().min(0).optional().default(0),
  })
  .strict();

const pruneQuerySchema = z
  .object({
    olderThanDays: z.coerce.number().int().min(1).max(365).optional().default(30),
  })
  .strict();

/** GET /api/admin/llm-logs —— 查询 LLM 调用、重试、降级与报错日志（不含密钥与正文）。 */
adminLlmLogsRouter.get('/', (req, res) => {
  try {
    const parsed = listQuerySchema.parse(req.query ?? {});
    const sinceMs =
      parsed.hours === 'all' ? undefined : Date.now() - Number(parsed.hours) * 60 * 60 * 1000;

    const result = db.llmLogs.list({
      scene: parsed.scene === 'all' ? undefined : parsed.scene,
      status: parsed.status === 'all' ? undefined : parsed.status,
      errorCode: parsed.errorCode?.trim() || undefined,
      search: parsed.search?.trim() || undefined,
      sinceMs,
      limit: parsed.limit,
      offset: parsed.offset,
    });

    return res.json({ success: true, ...result });
  } catch (err) {
    if (err instanceof ZodError) {
      return res.status(400).json({
        success: false,
        message: err.issues[0]?.message ?? '查询参数不合法',
      });
    }
    logError(err, { route: 'GET /api/admin/llm-logs' }, 'admin llm logs list failed');
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** DELETE /api/admin/llm-logs?olderThanDays=30 —— 清理指定天数前的历史日志。 */
adminLlmLogsRouter.delete('/', (req, res) => {
  try {
    const parsed = pruneQuerySchema.parse(req.query ?? {});
    const deleted = db.llmLogs.pruneOlderThanDays(parsed.olderThanDays);
    return res.json({ success: true, deleted, olderThanDays: parsed.olderThanDays });
  } catch (err) {
    if (err instanceof ZodError) {
      return res.status(400).json({
        success: false,
        message: err.issues[0]?.message ?? '参数不合法',
      });
    }
    logError(err, { route: 'DELETE /api/admin/llm-logs' }, 'admin llm logs prune failed');
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});
