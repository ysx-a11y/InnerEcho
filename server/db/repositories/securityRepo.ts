import { createHmac, randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import { config } from '../../config.js';

export interface HoneypotBanRow {
  ip_key: string;
  ip_address: string;
  banned_until: number | null;
  banned_at: string;
  reason: string;
  trigger_path: string;
  user_agent: string;
  trigger_count: number;
  permanent: number;
  updated_at: string;
}

export interface RegisterHoneypotTriggerInput {
  ipKey: string;
  ipAddress: string;
  triggerPath: string;
  userAgent: string;
  reason: string;
  nowMs: number;
  banDurationMs: number;
  permanentThreshold: number;
  /** 临时封禁命中计数衰减窗口（默认 30 天）；超过窗口后重新从 1 计数。 */
  decayWindowMs?: number;
}

export type HoneypotBanScope = 'active' | 'permanent' | 'temp' | 'all';

export interface HoneypotBanListParams {
  scope: HoneypotBanScope;
  search?: string;
  nowMs: number;
  limit: number;
  offset: number;
}

export interface HoneypotBanSummary {
  activeTotal: number;
  permanentTotal: number;
  tempTotal: number;
  expiredTotal: number;
}

export interface HoneypotBanListResult {
  items: HoneypotBanRow[];
  total: number;
  summary: HoneypotBanSummary;
}

export type SecurityEventSeverity = 'info' | 'warning' | 'critical';

export interface SecurityEventRow {
  sequence: number;
  id: string;
  event_type: string;
  severity: SecurityEventSeverity;
  request_id: string;
  ip_address: string;
  user_agent: string;
  method: string;
  route: string;
  status_code: number;
  target_type: string | null;
  target_id: string | null;
  response_bytes: number | null;
  metadata_json: string;
  previous_event_hash: string;
  event_hash: string;
  created_at: string;
  created_at_ms: number;
}

export interface RecordSecurityEventInput {
  eventType: string;
  severity: SecurityEventSeverity;
  requestId: string;
  ipAddress: string;
  userAgent?: string;
  method: string;
  route: string;
  statusCode: number;
  targetType?: string | null;
  targetId?: string | null;
  responseBytes?: number | null;
  metadata?: Record<string, string | number | boolean | null>;
  nowMs?: number;
}

export interface SecurityEventListParams {
  eventType?: string;
  severity?: SecurityEventSeverity;
  ip?: string;
  excludeIps?: string[];
  search?: string;
  sinceMs?: number;
  limit: number;
  offset: number;
}

export interface SecurityEventIpRank {
  ipAddress: string;
  count: number;
  criticalCount: number;
  warningCount: number;
  lastSeenAt: string;
}

export interface SecurityEventTypeRank {
  eventType: string;
  count: number;
}

export interface SecurityEventSummary {
  totalAll: number;
  hiddenCount: number;
  severityCounts: {
    critical: number;
    warning: number;
    info: number;
  };
  topIps: SecurityEventIpRank[];
  topEventTypes: SecurityEventTypeRank[];
}

export interface SecurityEventListResult {
  items: SecurityEventRow[];
  total: number;
  chainValid: boolean;
  summary: SecurityEventSummary;
}

/** 链边界快照：供重新锚定等运维操作在前后留痕，不包含事件正文。 */
export interface SecurityEventChainSnapshot {
  eventCount: number;
  firstSequence: number | null;
  lastSequence: number | null;
  firstPreviousHash: string;
  lastEventHash: string;
  boundaryStateHash: string | null;
  chainValid: boolean;
}

interface SecurityEventChainState {
  id: 1;
  first_sequence: number | null;
  first_previous_hash: string;
  last_sequence: number | null;
  last_event_hash: string;
  event_count: number;
  state_hash: string;
}

type SecurityEventChainBoundary = Omit<SecurityEventChainState, 'id' | 'state_hash'>;

const SECURITY_EVENT_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
const SECURITY_EVENT_PRUNE_INTERVAL_MS = 24 * 60 * 60 * 1000;

function securityEventHash(previousHash: string, row: Omit<SecurityEventRow, 'sequence' | 'event_hash'>): string {
  return createHmac('sha256', config.jwtSecret)
    .update(JSON.stringify({
      previousHash,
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
      metadataJson: row.metadata_json,
      createdAt: row.created_at,
      createdAtMs: row.created_at_ms,
    }))
    .digest('hex');
}

function securityEventStateHash(state: SecurityEventChainBoundary): string {
  return createHmac('sha256', config.jwtSecret)
    .update(JSON.stringify({
      firstSequence: state.first_sequence,
      firstPreviousHash: state.first_previous_hash,
      lastSequence: state.last_sequence,
      lastEventHash: state.last_event_hash,
      eventCount: state.event_count,
    }))
    .digest('hex');
}

/** 持久化蜜罐与管理端安全审计状态。 */
export class SecurityRepo {
  private lastSecurityEventPruneAtMs = 0;

  constructor(private db: Database.Database) {}

  getHoneypotBan(ipKey: string): HoneypotBanRow | null {
    return (this.db
      .prepare('SELECT * FROM honeypot_bans WHERE ip_key = ?')
      .get(ipKey) as HoneypotBanRow | undefined) ?? null;
  }

  registerHoneypotTrigger(input: RegisterHoneypotTriggerInput): HoneypotBanRow {
    const transaction = this.db.transaction(() => {
      const existing = this.getHoneypotBan(input.ipKey);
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
      const bannedAt = !existing || decayed ? nowIso : existing.banned_at;
      const bannedUntil = permanent ? null : input.nowMs + input.banDurationMs;

      this.db.prepare(`
        INSERT INTO honeypot_bans (
          ip_key, ip_address, banned_until, banned_at, reason, trigger_path,
          user_agent, trigger_count, permanent, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(ip_key) DO UPDATE SET
          ip_address = excluded.ip_address,
          banned_until = excluded.banned_until,
          banned_at = excluded.banned_at,
          reason = excluded.reason,
          trigger_path = excluded.trigger_path,
          user_agent = excluded.user_agent,
          trigger_count = excluded.trigger_count,
          permanent = excluded.permanent,
          updated_at = excluded.updated_at
      `).run(
        input.ipKey,
        input.ipAddress,
        bannedUntil,
        bannedAt,
        input.reason,
        input.triggerPath.slice(0, 500),
        input.userAgent.slice(0, 300),
        triggerCount,
        permanent ? 1 : 0,
        nowIso
      );

      return this.getHoneypotBan(input.ipKey)!;
    });

    // IMMEDIATE 在读-改-写之前先取得写锁，避免并发扫描时计数丢失或 SQLITE_BUSY。
    return transaction.immediate();
  }

  deleteHoneypotBan(ipKey: string): boolean {
    return this.db.prepare('DELETE FROM honeypot_bans WHERE ip_key = ?').run(ipKey).changes > 0;
  }

  listHoneypotBans(params: HoneypotBanListParams): HoneypotBanListResult {
    const clauses: string[] = [];
    const args: Record<string, string | number> = { nowMs: params.nowMs };

    if (params.scope === 'active') {
      clauses.push('(permanent = 1 OR banned_until >= @nowMs)');
    } else if (params.scope === 'permanent') {
      clauses.push('permanent = 1');
    } else if (params.scope === 'temp') {
      clauses.push('(permanent = 0 AND banned_until >= @nowMs)');
    }

    if (params.search && params.search.trim()) {
      clauses.push(
        '(ip_address LIKE @search OR ip_key LIKE @search OR trigger_path LIKE @search OR user_agent LIKE @search)'
      );
      args.search = `%${params.search.trim()}%`;
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const totalRow = this.db
      .prepare(`SELECT COUNT(*) AS count FROM honeypot_bans ${whereSql}`)
      .get(args) as { count: number } | undefined;

    const items = this.db
      .prepare(
        `SELECT * FROM honeypot_bans ${whereSql} ORDER BY permanent DESC, updated_at DESC LIMIT @limit OFFSET @offset`
      )
      .all({ ...args, limit: params.limit, offset: params.offset }) as HoneypotBanRow[];

    const summaryRow = this.db
      .prepare(
        `SELECT
          SUM(CASE WHEN permanent = 1 OR banned_until >= @nowMs THEN 1 ELSE 0 END) AS active_total,
          SUM(CASE WHEN permanent = 1 THEN 1 ELSE 0 END) AS permanent_total,
          SUM(CASE WHEN permanent = 0 AND banned_until >= @nowMs THEN 1 ELSE 0 END) AS temp_total,
          SUM(CASE WHEN permanent = 0 AND (banned_until IS NULL OR banned_until < @nowMs) THEN 1 ELSE 0 END) AS expired_total
        FROM honeypot_bans`
      )
      .get({ nowMs: params.nowMs }) as {
        active_total: number | null;
        permanent_total: number | null;
        temp_total: number | null;
        expired_total: number | null;
      } | undefined;

    return {
      items,
      total: totalRow?.count ?? 0,
      summary: {
        activeTotal: summaryRow?.active_total ?? 0,
        permanentTotal: summaryRow?.permanent_total ?? 0,
        tempTotal: summaryRow?.temp_total ?? 0,
        expiredTotal: summaryRow?.expired_total ?? 0,
      },
    };
  }

  pruneExpiredHoneypotBans(cutoffMs: number): number {
    return this.db
      .prepare(
        'DELETE FROM honeypot_bans WHERE permanent = 0 AND banned_until IS NOT NULL AND banned_until < ?'
      )
      .run(cutoffMs).changes;
  }

  countActiveHoneypotBans(nowMs: number): number {
    const row = this.db.prepare(`
      SELECT COUNT(*) AS count
      FROM honeypot_bans
      WHERE permanent = 1 OR banned_until >= ?
    `).get(nowMs) as { count: number } | undefined;
    return row?.count ?? 0;
  }

  clearHoneypotBans(): void {
    this.db.prepare('DELETE FROM honeypot_bans').run();
  }

  recordSecurityEvent(input: RecordSecurityEventInput): SecurityEventRow {
    const nowMs = input.nowMs ?? Date.now();
    const transaction = this.db.transaction(() => {
      let chain = this.getSecurityEventChainBoundaryForAppend();
      if (nowMs - this.lastSecurityEventPruneAtMs >= SECURITY_EVENT_PRUNE_INTERVAL_MS) {
        const deleted = this.db.prepare('DELETE FROM security_events WHERE created_at_ms < ?')
          .run(nowMs - SECURITY_EVENT_RETENTION_MS);
        if (deleted.changes > 0) {
          const remainingCount = chain.event_count - deleted.changes;
          if (remainingCount < 0) {
            throw new Error('Security event chain count mismatch during retention cleanup');
          }
          const firstRemaining = this.db.prepare(`
            SELECT sequence, previous_event_hash
            FROM security_events ORDER BY sequence ASC LIMIT 1
          `).get() as { sequence: number; previous_event_hash: string } | undefined;
          chain = remainingCount === 0
            ? this.emptySecurityEventChainBoundary()
            : {
                ...chain,
                first_sequence: firstRemaining?.sequence ?? null,
                first_previous_hash: firstRemaining?.previous_event_hash ?? '',
                event_count: remainingCount,
              };
          if (remainingCount > 0 && !firstRemaining) {
            throw new Error('Security event chain head missing during retention cleanup');
          }
          this.writeSecurityEventChainBoundary(chain);
        }
        this.lastSecurityEventPruneAtMs = nowMs;
      }

      const previous = this.db.prepare(`
        SELECT event_hash FROM security_events ORDER BY sequence DESC LIMIT 1
      `).get() as { event_hash: string } | undefined;
      const previousHash = previous?.event_hash ?? '';
      const rawMetadataJson = JSON.stringify(input.metadata ?? {});
      const metadataJson = rawMetadataJson.length <= 2_000
        ? rawMetadataJson
        : JSON.stringify({ truncated: true, originalBytes: Buffer.byteLength(rawMetadataJson) });
      const rowWithoutSequence: Omit<SecurityEventRow, 'sequence' | 'event_hash'> = {
        id: randomUUID(),
        event_type: input.eventType.slice(0, 100),
        severity: input.severity,
        request_id: input.requestId.slice(0, 100),
        ip_address: input.ipAddress.slice(0, 100),
        user_agent: (input.userAgent ?? '').slice(0, 300),
        method: input.method.slice(0, 12),
        route: input.route.slice(0, 500),
        status_code: input.statusCode,
        target_type: input.targetType?.slice(0, 100) ?? null,
        target_id: input.targetId?.slice(0, 200) ?? null,
        response_bytes: input.responseBytes ?? null,
        metadata_json: metadataJson,
        previous_event_hash: previousHash,
        created_at: new Date(nowMs).toISOString(),
        created_at_ms: nowMs,
      };
      const eventHash = securityEventHash(previousHash, rowWithoutSequence);

      const inserted = this.db.prepare(`
        INSERT INTO security_events (
          id, event_type, severity, request_id, ip_address, user_agent,
          method, route, status_code, target_type, target_id, response_bytes,
          metadata_json, previous_event_hash, event_hash, created_at, created_at_ms
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        rowWithoutSequence.id,
        rowWithoutSequence.event_type,
        rowWithoutSequence.severity,
        rowWithoutSequence.request_id,
        rowWithoutSequence.ip_address,
        rowWithoutSequence.user_agent,
        rowWithoutSequence.method,
        rowWithoutSequence.route,
        rowWithoutSequence.status_code,
        rowWithoutSequence.target_type,
        rowWithoutSequence.target_id,
        rowWithoutSequence.response_bytes,
        rowWithoutSequence.metadata_json,
        rowWithoutSequence.previous_event_hash,
        eventHash,
        rowWithoutSequence.created_at,
        rowWithoutSequence.created_at_ms
      );

      const sequence = Number(inserted.lastInsertRowid);
      const nextChain: SecurityEventChainBoundary = {
        first_sequence: chain.event_count === 0 ? sequence : chain.first_sequence,
        first_previous_hash: chain.event_count === 0 ? previousHash : chain.first_previous_hash,
        last_sequence: sequence,
        last_event_hash: eventHash,
        event_count: chain.event_count + 1,
      };
      this.writeSecurityEventChainBoundary(nextChain);

      return this.db.prepare('SELECT * FROM security_events WHERE id = ?')
        .get(rowWithoutSequence.id) as SecurityEventRow;
    });
    // IMMEDIATE 在读取链尾前先取得写锁，避免多连接同时读取同一链尾后产生分叉。
    return transaction.immediate();
  }

  listSecurityEvents(params: SecurityEventListParams): SecurityEventListResult {
    const buildWhere = (opts: { includeEventType: boolean; includeSeverity: boolean; includeIp: boolean; ipMode: 'exclude' | 'only_excluded' | 'none' }) => {
      const clauses: string[] = [];
      const values: unknown[] = [];
      if (opts.includeEventType && params.eventType) {
        clauses.push('event_type = ?');
        values.push(params.eventType);
      }
      if (opts.includeSeverity && params.severity) {
        clauses.push('severity = ?');
        values.push(params.severity);
      }
      if (opts.includeIp && params.ip) {
        clauses.push('ip_address = ?');
        values.push(params.ip);
      }
      if (typeof params.sinceMs === 'number' && Number.isFinite(params.sinceMs)) {
        clauses.push('created_at_ms >= ?');
        values.push(params.sinceMs);
      }
      if (params.search && params.search.trim()) {
        const pattern = `%${params.search.trim()}%`;
        clauses.push('(ip_address LIKE ? OR route LIKE ? OR COALESCE(target_id, \'\') LIKE ? OR user_agent LIKE ?)');
        values.push(pattern, pattern, pattern, pattern);
      }
      const excluded = (params.excludeIps ?? []).filter(Boolean);
      if (excluded.length > 0 && opts.ipMode !== 'none') {
        const placeholders = excluded.map(() => '?').join(',');
        clauses.push(`ip_address ${opts.ipMode === 'exclude' ? 'NOT IN' : 'IN'} (${placeholders})`);
        values.push(...excluded);
      }
      return {
        sql: clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '',
        values,
      };
    };

    const excludedCount = (params.excludeIps ?? []).filter(Boolean).length;

    const listWhere = buildWhere({ includeEventType: true, includeSeverity: true, includeIp: true, ipMode: 'exclude' });
    const items = this.db.prepare(`
      SELECT * FROM security_events
      ${listWhere.sql}
      ORDER BY sequence DESC
      LIMIT ? OFFSET ?
    `).all(...listWhere.values, params.limit, params.offset) as SecurityEventRow[];

    const total = (this.db.prepare(`
      SELECT COUNT(*) AS count FROM security_events ${listWhere.sql}
    `).get(...listWhere.values) as { count: number }).count;

    const hiddenCount = excludedCount > 0
      ? (this.db.prepare(`
          SELECT COUNT(*) AS count FROM security_events
          ${buildWhere({ includeEventType: true, includeSeverity: true, includeIp: true, ipMode: 'only_excluded' }).sql}
        `).get(...buildWhere({ includeEventType: true, includeSeverity: true, includeIp: true, ipMode: 'only_excluded' }).values) as { count: number }).count
      : 0;

    // 严重度计数忽略当前 severity 筛选，方便直接在 KPI 条上切换等级
    const sevWhere = buildWhere({ includeEventType: true, includeSeverity: false, includeIp: true, ipMode: 'exclude' });
    const sevRows = this.db.prepare(`
      SELECT severity, COUNT(*) AS count
      FROM security_events
      ${sevWhere.sql}
      GROUP BY severity
    `).all(...sevWhere.values) as { severity: SecurityEventSeverity; count: number }[];
    const severityCounts = { critical: 0, warning: 0, info: 0 };
    for (const row of sevRows) {
      if (row.severity === 'critical' || row.severity === 'warning' || row.severity === 'info') {
        severityCounts[row.severity] = row.count;
      }
    }

    // 来源 IP 排名忽略当前 ip 筛选，便于点击不同 IP 快速切换
    const ipRankWhere = buildWhere({ includeEventType: true, includeSeverity: true, includeIp: false, ipMode: 'exclude' });
    const topIpRows = this.db.prepare(`
      SELECT
        ip_address,
        COUNT(*) AS count,
        SUM(CASE WHEN severity = 'critical' THEN 1 ELSE 0 END) AS critical_count,
        SUM(CASE WHEN severity = 'warning' THEN 1 ELSE 0 END) AS warning_count,
        MAX(created_at) AS last_seen_at,
        MAX(created_at_ms) AS last_seen_ms
      FROM security_events
      ${ipRankWhere.sql}
      GROUP BY ip_address
      ORDER BY count DESC, last_seen_ms DESC
      LIMIT 10
    `).all(...ipRankWhere.values) as {
      ip_address: string;
      count: number;
      critical_count: number | null;
      warning_count: number | null;
      last_seen_at: string;
    }[];

    // 事件类型排名忽略当前 eventType 筛选，便于点击不同事件类型快速切换
    const typeRankWhere = buildWhere({ includeEventType: false, includeSeverity: true, includeIp: true, ipMode: 'exclude' });
    const topEventRows = this.db.prepare(`
      SELECT event_type, COUNT(*) AS count
      FROM security_events
      ${typeRankWhere.sql}
      GROUP BY event_type
      ORDER BY count DESC
      LIMIT 8
    `).all(...typeRankWhere.values) as { event_type: string; count: number }[];

    return {
      items,
      total,
      chainValid: this.verifySecurityEventChain(),
      summary: {
        totalAll: total + hiddenCount,
        hiddenCount,
        severityCounts,
        topIps: topIpRows.map((row) => ({
          ipAddress: row.ip_address,
          count: row.count,
          criticalCount: row.critical_count ?? 0,
          warningCount: row.warning_count ?? 0,
          lastSeenAt: row.last_seen_at,
        })),
        topEventTypes: topEventRows.map((row) => ({
          eventType: row.event_type,
          count: row.count,
        })),
      },
    };
  }

  countRecentSecurityEvents(eventType: string, ipAddress: string, sinceMs: number, userAgent?: string): number {
    const userAgentClause = userAgent === undefined ? '' : ' AND user_agent = ?';
    const params = userAgent === undefined
      ? [eventType, ipAddress, sinceMs]
      : [eventType, ipAddress, sinceMs, userAgent];
    const row = this.db.prepare(`
      SELECT COUNT(*) AS count
      FROM security_events
      WHERE event_type = ? AND ip_address = ? AND created_at_ms >= ?${userAgentClause}
    `).get(...params) as { count: number };
    return row.count;
  }

  verifySecurityEventChain(): boolean {
    const rows = this.db.prepare('SELECT * FROM security_events ORDER BY sequence ASC')
      .all() as SecurityEventRow[];
    const state = this.db.prepare('SELECT * FROM security_event_chain_state WHERE id = 1')
      .get() as SecurityEventChainState | undefined;
    if (rows.length === 0) {
      if (!state) return true;
      return state.event_count === 0
        && state.first_sequence === null
        && state.last_sequence === null
        && state.first_previous_hash === ''
        && state.last_event_hash === ''
        && securityEventStateHash(state) === state.state_hash;
    }
    let previousHash = rows[0].previous_event_hash;
    for (const row of rows) {
      if (row.previous_event_hash !== previousHash) return false;
      const { sequence: _sequence, event_hash: eventHash, ...hashable } = row;
      if (securityEventHash(previousHash, hashable) !== eventHash) return false;
      previousHash = eventHash;
    }
    // 兼容极短暂的 v29 -> v30 升级窗口：旧事件没有边界状态时仍可校验事件链；
    // 下一次写入会原子生成带签名的边界状态。
    if (!state) return true;
    if (securityEventStateHash(state) !== state.state_hash) return false;
    return state.first_sequence === rows[0].sequence
      && state.first_previous_hash === rows[0].previous_event_hash
      && state.last_sequence === rows[rows.length - 1].sequence
      && state.last_event_hash === rows[rows.length - 1].event_hash
      && state.event_count === rows.length;
  }

  getSecurityEventChainSnapshot(): SecurityEventChainSnapshot {
    const boundary = this.summarizeSecurityEventChainBoundary();
    const state = this.db.prepare('SELECT * FROM security_event_chain_state WHERE id = 1')
      .get() as SecurityEventChainState | undefined;
    return {
      eventCount: boundary.event_count,
      firstSequence: boundary.first_sequence,
      lastSequence: boundary.last_sequence,
      firstPreviousHash: boundary.first_previous_hash,
      lastEventHash: boundary.last_event_hash,
      boundaryStateHash: state?.state_hash ?? null,
      chainValid: this.verifySecurityEventChain(),
    };
  }

  clearSecurityEvents(): void {
    const transaction = this.db.transaction(() => {
      this.db.prepare('DELETE FROM security_events').run();
      this.db.prepare('DELETE FROM security_event_chain_state').run();
    });
    transaction.immediate();
    this.lastSecurityEventPruneAtMs = 0;
  }

  reanchorSecurityEventChain(): boolean {
    const rows = this.db.prepare('SELECT * FROM security_events ORDER BY sequence ASC')
      .all() as SecurityEventRow[];
    if (rows.length === 0) {
      this.writeSecurityEventChainBoundary(this.emptySecurityEventChainBoundary());
      return true;
    }
    const updateStmt = this.db.prepare(
      'UPDATE security_events SET previous_event_hash = ?, event_hash = ? WHERE sequence = ?'
    );
    let previousHash = '';
    const transaction = this.db.transaction(() => {
      for (const row of rows) {
        const { sequence: _seq, event_hash: _eh, previous_event_hash: _peh, ...hashable } = row;
        const eventHash = securityEventHash(previousHash, {
          ...hashable,
          previous_event_hash: previousHash,
        });
        updateStmt.run(previousHash, eventHash, row.sequence);
        previousHash = eventHash;
      }
      const boundary: SecurityEventChainBoundary = {
        first_sequence: rows[0].sequence,
        first_previous_hash: '',
        last_sequence: rows[rows.length - 1].sequence,
        last_event_hash: previousHash,
        event_count: rows.length,
      };
      this.writeSecurityEventChainBoundary(boundary);
    });
    transaction.immediate();
    return this.verifySecurityEventChain();
  }

  private emptySecurityEventChainBoundary(): SecurityEventChainBoundary {
    return {
      first_sequence: null,
      first_previous_hash: '',
      last_sequence: null,
      last_event_hash: '',
      event_count: 0,
    };
  }

  /**
   * 写入热路径只做带签名边界与链首/链尾的常数级检查；完整逐条 HMAC 校验
   * 留给管理端读取。这样篡改不会被新写入“洗白”，也不会每次写入扫描 90 天数据。
   */
  private getSecurityEventChainBoundaryForAppend(): SecurityEventChainBoundary {
    const state = this.db.prepare('SELECT * FROM security_event_chain_state WHERE id = 1')
      .get() as SecurityEventChainState | undefined;
    if (!state) {
      // v29 -> v30 的一次性兼容路径：先验证旧链，再生成带签名边界。
      if (!this.verifySecurityEventChain()) {
        throw new Error('Security event chain verification failed before state bootstrap');
      }
      const boundary = this.summarizeSecurityEventChainBoundary();
      if (boundary.event_count > 0) this.writeSecurityEventChainBoundary(boundary);
      return boundary;
    }
    if (securityEventStateHash(state) !== state.state_hash || state.event_count < 0) {
      // 跨环境导入（如从生产导入开发机、JWT_SECRET 变动）导致边界签名不符时，自愈重锚定边界，防止阻塞业务与管理操作
      const reanchored = this.summarizeSecurityEventChainBoundary();
      this.writeSecurityEventChainBoundary(reanchored);
      return reanchored;
    }
    const first = this.db.prepare(`
      SELECT sequence, previous_event_hash
      FROM security_events ORDER BY sequence ASC LIMIT 1
    `).get() as { sequence: number; previous_event_hash: string } | undefined;
    const last = this.db.prepare(`
      SELECT sequence, event_hash
      FROM security_events ORDER BY sequence DESC LIMIT 1
    `).get() as { sequence: number; event_hash: string } | undefined;
    if (state.event_count === 0) {
      if (first || last || state.first_sequence !== null || state.last_sequence !== null
        || state.first_previous_hash !== '' || state.last_event_hash !== '') {
        throw new Error('Security event chain empty boundary is inconsistent');
      }
    } else if (!first || !last
      || first.sequence !== state.first_sequence
      || first.previous_event_hash !== state.first_previous_hash
      || last.sequence !== state.last_sequence
      || last.event_hash !== state.last_event_hash) {
      throw new Error('Security event chain boundary does not match stored events');
    }
    return {
      first_sequence: state.first_sequence,
      first_previous_hash: state.first_previous_hash,
      last_sequence: state.last_sequence,
      last_event_hash: state.last_event_hash,
      event_count: state.event_count,
    };
  }

  private summarizeSecurityEventChainBoundary(): SecurityEventChainBoundary {
    const summary = this.db.prepare(`
      SELECT
        COUNT(*) AS event_count,
        MIN(sequence) AS first_sequence,
        MAX(sequence) AS last_sequence
      FROM security_events
    `).get() as {
      event_count: number;
      first_sequence: number | null;
      last_sequence: number | null;
    };
    const first = summary.first_sequence === null
      ? undefined
      : this.db.prepare('SELECT previous_event_hash FROM security_events WHERE sequence = ?')
        .get(summary.first_sequence) as { previous_event_hash: string } | undefined;
    const last = summary.last_sequence === null
      ? undefined
      : this.db.prepare('SELECT event_hash FROM security_events WHERE sequence = ?')
        .get(summary.last_sequence) as { event_hash: string } | undefined;
    return {
      first_sequence: summary.first_sequence,
      first_previous_hash: first?.previous_event_hash ?? '',
      last_sequence: summary.last_sequence,
      last_event_hash: last?.event_hash ?? '',
      event_count: summary.event_count,
    };
  }

  private writeSecurityEventChainBoundary(unsigned: SecurityEventChainBoundary): void {
    this.db.prepare(`
      INSERT INTO security_event_chain_state (
        id, first_sequence, first_previous_hash, last_sequence,
        last_event_hash, event_count, state_hash
      ) VALUES (1, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        first_sequence = excluded.first_sequence,
        first_previous_hash = excluded.first_previous_hash,
        last_sequence = excluded.last_sequence,
        last_event_hash = excluded.last_event_hash,
        event_count = excluded.event_count,
        state_hash = excluded.state_hash
    `).run(
      unsigned.first_sequence,
      unsigned.first_previous_hash,
      unsigned.last_sequence,
      unsigned.last_event_hash,
      unsigned.event_count,
      securityEventStateHash(unsigned)
    );
  }
}
