import { createHmac, randomUUID } from 'node:crypto';
import path from 'node:path';
import type { Request, Response, NextFunction } from 'express';
import { config } from '../config.js';
import { db, type HoneypotBanRow, type RegisterHoneypotTriggerInput } from '../db.js';
import { logger } from '../logger.js';
import { getClientIp } from './clientIp.js';

export interface BannedIpRecord {
  ipKey: string;
  ipAddress: string;
  bannedUntil: number | null;
  bannedAt: string;
  reason: string;
  triggerPath: string;
  userAgent: string;
  triggerCount: number;
  permanent: boolean;
}

export interface HoneypotBanStore {
  get(ipKey: string): Promise<HoneypotBanRow | null>;
  register(input: RegisterHoneypotTriggerInput): Promise<HoneypotBanRow>;
  delete(ipKey: string): Promise<boolean>;
  countActive(nowMs: number): Promise<number>;
  clear(): Promise<void>;
  pruneExpired?(cutoffMs: number): void;
}

/** 默认封禁 24 小时；30 天内累计三次命中蜜罐后永久封禁。 */
const DEFAULT_BAN_DURATION_MS = 24 * 60 * 60 * 1000;
const DEFAULT_PERMANENT_THRESHOLD = 3;
const DEFAULT_DECAY_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const PRUNE_INTERVAL_MS = 24 * 60 * 60 * 1000;
/** 封禁缓存短 TTL：确保管理端解封后，独立的用户端进程在 30 秒内自动同步生效。 */
const BLOCKED_CACHE_TTL_MS = 30_000;
const NEGATIVE_CACHE_TTL_MS = 5_000;
/** 已永久封禁 IP 重复命中的日志冷却期，防止刷爆日志和 SQLite 写锁。 */
const REPEAT_WARN_COOLDOWN_MS = 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 10_000;

/** 本地回环白名单，避免开发、测试和 nginx 健康检查误封。 */
const DEFAULT_WHITELISTED_IPS = new Set(['127.0.0.1', '::1', 'localhost', 'unknown-ip']);

/** 蜜罐路径：正常用户和正规爬虫没有访问理由的敏感探针。 */
const HONEYPOT_PATH_PATTERNS: RegExp[] = [
  /^\/\.env(\..+)?$/i,
  /^\/\.git(\/.*)?$/i,
  /^\/\.svn(\/.*)?$/i,
  /^\/\.aws(\/.*)?$/i,
  /^\/\.ds_store$/i,
  /^\/config\.(json|yml|yaml|ini|bak)$/i,
  /^\/web\.config$/i,
  /^\/(database|db|backup|dump)\.(sql|tar|gz|zip|bak|7z|tar\.gz|tgz)$/i,
  /^\/(phpmyadmin|pma|myadmin)(\/.*)?$/i,
  /^\/(wp-admin|wp-login\.php|xmlrpc\.php)(\/.*)?$/i,
  /^\/actuator(\/.*)?$/i,
  /^\/telescope(\/.*)?$/i,
  /^\/solr(\/.*)?$/i,
  /^\/(console|_ignition|vendor\/phpunit)(\/.*)?$/i,
  /^\/(shell|eval-stdin|cmd|execute)(\.php|\.jsp|\.asp|\.sh)?$/i,
  /^\/\.remote(\/.*)?$/i,
  /^\/api\/internal(\/.*)?$/i,
  /^\/api\/admin\/(dump-db|raw-sql|backup-all|export-keys|eval)$/i,
  /^\/api\/debug(\/.*)?$/i,
  /^\/api\/v1\/(system-dump|secret-tokens|database-download)$/i,
];

interface CachedBanEntry {
  record: BannedIpRecord;
  cachedAtMs: number;
}

/**
 * 归一化路径后再匹配蜜罐正则，防止 %2e / 双重编码 / 双斜杠 / dot-segment / 尾斜杠绕过诱捕。
 */
export function normalizeTrapPath(rawPathname: string): string {
  if (!rawPathname) return '';
  let candidate = rawPathname.split('?')[0].split('#')[0];
  for (let i = 0; i < 2; i += 1) {
    try {
      const decoded = decodeURIComponent(candidate);
      if (decoded === candidate) break;
      candidate = decoded;
    } catch {
      break;
    }
  }
  candidate = candidate.replace(/\\/g, '/').replace(/\/{2,}/g, '/');
  if (!candidate.startsWith('/')) candidate = `/${candidate}`;
  candidate = path.posix.normalize(candidate);
  if (candidate.length > 1 && candidate.endsWith('/')) {
    candidate = candidate.replace(/\/+$/, '');
  }
  return candidate;
}

function rowToRecord(row: HoneypotBanRow): BannedIpRecord {
  return {
    ipKey: row.ip_key,
    ipAddress: row.ip_address,
    bannedUntil: row.banned_until,
    bannedAt: row.banned_at,
    reason: row.reason,
    triggerPath: row.trigger_path,
    userAgent: row.user_agent,
    triggerCount: row.trigger_count,
    permanent: row.permanent === 1,
  };
}

function isRowActive(row: HoneypotBanRow | null | undefined, nowMs: number): boolean {
  if (!row) return false;
  return row.permanent === 1 || (row.banned_until ?? 0) >= nowMs;
}

function isRecordActive(record: BannedIpRecord, nowMs: number): boolean {
  return record.permanent || (record.bannedUntil ?? 0) >= nowMs;
}

class MemoryHoneypotBanStore implements HoneypotBanStore {
  private rows = new Map<string, HoneypotBanRow>();

  async get(ipKey: string): Promise<HoneypotBanRow | null> {
    return this.rows.get(ipKey) ?? null;
  }

  async register(input: RegisterHoneypotTriggerInput): Promise<HoneypotBanRow> {
    const existing = this.rows.get(input.ipKey);
    const decayMs = input.decayWindowMs ?? 0;
    const lastUpdatedMs = existing?.updated_at ? Date.parse(existing.updated_at) : NaN;
    const decayed =
      Boolean(existing) &&
      existing!.permanent === 0 &&
      decayMs > 0 &&
      Number.isFinite(lastUpdatedMs) &&
      input.nowMs - lastUpdatedMs > decayMs;

    const wasPermanent = existing?.permanent === 1;
    const triggerCount = decayed ? 1 : (existing?.trigger_count ?? 0) + 1;
    const permanent = wasPermanent || triggerCount >= input.permanentThreshold;
    const nowIso = new Date(input.nowMs).toISOString();
    const row: HoneypotBanRow = {
      ip_key: input.ipKey,
      ip_address: input.ipAddress,
      banned_until: permanent ? null : input.nowMs + input.banDurationMs,
      banned_at: !existing || decayed ? nowIso : existing.banned_at,
      reason: input.reason,
      trigger_path: input.triggerPath.slice(0, 500),
      user_agent: input.userAgent.slice(0, 300),
      trigger_count: triggerCount,
      permanent: permanent ? 1 : 0,
      updated_at: nowIso,
    };
    this.rows.set(input.ipKey, row);
    return row;
  }

  async delete(ipKey: string): Promise<boolean> {
    return this.rows.delete(ipKey);
  }

  async countActive(nowMs: number): Promise<number> {
    return Array.from(this.rows.values()).filter((row) => isRowActive(row, nowMs)).length;
  }

  async clear(): Promise<void> {
    this.rows.clear();
  }

  pruneExpired(cutoffMs: number): void {
    for (const [key, row] of this.rows.entries()) {
      if (row.permanent === 0 && row.banned_until !== null && row.banned_until < cutoffMs) {
        this.rows.delete(key);
      }
    }
  }
}

const databaseStore: HoneypotBanStore = {
  get: (ipKey) => db.getHoneypotBan(ipKey),
  register: (input) => db.registerHoneypotTrigger(input),
  delete: (ipKey) => db.deleteHoneypotBan(ipKey),
  countActive: (nowMs) => db.countActiveHoneypotBans(nowMs),
  clear: () => db.clearHoneypotBans(),
  pruneExpired: (cutoffMs) => {
    db.pruneExpiredHoneypotBans(cutoffMs);
  },
};

export interface RegisterHitResult {
  record: BannedIpRecord;
  /** 仅当本次命中刚刚从临时封禁升级为永久封禁时为 true。 */
  justEscalated: boolean;
  /** 命中前已处于永久封禁状态（用于跳过重复写库与告警风暴）。 */
  alreadyPermanent: boolean;
}

export class HoneypotManager {
  private blockedCache = new Map<string, CachedBanEntry>();
  private negativeCache = new Map<string, number>();
  private repeatWarnCache = new Map<string, number>();
  private lastPruneAtMs = 0;

  constructor(
    private banDurationMs = DEFAULT_BAN_DURATION_MS,
    private store: HoneypotBanStore = new MemoryHoneypotBanStore(),
    private permanentThreshold = DEFAULT_PERMANENT_THRESHOLD,
    private decayWindowMs = DEFAULT_DECAY_WINDOW_MS
  ) {}

  public isHoneypotPath(pathname: string): boolean {
    const cleanPath = normalizeTrapPath(pathname);
    if (!cleanPath) return false;
    return HONEYPOT_PATH_PATTERNS.some((pattern) => pattern.test(cleanPath));
  }

  public isWhitelisted(ip: string): boolean {
    if (!ip) return true;
    const normalized = ip.toLowerCase();
    return DEFAULT_WHITELISTED_IPS.has(normalized) || config.honeypotWhitelistIps.has(normalized);
  }

  public getIpKey(ip: string): string {
    return createHmac('sha256', config.jwtSecret).update(ip).digest('hex');
  }

  private setBlockedCache(ipKey: string, record: BannedIpRecord, now: number): void {
    this.sweepCacheIfNeeded(this.blockedCache, now, (entry) =>
      now - entry.cachedAtMs >= BLOCKED_CACHE_TTL_MS || !isRecordActive(entry.record, now)
    );
    this.blockedCache.set(ipKey, { record, cachedAtMs: now });
    this.negativeCache.delete(ipKey);
  }

  private setNegativeCache(ipKey: string, now: number): void {
    this.sweepCacheIfNeeded(this.negativeCache, now, (ts) => now - ts >= NEGATIVE_CACHE_TTL_MS);
    this.negativeCache.set(ipKey, now);
  }

  private sweepCacheIfNeeded<V>(
    map: Map<string, V>,
    _now: number,
    isExpired: (value: V) => boolean
  ): void {
    if (map.size < MAX_CACHE_ENTRIES) return;
    for (const [k, v] of map.entries()) {
      if (isExpired(v)) map.delete(k);
    }
    // 若仍达上限，按插入顺序淘汰最旧项，保证内存有界。
    while (map.size >= MAX_CACHE_ENTRIES) {
      const oldest = map.keys().next();
      if (oldest.done) break;
      map.delete(oldest.value);
    }
  }

  public shouldLogRepeatWarn(ipKey: string, now = Date.now()): boolean {
    const last = this.repeatWarnCache.get(ipKey) ?? 0;
    if (now - last < REPEAT_WARN_COOLDOWN_MS) return false;
    this.sweepCacheIfNeeded(this.repeatWarnCache, now, (ts) => now - ts >= REPEAT_WARN_COOLDOWN_MS);
    this.repeatWarnCache.set(ipKey, now);
    return true;
  }

  public async isIpBlocked(ip: string): Promise<boolean> {
    if (this.isWhitelisted(ip)) return false;
    const ipKey = this.getIpKey(ip);
    const now = Date.now();
    const cached = this.blockedCache.get(ipKey);
    if (cached && now - cached.cachedAtMs < BLOCKED_CACHE_TTL_MS) {
      if (isRecordActive(cached.record, now)) return true;
      this.blockedCache.delete(ipKey);
    }

    const lastNegativeCheck = this.negativeCache.get(ipKey) ?? 0;
    if (now - lastNegativeCheck < NEGATIVE_CACHE_TTL_MS) return false;

    const row = await this.store.get(ipKey);
    if (isRowActive(row, now)) {
      this.setBlockedCache(ipKey, rowToRecord(row!), now);
      return true;
    }
    this.blockedCache.delete(ipKey);
    this.setNegativeCache(ipKey, now);
    return false;
  }

  /**
   * 仅针对蜜罐路径命中的记录方法：
   * 若来源已处于永久封禁，直接内存短路返还，避免高频扫描打爆 SQLite 写锁与审计链。
   */
  public async registerHit(
    ip: string,
    triggerPath: string,
    userAgent = '',
    reason = 'Honeypot trap triggered'
  ): Promise<RegisterHitResult | null> {
    if (this.isWhitelisted(ip)) return null;
    const ipKey = this.getIpKey(ip);
    const now = Date.now();

    const cached = this.blockedCache.get(ipKey);
    if (cached && cached.record.permanent && now - cached.cachedAtMs < BLOCKED_CACHE_TTL_MS) {
      return { record: cached.record, justEscalated: false, alreadyPermanent: true };
    }

    const existing = await this.store.get(ipKey);
    if (existing?.permanent === 1) {
      const record = rowToRecord(existing);
      this.setBlockedCache(ipKey, record, now);
      return { record, justEscalated: false, alreadyPermanent: true };
    }

    if (this.store.pruneExpired && now - this.lastPruneAtMs >= PRUNE_INTERVAL_MS) {
      this.lastPruneAtMs = now;
      try {
        this.store.pruneExpired(now - this.decayWindowMs);
      } catch (err) {
        logger.error({ err: err instanceof Error ? err.message : String(err) }, 'honeypot prune failed');
      }
    }

    const row = await this.store.register({
      ipKey,
      ipAddress: ip,
      triggerPath: normalizeTrapPath(triggerPath) || triggerPath,
      userAgent,
      reason,
      nowMs: now,
      banDurationMs: this.banDurationMs,
      permanentThreshold: this.permanentThreshold,
      decayWindowMs: this.decayWindowMs,
    });
    const record = rowToRecord(row);
    const justEscalated = record.permanent && record.triggerCount === this.permanentThreshold;
    this.setBlockedCache(ipKey, record, now);
    return { record, justEscalated, alreadyPermanent: record.permanent && !justEscalated };
  }

  public async banIp(
    ip: string,
    triggerPath: string,
    userAgent = '',
    reason = 'Honeypot trap triggered'
  ): Promise<BannedIpRecord | null> {
    const result = await this.registerHit(ip, triggerPath, userAgent, reason);
    return result?.record ?? null;
  }

  public async unbanIp(ip: string): Promise<boolean> {
    return this.unbanByKey(this.getIpKey(ip));
  }

  public async unbanByKey(ipKey: string): Promise<boolean> {
    this.blockedCache.delete(ipKey);
    this.negativeCache.delete(ipKey);
    this.repeatWarnCache.delete(ipKey);
    return this.store.delete(ipKey);
  }

  public async getBanDetails(ip: string): Promise<BannedIpRecord | null> {
    if (!await this.isIpBlocked(ip)) return null;
    const ipKey = this.getIpKey(ip);
    return this.blockedCache.get(ipKey)?.record ?? null;
  }

  public getBlockedCount(): Promise<number> {
    return this.store.countActive(Date.now());
  }

  public async clear(): Promise<void> {
    this.blockedCache.clear();
    this.negativeCache.clear();
    this.repeatWarnCache.clear();
    this.lastPruneAtMs = 0;
    await this.store.clear();
  }
}

/** 全局实例使用共享 SQLite；用户端与管理端进程通过短 TTL 缓存同步封禁与解封状态。 */
export const honeypotManager = new HoneypotManager(
  DEFAULT_BAN_DURATION_MS,
  databaseStore,
  DEFAULT_PERMANENT_THRESHOLD,
  DEFAULT_DECAY_WINDOW_MS
);

export async function honeypotMiddleware(req: Request, res: Response, next: NextFunction): Promise<void> {
  const ip = getClientIp(req);
  const rawPath = req.path || req.url;

  try {
    if (honeypotManager.isHoneypotPath(rawPath)) {
      const normalizedPath = (normalizeTrapPath(rawPath) || rawPath).slice(0, 300);
      const userAgent = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
      const result = await honeypotManager.registerHit(ip, normalizedPath, userAgent);

      if (result?.alreadyPermanent) {
        // 已永久封禁来源的重复扫描：冷却窗内静默返回 404，杜绝写放大与日志风暴。
        if (honeypotManager.shouldLogRepeatWarn(result.record.ipKey)) {
          logger.warn({
            ip,
            ipKey: result.record.ipKey.slice(0, 12),
            method: req.method,
            path: normalizedPath,
            action: 'honeypot_permanent_repeat_probe',
          }, 'Permanently banned IP continued probing honeypot');
        }
        res.status(404).json({ success: false, message: 'Not Found' });
        return;
      }

      const record = result?.record ?? null;
      logger.warn({
        ip,
        ipKey: record?.ipKey.slice(0, 12),
        method: req.method,
        path: normalizedPath,
        userAgent: userAgent.slice(0, 300),
        action: record?.permanent ? 'honeypot_ip_permanently_banned' : 'honeypot_ip_temporarily_banned',
        triggerCount: record?.triggerCount,
        permanent: record?.permanent ?? false,
      }, 'Honeypot probe detected and blocked');

      if (result?.justEscalated && record) {
        // 仅在真正升级为永久封禁那一次写入 critical 安全事件；失败不得改变隐藏式 404 响应。
        void db.recordSecurityEvent({
          eventType: 'honeypot_permanent_ban',
          severity: 'critical',
          requestId: randomUUID(),
          ipAddress: ip,
          userAgent,
          method: req.method,
          route: normalizedPath,
          statusCode: 404,
          targetType: 'honeypot',
          targetId: record.ipKey.slice(0, 12),
          metadata: { triggerCount: record.triggerCount, permanent: true },
        }).catch((error: unknown) => {
          logger.error({
            err: error instanceof Error ? error.message : String(error),
            ipKey: record.ipKey.slice(0, 12),
          }, 'honeypot security event write failed');
        });
      }
      res.status(404).json({ success: false, message: 'Not Found' });
      return;
    }

    if (await honeypotManager.isIpBlocked(ip)) {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }
  } catch (error) {
    // 安全存储异常时仍隐藏蜜罐路径；正常请求则交给后续中间件，避免数据库故障拖垮全站。
    logger.error({ err: error instanceof Error ? error.message : String(error) }, 'honeypot state check failed');
    if (honeypotManager.isHoneypotPath(rawPath)) {
      res.status(404).json({ success: false, message: 'Not Found' });
      return;
    }
  }

  next();
}
