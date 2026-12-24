import { Router, type Response } from 'express';
import { ZodError } from 'zod';
import { db } from '../../db.js';
import { createBankSchema, updateBankSchema, adminBankListQuerySchema } from '../../schemas.js';

export const adminBanksRouter = Router();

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

/** 管理后台：题库列表（含统计与多维度筛选）。 */
adminBanksRouter.get('/', async (req, res) => {
  try {
    const parsed = adminBankListQuerySchema.parse(req.query ?? {});
    const result = await db.listAdminBanks(parsed);
    res.json({ success: true, ...result });
  } catch (err) {
    if (sendZodError(err, res)) return;
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 管理后台：单个题库详情（含完整题目列表）。 */
adminBanksRouter.get('/:id', async (req, res) => {
  try {
    const id = String(req.params.id);
    const bank = await db.getAdminBankById(id);
    if (!bank) {
      return res.status(404).json({ success: false, message: '题库不存在' });
    }
    return res.json({ success: true, bank });
  } catch {
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 管理后台：创建新题库。 */
adminBanksRouter.post('/', async (req, res) => {
  try {
    const parsed = createBankSchema.parse(req.body ?? {});
    const bank = await db.createAdminBank({
      ...parsed,
      userId: 'system_admin',
    });
    res.status(201).json({ success: true, bank });
  } catch (err) {
    if (sendZodError(err, res)) return;
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 管理后台：更新题库属性及题目列表。 */
adminBanksRouter.patch('/:id', async (req, res) => {
  try {
    const parsed = updateBankSchema.parse(req.body ?? {});
    const id = String(req.params.id);
    const result = await db.updateAdminBank(id, parsed);
    if (result.status === 'preset') {
      return res.status(409).json({ success: false, message: '内置预设题库受系统保护，请先创建副本再进行修改' });
    }
    if (result.status === 'not_found' || !result.bank) {
      return res.status(404).json({ success: false, message: '题库不存在' });
    }
    return res.json({ success: true, bank: result.bank });
  } catch (err) {
    if (sendZodError(err, res)) return;
    res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 管理后台：切换题库发布/下架状态。 */
adminBanksRouter.post('/:id/toggle-publish', async (req, res) => {
  try {
    const id = String(req.params.id);
    const result = await db.toggleAdminBankPublish(id);
    if (result.status === 'preset') {
      return res.status(409).json({ success: false, message: '内置预设题库默认处于发布状态' });
    }
    if (result.status === 'not_found' || !result.bank) {
      return res.status(404).json({ success: false, message: '题库不存在' });
    }
    return res.json({ success: true, bank: result.bank });
  } catch {
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 管理后台：审核通过题库（公开上线）。 */
adminBanksRouter.post('/:id/approve', async (req, res) => {
  try {
    const id = String(req.params.id);
    const result = await db.setAdminBankAuditStatus(id, 'approved');
    if (result.status === 'preset') {
      return res.status(409).json({ success: false, message: '内置预设题库无需审核' });
    }
    if (result.status === 'not_found' || !result.bank) {
      return res.status(404).json({ success: false, message: '题库不存在' });
    }
    return res.json({ success: true, bank: result.bank, message: '题库已通过审核并公开' });
  } catch {
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 管理后台：驳回题库（下架，仅创建者本人可见）。 */
adminBanksRouter.post('/:id/reject', async (req, res) => {
  try {
    const id = String(req.params.id);
    const result = await db.setAdminBankAuditStatus(id, 'rejected');
    if (result.status === 'preset') {
      return res.status(409).json({ success: false, message: '内置预设题库无需审核' });
    }
    if (result.status === 'not_found' || !result.bank) {
      return res.status(404).json({ success: false, message: '题库不存在' });
    }
    return res.json({ success: true, bank: result.bank, message: '题库已驳回，仅创建者可查看' });
  } catch {
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

/** 管理后台：删除题库。 */
adminBanksRouter.delete('/:id', async (req, res) => {
  try {
    const id = String(req.params.id);
    const result = await db.deleteAdminBank(id);
    if (result === 'preset') {
      return res.status(409).json({ success: false, message: '内置预设题库不能删除' });
    }
    if (result === 'not_found') {
      return res.status(404).json({ success: false, message: '题库不存在' });
    }
    return res.json({ success: true, message: '题库已删除' });
  } catch {
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});
