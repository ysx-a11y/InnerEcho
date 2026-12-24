import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db.js';
import { getClientIp } from '../../utils/clientIp.js';
import { logger } from '../../logger.js';

export const adminInterrogationRouter = Router();

/* ==========================================================================
 * 审讯室：额度配置、会话列表与单场对话/总结查阅（查阅必留审计日志）
 * ======================================================================== */

const interrogationConfigSchema = z
  .object({
    maxTurns: z.number().int().min(1).max(20).optional(),
    maxInputTokens: z.number().int().min(64).max(8000).optional(),
    maxOutputTokens: z.number().int().min(32).max(2000).optional(),
    /** 传空串表示恢复默认提示词。 */
    interrogatorPrompt: z.string().max(4000).optional(),
    summaryPrompt: z.string().max(1600).optional(),
  })
  .strict();

const sessionIdParamSchema = z.string().trim().min(1).max(100);

/** 管理后台：读取审讯室额度与提示词。 */
adminInterrogationRouter.get('/config', (_req, res) => {
  try {
    return res.json({ success: true, config: db.interrogation.getConfig() });
  } catch {
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 管理后台：调整额度或提示词，改动立即对下一次对话生效。 */
adminInterrogationRouter.put('/config', async (req, res) => {
  try {
    const parsed = interrogationConfigSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: parsed.error.issues[0]?.message ?? '参数不合法',
      });
    }
    if (Object.keys(parsed.data).length === 0) {
      return res.status(400).json({ success: false, message: '至少提供一个需要调整的参数' });
    }
    const config = db.interrogation.updateConfig(parsed.data);

    // 双向同步：将审讯室配置同步至 AI 智能体中台当前生效的提示词模板。
    const promptSyncs = [
      { key: 'interrogatorPrompt', agentId: 'agent_interrogator' },
      { key: 'summaryPrompt', agentId: 'agent_interrogation_recorder' },
    ] as const;
    for (const { key, agentId } of promptSyncs) {
      const value = parsed.data[key];
      if (typeof value !== 'string' || value.trim() === '') continue;
      const active = await db.prompts.getActivePromptTemplate('all', agentId);
      if (!active) continue;
      await db.prompts.createPromptVersion(active.id, {
        systemPrompt: value.trim(),
        changeSummary: '通过审讯室配置同步提示词',
      });
    }

    return res.json({ success: true, config });
  } catch {
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 管理后台：最近审讯会话列表（轻量摘要，详情按需拉取并审计）。 */
adminInterrogationRouter.get('/sessions', (req, res) => {
  try {
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '50'), 10) || 50));
    const items = db.interrogation.listRecentSessions(limit).map((row) => ({
      id: row.id,
      userId: row.user_id,
      email: row.email,
      status: row.status,
      turnCount: row.turn_count,
      hasSummary: Boolean(row.summary && row.summary.trim()),
      summaryGeneratedAt: row.summary_generated_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
    return res.json({ success: true, items });
  } catch {
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/**
 * 管理后台：读取单场审讯完整对话与 AI 总结。
 * 每次查阅均写入安全审计链（eventType: interrogation_transcript_read）。
 */
adminInterrogationRouter.get('/sessions/:sessionId', async (req, res) => {
  try {
    const parsedId = sessionIdParamSchema.safeParse(req.params.sessionId);
    if (!parsedId.success) {
      return res.status(400).json({ success: false, message: '无效的会话 ID' });
    }
    const details = db.interrogation.getSessionDetailsForAdmin(parsedId.data);
    if (!details) {
      return res.status(404).json({ success: false, message: '审讯会话不存在' });
    }

    try {
      await db.recordSecurityEvent({
        eventType: 'interrogation_transcript_read',
        severity: 'warning',
        requestId: randomUUID(),
        ipAddress: getClientIp(req),
        userAgent: String(req.headers['user-agent'] ?? '').slice(0, 300),
        method: 'GET',
        route: `/interrogation/sessions/${details.session.id}`,
        statusCode: 200,
        targetType: 'interrogation_session',
        targetId: details.session.id,
        metadata: {
          targetUserId: details.session.user_id,
          turnCount: details.session.turn_count,
          messageCount: details.messages.length,
        },
      });
    } catch (auditErr) {
      logger.error(
        { err: auditErr instanceof Error ? auditErr.message : String(auditErr) },
        'interrogation transcript audit write failed'
      );
    }

    return res.json({
      success: true,
      session: {
        id: details.session.id,
        userId: details.session.user_id,
        email: details.email,
        status: details.session.status,
        turnCount: details.session.turn_count,
        summary: details.session.summary,
        summaryGeneratedAt: details.session.summary_generated_at,
        createdAt: details.session.created_at,
        updatedAt: details.session.updated_at,
      },
      messages: details.messages.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        createdAt: m.created_at,
      })),
    });
  } catch (err) {
    logger.error({ err: err instanceof Error ? err.message : String(err) }, 'read interrogation session failed');
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});
