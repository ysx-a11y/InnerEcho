import { Router, type Response } from 'express';
import { z, ZodError } from 'zod';
import { db } from '../../db.js';

export const adminEchoesRouter = Router();
export const adminMailboxRouter = Router();

function sendZodError(err: unknown, res: Response): boolean {
  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      message: err.issues[0]?.message ?? '请求参数不合法',
    });
    return true;
  }
  return false;
}

const adminEchoQuerySchema = z.object({
  status: z.enum(['pending', 'approved', 'rejected', 'flagged', 'all']).optional().default('all'),
  tag: z.string().max(30).optional().default('all'),
  search: z.string().max(100).optional().default(''),
  limit: z.coerce.number().int().min(1).max(200).optional().default(50),
  offset: z.coerce.number().int().min(0).optional().default(0),
}).strict();

const adminEchoPatchSchema = z.object({
  auditStatus: z.enum(['pending', 'approved', 'rejected', 'flagged']),
  adminNotes: z.string().max(1000).optional(),
  remark: z.string().max(500).optional(),
}).strict();

/** 管理后台：回响心声列表。 */
adminEchoesRouter.get('/', async (req, res) => {
  try {
    const parsed = adminEchoQuerySchema.parse(req.query ?? {});
    const result = await db.listAdminEchoes(parsed);
    return res.json({ success: true, ...result });
  } catch (err) {
    if (sendZodError(err, res)) return;
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 管理后台：更新回响心声审核状态（通过/驳回/下架）并记录审核批注。 */
adminEchoesRouter.patch('/:id', async (req, res) => {
  try {
    const id = String(req.params.id);
    const parsed = adminEchoPatchSchema.parse(req.body ?? {});
    await db.updateAdminEchoStatus(id, parsed.auditStatus, {
      adminNotes: parsed.adminNotes,
      remark: parsed.remark,
    });
    return res.json({ success: true, message: `回响状态已更新为 ${parsed.auditStatus}` });
  } catch (err) {
    if (sendZodError(err, res)) return;
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 管理后台：删除单个回响心声。 */
adminEchoesRouter.delete('/:id', async (req, res) => {
  try {
    const id = String(req.params.id);
    await db.batchDeleteEchoes([id]);
    return res.json({ success: true, message: '回响心声已删除' });
  } catch {
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 管理后台：获取暗室信箱列表（支持分页、未读/已读/已回复筛选）。 */
adminMailboxRouter.get('/', async (req, res) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const pageSize = Math.min(200, Math.max(1, parseInt(String(req.query.pageSize || '50'), 10) || 50));
    const status = (req.query.status as 'all' | 'pending' | 'read' | 'replied') || 'all';

    const result = db.mailbox.listMessagesForAdmin({ page, pageSize, status });
    return res.json({ success: true, ...result });
  } catch {
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 管理后台：回复暗室信箱。 */
adminMailboxRouter.post('/:id/reply', async (req, res) => {
  try {
    const id = String(req.params.id);
    const replyContent = String(req.body.replyContent || '').trim();
    if (!replyContent) {
      return res.status(400).json({ success: false, message: '回复内容不能为空' });
    }
    const success = db.mailbox.replyMessage(id, replyContent);
    if (!success) {
      return res.status(404).json({ success: false, message: '密信不存在或已被删除' });
    }
    return res.json({ success: true, message: '私密回信已发送，仅对方可见' });
  } catch {
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 管理后台：单封暗室密信标为已读/未读。 */
adminMailboxRouter.post('/:id/read', async (req, res) => {
  try {
    const id = String(req.params.id);
    const rawIsRead = req.body?.isRead;
    // 严格布尔：JSON 里的字符串 "false" 不能被 Boolean() 转成 true。
    const isRead = rawIsRead === undefined ? true : rawIsRead === true || rawIsRead === 'true';
    const success = db.mailbox.markAdminRead(id, isRead);
    if (!success) {
      return res.status(404).json({ success: false, message: '密信不存在或已被删除' });
    }
    return res.json({
      success: true,
      message: isRead ? '已标记为已读' : '已恢复为未读待处理',
    });
  } catch {
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 管理后台：批量标记暗室密信为已读。 */
adminMailboxRouter.post('/read-batch', async (req, res) => {
  try {
    const ids = Array.isArray(req.body?.ids)
      ? req.body.ids.filter((item: unknown): item is string => typeof item === 'string' && item.trim() !== '')
      : undefined;
    const updatedCount = db.mailbox.markBatchAdminRead(ids);
    return res.json({
      success: true,
      updatedCount,
      message: `已将 ${updatedCount} 封密信标记为已读`,
    });
  } catch {
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 管理后台：删除暗室信箱投递。 */
adminMailboxRouter.delete('/:id', async (req, res) => {
  try {
    const id = String(req.params.id);
    const success = db.mailbox.deleteMessage(id);
    if (!success) {
      return res.status(404).json({ success: false, message: '密信不存在' });
    }
    return res.json({ success: true, message: '密信已删除' });
  } catch {
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 管理后台：获取待回复密信数量。 */
adminMailboxRouter.get('/pending-count', async (_req, res) => {
  try {
    const count = db.mailbox.countPending();
    return res.json({ success: true, count });
  } catch {
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});
