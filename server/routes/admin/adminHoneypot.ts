import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import { getClientIp } from '../../utils/clientIp.js';
import { honeypotManager } from '../../utils/honeypot.js';
import { logger } from '../../logger.js';

const honeypotListQuerySchema = z.object({
  scope: z.enum(['active', 'permanent', 'temp', 'all']).optional().default('active'),
  search: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(30),
  offset: z.coerce.number().int().min(0).max(100_000).optional().default(0),
});

const ipKeyParamSchema = z.string().regex(/^[a-f0-9]{64}$/i, '无效的封禁键');

export const adminHoneypotRouter = Router();

/** 蜜罐封禁清单与汇总；仅面向已鉴权管理端。 */
adminHoneypotRouter.get('/', (req, res) => {
  try {
    const parsed = honeypotListQuerySchema.parse(req.query ?? {});
    const nowMs = Date.now();
    const result = db.listHoneypotBans({
      scope: parsed.scope,
      search: parsed.search,
      nowMs,
      limit: parsed.limit,
      offset: parsed.offset,
    });
    const items = result.items.map((row) => ({
      ipKey: row.ip_key,
      ipAddress: row.ip_address,
      bannedUntil: row.banned_until,
      bannedAt: row.banned_at,
      updatedAt: row.updated_at,
      reason: row.reason,
      triggerPath: row.trigger_path,
      userAgent: row.user_agent,
      triggerCount: row.trigger_count,
      permanent: row.permanent === 1,
      active: row.permanent === 1 || (row.banned_until ?? 0) >= nowMs,
    }));
    return res.json({
      success: true,
      items,
      total: result.total,
      summary: result.summary,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ success: false, message: err.issues[0]?.message ?? '查询参数无效' });
    }
    logger.error({ err: err instanceof Error ? err.message : String(err) }, 'list honeypot bans failed');
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 解除指定蜜罐封禁；同时清除本进程缓存并写入安全审计事件。 */
adminHoneypotRouter.delete('/:ipKey', async (req, res) => {
  try {
    const parsedKey = ipKeyParamSchema.safeParse(req.params.ipKey);
    if (!parsedKey.success) {
      return res.status(400).json({ success: false, message: '无效的封禁键' });
    }
    const ipKey = parsedKey.data.toLowerCase();
    const existing = await db.getHoneypotBan(ipKey);
    const deleted = await honeypotManager.unbanByKey(ipKey);

    if (deleted) {
      try {
        await db.recordSecurityEvent({
          eventType: 'honeypot_unban',
          severity: 'warning',
          requestId: randomUUID(),
          ipAddress: getClientIp(req),
          userAgent: String(req.headers['user-agent'] ?? '').slice(0, 300),
          method: 'DELETE',
          route: `/honeypot/${ipKey.slice(0, 12)}`,
          statusCode: 200,
          targetType: 'honeypot',
          targetId: ipKey.slice(0, 12),
          metadata: {
            unbannedIp: existing?.ip_address ?? null,
            previousPermanent: existing?.permanent === 1,
            previousTriggerCount: existing?.trigger_count ?? null,
          },
        });
      } catch (auditErr) {
        logger.error(
          { err: auditErr instanceof Error ? auditErr.message : String(auditErr) },
          'honeypot unban audit write failed'
        );
      }
    }

    return res.json({ success: true, deleted });
  } catch (err) {
    logger.error({ err: err instanceof Error ? err.message : String(err) }, 'unban honeypot failed');
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});
