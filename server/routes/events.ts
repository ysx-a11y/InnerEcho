import { Router } from 'express';
import { z } from 'zod';
import { extractDeviceId, maybeUserId } from '../auth.js';
import { db } from '../db.js';
import { asyncHandler } from '../http/asyncHandler.js';
import { isBotUserAgent } from '../utils/botDetection.js';

/**
 * 轻量用户事件埋点与互动玩法结果留存。
 * 只接受白名单事件类型，不落 IP；无设备标识或爬虫 UA 时静默忽略。
 */
export const eventsRouter = Router();

const eventTypes = [
  'export_card',
  'game_quick_choice_open',
  'game_quick_choice_complete',
  'game_daily_draw_open',
  'game_daily_draw_draw',
] as const;

const eventSchema = z.object({
  event: z.enum(eventTypes),
  dossierId: z.string().max(64).optional(),
}).strict();

const gameChoiceSchema = z.object({
  axis: z.string().trim().min(1).max(40),
  left: z.string().trim().min(1).max(40),
  right: z.string().trim().min(1).max(40),
  picked: z.string().trim().max(40).nullable(),
  side: z.enum(['left', 'right', 'timeout']),
  elapsedMs: z.number().int().min(0).max(10_000),
}).strict();

const gameRecordSchema = z.object({
  gameType: z.literal('quick_choice'),
  avgElapsedMs: z.number().min(0).max(10_000),
  rightCount: z.number().int().min(0).max(12),
  verdict: z.string().trim().max(200),
  choices: z.array(gameChoiceSchema).min(1).max(12),
}).strict();

eventsRouter.post('/events', asyncHandler(async (req, res) => {
  const parsed = eventSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: '入参校验失败' });
  }
  // 爬虫/无头浏览器不上报事件，避免污染行为统计（与访问埋点口径一致）
  if (isBotUserAgent(req.headers['user-agent'])) {
    return res.json({ success: true, recorded: false, reason: 'bot' });
  }
  const deviceId = extractDeviceId(req);
  if (!deviceId) {
    return res.json({ success: true, recorded: false });
  }
  await db.recordEvent(deviceId, parsed.data.event, parsed.data.dossierId ?? '');
  return res.json({ success: true, recorded: true });
}));

/** 保存互动小游戏结果（如「3 秒潜意识二选一」8 组词对选择与反应耗时）。 */
eventsRouter.post('/games/records', asyncHandler(async (req, res) => {
  const parsed = gameRecordSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: '入参校验失败' });
  }
  if (isBotUserAgent(req.headers['user-agent'])) {
    return res.json({ success: true, recorded: false, reason: 'bot' });
  }
  const deviceId = extractDeviceId(req);
  if (!deviceId) {
    return res.json({ success: true, recorded: false });
  }
  const userId = await maybeUserId(req);
  const record = db.gameRecords.record({
    gameType: parsed.data.gameType,
    userId,
    deviceId,
    avgElapsedMs: parsed.data.avgElapsedMs,
    rightCount: parsed.data.rightCount,
    verdict: parsed.data.verdict,
    choices: parsed.data.choices,
  });
  return res.json({ success: true, recorded: true, id: record.id });
}));
