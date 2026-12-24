import { randomUUID, timingSafeEqual } from 'node:crypto';
import { Router, type Request, type Response, type NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { z, ZodError } from 'zod';
import { config } from '../config.js';
import { db } from '../db.js';
import { getClientIp } from '../utils/clientIp.js';
import { logger } from '../logger.js';
import { appendSecurityReanchorAudit } from '../utils/auditTrail.js';
import { createAbuseLimitMiddleware } from '../utils/abuseLimiter.js';
import { adminSecurityAuditMiddleware } from '../utils/securityAudit.js';
import { reanalyzeDossierData } from '../services/analyzeService.js';
import { dossierRowToFullDossierData } from '../services/dossierPayload.js';
import { adminDictRouter } from './admin/adminDict.js';
import { adminLineageRouter } from './admin/adminLineage.js';
import { adminAiHubRouter } from './admin/adminAiHub.js';
import { adminSystemMonitoringRouter } from './admin/adminSystemMonitoring.js';
import { adminBanksRouter } from './admin/adminBanks.js';
import { adminEchoesRouter, adminMailboxRouter } from './admin/adminContent.js';
import { adminInterrogationRouter } from './admin/adminInterrogation.js';
import { adminLlmLogsRouter } from './admin/adminLlmLogs.js';
import { adminHoneypotRouter } from './admin/adminHoneypot.js';
import { adminGamesRouter } from './admin/adminGames.js';

export const adminRouter = Router();
adminRouter.use(adminSecurityAuditMiddleware);

/** 登录探针保持严格限流，业务接口使用独立额度，避免正常管理操作被误伤。 */
const adminLoginLimiter = createAbuseLimitMiddleware({
  scope: 'admin-verify',
  windowMs: 60 * 1000,
  maxAttempts: config.nodeEnv === 'test' ? 1000 : 10,
  resolveIdentity: (req) => ({ type: 'ip', value: getClientIp(req) }),
  message: '尝试过于频繁，请稍后再试。',
});

const adminActionLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: config.nodeEnv === 'production' ? 300 : 2000,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => getClientIp(req),
  message: { success: false, message: '尝试过于频繁，请稍后再试。' },
});

/** Admin auth via x-admin-token header (compared with constant-time check). */
function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = req.headers['x-admin-token'];
  if (typeof token !== 'string' || token.length === 0) {
    res.status(401).json({ success: false, message: 'admin token required' });
    return;
  }
  const expected = config.adminToken;
  if (!safeCompareTokens(token, expected)) {
    res.status(403).json({ success: false, message: 'invalid admin token' });
    return;
  }
  next();
}

function safeCompareTokens(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/** 口令校验探针：仅验证 x-admin-token 是否有效，供管理端登录页使用。 */
adminRouter.post('/verify', adminLoginLimiter, requireAdmin, (_req, res) => {
  res.json({
    success: true,
    message: 'admin token valid',
    env: process.env.NODE_ENV || 'development',
  });
});

// 全局强制兜底拦截：所有后续 /api/admin/* 业务路由均必须具备有效管理员口令（Fail-Closed 防御深度）
adminRouter.use(requireAdmin);

// 动态数据字典与有限状态机
adminRouter.use('/dict', adminActionLimiter, requireAdmin, adminDictRouter);
// 账号血缘、跨世代族谱与风控
adminRouter.use('/users/lineage', adminActionLimiter, requireAdmin, adminLineageRouter);
// AI 智能体与提示词中台
adminRouter.use('/ai', adminActionLimiter, requireAdmin, adminAiHubRouter);
// 服务器资源、内存与运行环境监控
adminRouter.use('/system', adminActionLimiter, requireAdmin, adminSystemMonitoringRouter);
// 题库管理与审核
adminRouter.use('/banks', adminActionLimiter, requireAdmin, adminBanksRouter);
// 回响心声审核
adminRouter.use('/echoes', adminActionLimiter, requireAdmin, adminEchoesRouter);
// 暗室信箱管理
adminRouter.use('/mailbox', adminActionLimiter, requireAdmin, adminMailboxRouter);
// 审讯室配置与会话用量
adminRouter.use('/interrogation', adminActionLimiter, requireAdmin, adminInterrogationRouter);
// LLM 调用、重试、降级与报错日志（仅排障元数据）
adminRouter.use('/llm-logs', adminActionLimiter, requireAdmin, adminLlmLogsRouter);
// 蜜罐封禁清单与手工解封管控
adminRouter.use('/honeypot', adminActionLimiter, requireAdmin, adminHoneypotRouter);
// 互动小游戏记录与倾向统计
adminRouter.use('/games', adminActionLimiter, requireAdmin, adminGamesRouter);

const dossierListQuerySchema = z.object({
  search: z.string().max(100).optional().default(''),
  depth: z.enum(['light', 'medium', 'deep', 'all']).optional().default('all'),
  credibility: z.enum(['high', 'medium', 'low', 'all']).optional().default('all'),
  status: z.enum(['pending', 'approved', 'flagged', 'all']).optional().default('all'),
  sort: z.enum(['submitTime', 'credibilityScore', 'durationSeconds']).optional().default('submitTime'),
  order: z.enum(['asc', 'desc']).optional().default('desc'),
  limit: z.coerce.number().int().min(1).max(200).optional().default(50),
  offset: z.coerce.number().int().min(0).optional().default(0),
}).strict();

const userListQuerySchema = z.object({
  search: z.string().max(100).optional().default(''),
  hasDossier: z.enum(['all', 'yes', 'no']).optional().default('all'),
  status: z.enum(['all', 'active', 'deleted']).optional().default('all'),
  sort: z.enum(['createdAt', 'lastLoginAt', 'dossierCount', 'userBankCount', 'taskCount', 'echoCount']).optional().default('createdAt'),
  order: z.enum(['asc', 'desc']).optional().default('desc'),
  limit: z.coerce.number().int().min(1).max(200).optional().default(50),
  offset: z.coerce.number().int().min(0).optional().default(0),
}).strict();

const dossierPatchSchema = z.object({
  auditStatus: z.enum(['pending', 'approved', 'flagged']).optional(),
  adminNotes: z.string().max(2000).optional(),
}).strict().refine(
  (d) => d.auditStatus !== undefined || d.adminNotes !== undefined,
  { message: '至少提供一个更新字段（auditStatus / adminNotes）' }
);

const batchDeleteSchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(200),
}).strict();

const promptTemplateCreateSchema = z.object({
  name: z.string().trim().min(1, '模板名称不能为空').max(80),
  description: z.string().trim().max(300).optional().default(''),
  content: z.string().trim().min(100, '提示词至少需要 100 个字符').max(30_000),
  categories: z.array(z.string()).optional().default([]),
  activate: z.boolean().optional().default(false),
}).strict();

const promptTemplatePatchSchema = z.object({
  name: z.string().trim().min(1, '模板名称不能为空').max(80).optional(),
  description: z.string().trim().max(300).optional(),
  content: z.string().trim().min(100, '提示词至少需要 100 个字符').max(30_000).optional(),
  categories: z.array(z.string()).optional(),
  /** 正文变更会落成不可变版本，此处填写本次版本摘要（可选）。 */
  changeSummary: z.string().trim().max(200).optional(),
}).strict().refine(
  (value) => Object.keys(value).some((key) => key !== 'changeSummary'),
  { message: '至少提供一个要更新的字段' }
);

const PROMPT_CATEGORY_LABELS: Record<string, string> = {
  all: '通用全部',
  scenario: '情境切片',
  direct: '真实自白',
  preference: '权责谱系',
  scientific: '心相镜像',
};

const taskListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional().default(50),
  offset: z.coerce.number().int().min(0).optional().default(0),
  status: z.enum(['all', 'accepted', 'completed', 'abandoned']).optional(),
  category: z.string().max(50).optional(),
}).strict();

const adminSpecialEvaluationQuerySchema = z.object({
  taskType: z.string().max(50).optional().default('price_tag'),
  search: z.string().max(100).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  sort: z.enum(['price', 'createdAt', 'updatedAt']).optional().default('price'),
  order: z.enum(['asc', 'desc']).optional().default('desc'),
  limit: z.coerce.number().int().min(1).max(200).optional().default(50),
  offset: z.coerce.number().int().min(0).optional().default(0),
}).strict();

const securityEventQuerySchema = z.object({
  eventType: z.string().trim().min(1).max(100).optional(),
  severity: z.enum(['info', 'warning', 'critical']).optional(),
  ip: z.string().trim().min(1).max(64).optional(),
  excludeIps: z.string().trim().max(2000).optional(),
  search: z.string().trim().max(120).optional(),
  hours: z.enum(['24', '168', '720', 'all']).optional().default('all'),
  limit: z.coerce.number().int().min(1).max(200).optional().default(50),
  offset: z.coerce.number().int().min(0).optional().default(0),
}).strict();

function sendZodError(err: unknown, res: Response): boolean {
  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    res.status(400).json({
      success: false,
      message: firstIssue?.message ?? '入参校验失败',
      zodErrors: err.issues,
    });
    return true;
  }
  return false;
}

const overviewQuerySchema = z.object({
  range: z.enum(['today', 'yesterday', 'week', 'month', 'quarter', 'year', 'custom']).optional().default('today'),
  customDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式必须为 YYYY-MM-DD').optional(),
}).strict();

// 总览由十余条 date(created_at) 聚合查询组成，冷跑一次 ~700ms；管理端刷新频繁，
// 30 秒内存缓存即可显著降低 CPU，同时允许运营看到近实时数据。test 环境必须旁路，
// 否则连续请求不同 range 的用例会互相串缓存。
type AdminOverviewPayload = Awaited<ReturnType<typeof db.getAdminOverview>>;
const overviewCache = new Map<string, { value: AdminOverviewPayload; timestamp: number }>();
const OVERVIEW_CACHE_TTL_MS = 30 * 1000;
const OVERVIEW_CACHE_MAX_ENTRIES = 32;

/** 管理后台总览（今日/累计指标 + 近 7 天趋势 + 最近提交）。 */
adminRouter.get('/overview', adminActionLimiter, requireAdmin, async (req, res) => {
  try {
    const parsed = overviewQuerySchema.parse(req.query ?? {});
    const cacheKey = `${parsed.range}|${parsed.customDate ?? ''}`;
    const now = Date.now();
    const cached = config.nodeEnv !== 'test' ? overviewCache.get(cacheKey) : undefined;
    if (cached && now - cached.timestamp < OVERVIEW_CACHE_TTL_MS) {
      res.json({ success: true, overview: cached.value });
      return;
    }

    const overview = await db.getAdminOverview(parsed.range, parsed.customDate);
    if (config.nodeEnv !== 'test') {
      if (overviewCache.size >= OVERVIEW_CACHE_MAX_ENTRIES) overviewCache.clear();
      overviewCache.set(cacheKey, { value: overview, timestamp: Date.now() });
    }
    res.json({ success: true, overview });
  } catch (err) {
    if (sendZodError(err, res)) return;
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 获取待审核红点与角标数量（题库待审核 + 回响待审核）。 */
adminRouter.get('/pending-counts', adminActionLimiter, requireAdmin, async (_req, res) => {
  try {
    const pendingCounts = await db.getPendingAuditCounts();
    const mailbox = db.mailbox.countPending();
    let llmErrors24h = 0;
    try {
      llmErrors24h = db.llmLogs.countErrorsSince(Date.now() - 24 * 60 * 60 * 1000);
    } catch {
      llmErrors24h = 0;
    }
    res.json({
      success: true,
      pendingCounts: { ...pendingCounts, mailbox, llmErrors24h },
    });
  } catch {
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 报告提示词模板列表；只返回模板内容，不返回任何 LLM 密钥或供应商配置。 */
adminRouter.get('/prompt-templates', adminActionLimiter, requireAdmin, async (_req, res) => {
  try {
    const items = await db.listPromptTemplates('agent_dossier_analyst');
    res.json({ success: true, items, activeId: items.find((item) => item.isActive)?.id ?? null });
  } catch {
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

adminRouter.post('/prompt-templates', adminActionLimiter, requireAdmin, async (req, res) => {
  try {
    const parsed = promptTemplateCreateSchema.parse(req.body ?? {});
    if (parsed.activate && parsed.categories.length === 0) {
      return res.status(409).json({ success: false, message: '未绑定分类的模板不能启用，请先选择至少一个应用分类。' });
    }
    let template = await db.createPromptTemplate(parsed);
    if (parsed.activate) {
      template = (await db.activatePromptTemplate(template.id)) ?? template;
    }
    res.status(201).json({ success: true, template });
  } catch (err) {
    if (sendZodError(err, res)) return;
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

adminRouter.patch('/prompt-templates/:id', adminActionLimiter, requireAdmin, async (req, res) => {
  try {
    const parsed = promptTemplatePatchSchema.parse(req.body ?? {});
    const id = String(req.params.id);
    const existing = await db.getPromptTemplateById(id);
    if (!existing) return res.status(404).json({ success: false, message: '提示词模板不存在' });

    const { content, changeSummary, ...metadata } = parsed;

    // 正文变更必须落成不可变版本：只更新 content 会让 active_version_id 指向旧快照，
    // 导致版本列表/回滚/审计链与实际内容不一致。
    if (content !== undefined) {
      await db.prompts.createPromptVersion(id, {
        systemPrompt: content,
        changeSummary: changeSummary || '通过管理后台编辑提示词',
      });
    }

    // 生效中的模板不允许直接占用其他生效模板已覆盖的分类，避免静默重叠
    if (existing.isActive && parsed.categories !== undefined) {
      if (parsed.categories.length === 0) {
        return res.status(409).json({ success: false, message: '生效中的模板必须至少绑定一个分类，不能清空为未绑定状态。' });
      }
      const conflicts = await db.getPromptCategoryConflicts(id, parsed.categories);
      if (conflicts.length > 0) {
        const detail = conflicts
          .map((c) => `「${PROMPT_CATEGORY_LABELS[c.category] ?? c.category}」已由生效模板「${c.conflictingTemplateName}」覆盖`)
          .join('、');
        return res.status(409).json({
          success: false,
          message: `保存失败：${detail}。请先调整该分类在其他生效模板上的绑定。`,
        });
      }
    }

    const template =
      Object.keys(metadata).length > 0
        ? await db.updatePromptTemplate(id, metadata)
        : await db.getPromptTemplateById(id);
    if (!template) return res.status(404).json({ success: false, message: '提示词模板不存在' });
    return res.json({ success: true, template });
  } catch (err) {
    if (sendZodError(err, res)) return;
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

adminRouter.post('/prompt-templates/:id/activate', adminActionLimiter, requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id);
    const existing = await db.getPromptTemplateById(id);
    if (!existing) return res.status(404).json({ success: false, message: '提示词模板不存在' });
    if (existing.categories.length === 0) {
      return res.status(409).json({ success: false, message: '未绑定分类的模板不能启用，请先选择至少一个应用分类。' });
    }
    const template = await db.activatePromptTemplate(id);
    if (!template) return res.status(404).json({ success: false, message: '提示词模板不存在' });
    return res.json({ success: true, template });
  } catch {
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

adminRouter.delete('/prompt-templates/:id', adminActionLimiter, requireAdmin, async (req, res) => {
  try {
    const result = await db.deletePromptTemplate(String(req.params.id));
    if (result === 'not_found') return res.status(404).json({ success: false, message: '提示词模板不存在' });
    if (result === 'active') return res.status(409).json({ success: false, message: '当前生效模板不能删除，请先切换模板' });
    if (result === 'builtin') return res.status(409).json({ success: false, message: '内置模板不能删除' });
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 管理后台用户管理列表（支持未填卷/已填卷过滤、多维贡献统计）。 */
adminRouter.get('/users', adminActionLimiter, requireAdmin, async (req, res) => {
  try {
    const parsed = userListQuerySchema.parse(req.query ?? {});
    const result = await db.listAdminUsers(parsed);
    res.json({ success: true, ...result });
  } catch (err) {
    if (sendZodError(err, res)) return;
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 用户完整详情画像（名下卷宗、设备、自建题库、任务与回响）。 */
adminRouter.get('/users/:id', adminActionLimiter, requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id);
    const details = await db.getAdminUserDetails(id);
    if (!details) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }
    return res.json({ success: true, details });
  } catch {
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 软删除/注销用户。 */
adminRouter.delete('/users/:id', adminActionLimiter, requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id);
    const ok = await db.deleteAdminUser(id);
    return res.json({ success: true, deleted: ok });
  } catch {
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 管理后台卷宗列表（搜索/筛选/排序/分页）。 */
adminRouter.get('/dossiers', adminActionLimiter, requireAdmin, async (req, res) => {
  try {
    const parsed = dossierListQuerySchema.parse(req.query ?? {});
    const result = await db.listAdminDossiers(parsed);
    res.json({ success: true, ...result });
  } catch (err) {
    if (sendZodError(err, res)) return;
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 批量物理删除卷宗。 */
adminRouter.delete('/dossiers', adminActionLimiter, requireAdmin, async (req, res) => {
  try {
    const parsed = batchDeleteSchema.parse(req.body ?? {});
    const deleted = await db.batchDeleteDossiers(parsed.ids);
    res.json({ success: true, deleted });
  } catch (err) {
    if (sendZodError(err, res)) return;
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 单个卷宗详情（含解密自白与诊断）。 */
adminRouter.get('/dossiers/:id', adminActionLimiter, requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id);
    const dossier = await db.getAdminDossierById(id);
    if (!dossier) {
      return res.status(404).json({ success: false, message: '卷宗不存在' });
    }
    return res.json({ success: true, dossier });
  } catch (err) {
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 更新卷宗审核状态/管理员备注。 */
adminRouter.patch('/dossiers/:id', adminActionLimiter, requireAdmin, async (req, res) => {
  try {
    const parsed = dossierPatchSchema.parse(req.body ?? {});
    const id = String(req.params.id);
    const ok = await db.updateDossierAdmin(id, parsed);
    if (!ok) {
      return res.status(404).json({ success: false, message: '卷宗不存在' });
    }
    const dossier = await db.getAdminDossierById(id);
    return res.json({ success: true, dossier });
  } catch (err) {
    if (sendZodError(err, res)) return;
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 物理删除单个卷宗。 */
adminRouter.delete('/dossiers/:id', adminActionLimiter, requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id);
    const ok = await db.deleteDossierById(id);
    if (!ok) {
      return res.status(404).json({ success: false, message: '卷宗不存在' });
    }
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 重新评估单个卷宗（重跑 LLM 并覆盖诊断结果，不新增记录）。 */
adminRouter.post('/dossiers/:id/reanalyze', adminActionLimiter, requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id);
    const row = await db.getDossierRowById(id);
    if (!row) {
      return res.status(404).json({ success: false, message: '卷宗不存在' });
    }
    const result = await reanalyzeDossierData(dossierRowToFullDossierData(row), {
      dossierId: row.id,
      userId: row.userId ?? null,
      deviceId: row.deviceId ?? null,
    });
    await db.updateDossierDiagnostic(row.id, result.data);
    return res.json({ success: true, data: result.data, isFallback: result.isFallback, error: result.error });
  } catch (err) {
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 管理后台遥测（题库聚合 + 高频犹豫题 + 时段分布）。 */
adminRouter.get('/telemetry', adminActionLimiter, requireAdmin, async (req, res) => {
  try {
    const parsed = overviewQuerySchema.parse(req.query ?? {});
    const telemetry = await db.getAdminTelemetry(parsed.range, parsed.customDate);
    res.json({ success: true, telemetry });
  } catch (err) {
    if (sendZodError(err, res)) return;
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

adminRouter.get('/stats', adminActionLimiter, requireAdmin, async (_req, res) => {
  try {
    const stats = await db.getOccupationStats();
    res.json({ success: true, stats });
  } catch (err) {
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

adminRouter.get('/error-logs', adminActionLimiter, requireAdmin, async (req, res) => {
  try {
    // 非法 / 负数 / 非整数的 limit 一律回退默认 100，防止 NaN 或越界值进入 SQL
    const rawLimit = Number(req.query.limit ?? 100);
    const limit = Number.isFinite(rawLimit) && Number.isInteger(rawLimit) && rawLimit >= 1
      ? Math.min(rawLimit, 500)
      : 100;
    const logs = await db.getErrorLogs(limit);
    res.json({ success: true, count: logs.length, logs });
  } catch (err) {
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 管理端安全事件；仅返回审计元数据、排名统计及当前保留区间的哈希链校验结果（不动底层链条）。 */
adminRouter.get('/security-events', adminActionLimiter, requireAdmin, async (req, res) => {
  try {
    const parsed = securityEventQuerySchema.parse(req.query ?? {});
    const excludeIps = parsed.excludeIps
      ? [...new Set(parsed.excludeIps.split(',').map((item) => item.trim()).filter(Boolean))].slice(0, 50)
      : undefined;
    const sinceMs = parsed.hours === 'all' ? undefined : Date.now() - Number(parsed.hours) * 60 * 60 * 1000;
    const result = await db.listSecurityEvents({
      eventType: parsed.eventType,
      severity: parsed.severity,
      ip: parsed.ip,
      excludeIps,
      search: parsed.search,
      sinceMs,
      limit: parsed.limit,
      offset: parsed.offset,
    });
    const events = result.items.map((row) => {
      let metadata: Record<string, unknown> = {};
      try {
        metadata = JSON.parse(row.metadata_json) as Record<string, unknown>;
      } catch {
        metadata = { invalid: true };
      }
      return {
        sequence: row.sequence,
        id: row.id,
        eventType: row.event_type,
        severity: row.severity,
        requestId: row.request_id,
        ipAddress: row.ip_address,
        userAgent: row.user_agent,
        method: row.method,
        route: row.route,
        statusCode: row.status_code,
        targetType: row.target_type,
        targetId: row.target_id,
        responseBytes: row.response_bytes,
        metadata,
        createdAt: row.created_at,
      };
    });
    return res.json({
      success: true,
      events,
      total: result.total,
      chainValid: result.chainValid,
      currentIp: getClientIp(req),
      summary: result.summary,
    });
  } catch (err) {
    if (sendZodError(err, res)) return;
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/**
 * 重新锚定安全事件链边界签名（运维操作，不可逆）。
 * 不做二次确认，但完整留痕：操作前后的链边界快照会写入链内审计事件、
 * append-only 审计文件（server/data/audit/security-reanchor.jsonl）与结构化日志，
 * 事后可回溯是谁在何时、从哪个 IP、把哪条链从什么状态重锚定成了什么状态。
 */
adminRouter.post('/security-events/reanchor', adminActionLimiter, requireAdmin, async (req, res) => {
  const startedAtMs = Date.now();
  try {
    const before = await db.getSecurityEventChainSnapshot();
    const chainValid = await db.reanchorSecurityEventChain();
    const reanchored = await db.getSecurityEventChainSnapshot();
    const requestId = randomUUID();
    const ipAddress = getClientIp(req);
    const userAgent = String(req.headers['user-agent'] ?? '').slice(0, 300);
    const durationMs = Math.max(0, Date.now() - startedAtMs);

    let auditEventId: string | null = null;
    try {
      const auditEvent = await db.recordSecurityEvent({
        eventType: 'security_chain_reanchor',
        severity: chainValid ? 'warning' : 'critical',
        requestId,
        ipAddress,
        userAgent,
        method: 'POST',
        route: '/security-events/reanchor',
        statusCode: 200,
        targetType: 'security_events',
        metadata: {
          result: chainValid ? 'success' : 'verification_failed',
          beforeEventCount: before.eventCount,
          beforeLastEventHash: before.lastEventHash,
          beforeBoundaryStateHash: before.boundaryStateHash,
          beforeChainValid: before.chainValid,
          afterEventCount: reanchored.eventCount,
          afterLastEventHash: reanchored.lastEventHash,
          afterChainValid: reanchored.chainValid,
          durationMs,
        },
      });
      auditEventId = auditEvent.id;
    } catch (auditError) {
      logger.error(
        { err: auditError instanceof Error ? auditError.message : String(auditError), requestId },
        'security reanchor audit event write failed'
      );
    }

    const finalSnapshot = await db.getSecurityEventChainSnapshot();
    const auditFile = await appendSecurityReanchorAudit({
      requestId,
      ipAddress,
      userAgent,
      result: chainValid ? 'success' : 'verification_failed',
      durationMs,
      before,
      after: reanchored,
      auditEventId,
      finalEventCount: finalSnapshot.eventCount,
    });

    logger.warn(
      {
        requestId,
        ipAddress,
        userAgent,
        result: chainValid ? 'success' : 'verification_failed',
        before,
        after: reanchored,
        auditEventId,
        auditFile,
        durationMs,
      },
      'security event chain reanchored'
    );

    return res.json({
      success: true,
      chainValid: finalSnapshot.chainValid,
      audit: {
        requestId,
        auditEventId,
        auditFile,
        before,
        after: reanchored,
        final: finalSnapshot,
        durationMs,
      },
    });
  } catch (err) {
    logger.error(
      { err: err instanceof Error ? err.message : String(err) },
      'security event chain reanchor failed'
    );
    return res.status(500).json({ success: false, message: '重新锚定审计链失败' });
  }
});

adminRouter.get('/tasks', adminActionLimiter, requireAdmin, async (req, res) => {
  try {
    const parsed = taskListQuerySchema.parse(req.query ?? {});
    const result = await db.listAdminTasks(parsed);
    res.json({ success: true, ...result });
  } catch (err) {
    console.error('[admin/tasks error]:', err);
    if (sendZodError(err, res)) return;
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 管理后台：全网特殊自评任务列表与天梯排位 */
adminRouter.get('/tasks/special-evaluations', adminActionLimiter, requireAdmin, async (req, res) => {
  try {
    const parsed = adminSpecialEvaluationQuerySchema.parse(req.query ?? {});
    const result = await db.listAdminSpecialEvaluations(parsed);
    res.json({ success: true, ...result });
  } catch (err) {
    if (sendZodError(err, res)) return;
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

