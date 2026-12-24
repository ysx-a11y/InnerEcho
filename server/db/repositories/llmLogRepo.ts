import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import type {
  AdminLlmCallLogContract,
  AdminLlmLogSummaryContract,
  LlmLogScene,
  LlmLogStatus,
} from '../../../shared/apiContracts.js';

export interface RecordLlmCallLogInput {
  scene: LlmLogScene;
  status: LlmLogStatus;
  errorCode?: string | null;
  errorMessage?: string | null;
  providerHost?: string | null;
  model?: string | null;
  httpStatus?: number | null;
  attempt?: number;
  durationMs?: number;
  promptTokens?: number | null;
  completionTokens?: number | null;
  totalTokens?: number | null;
  dossierId?: string | null;
  userId?: string | null;
  deviceId?: string | null;
  templateId?: string | null;
  nowMs?: number;
}

export interface LlmCallLogListParams {
  scene?: LlmLogScene;
  status?: LlmLogStatus;
  errorCode?: string;
  search?: string;
  sinceMs?: number;
  limit: number;
  offset: number;
}

interface LlmCallLogDbRow {
  id: string;
  scene: LlmLogScene;
  status: LlmLogStatus;
  error_code: string | null;
  error_message: string | null;
  provider_host: string | null;
  model: string | null;
  http_status: number | null;
  attempt: number;
  duration_ms: number;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  total_tokens: number | null;
  dossier_id: string | null;
  user_id: string | null;
  device_id: string | null;
  template_id: string | null;
  created_at: string;
  created_at_ms: number;
}

interface SummaryDbRow {
  total: number;
  success_count: number;
  error_count: number;
  fallback_count: number;
  retry_count: number;
  avg_duration_ms: number | null;
  total_tokens: number | null;
  last_error_at: string | null;
}

function mapRow(row: LlmCallLogDbRow): AdminLlmCallLogContract {
  return {
    id: row.id,
    scene: row.scene,
    status: row.status,
    errorCode: row.error_code,
    errorMessage: row.error_message,
    providerHost: row.provider_host,
    model: row.model,
    httpStatus: row.http_status,
    attempt: row.attempt,
    durationMs: row.duration_ms,
    promptTokens: row.prompt_tokens,
    completionTokens: row.completion_tokens,
    totalTokens: row.total_tokens,
    dossierId: row.dossier_id,
    userId: row.user_id,
    deviceId: row.device_id,
    templateId: row.template_id,
    createdAt: row.created_at,
  };
}

function clampNullableInt(val: number | null | undefined): number | null {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  return Math.max(0, Math.round(val));
}

function clipText(val: string | null | undefined, maxLen: number): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  return trimmed.length > maxLen ? `${trimmed.slice(0, maxLen)}…` : trimmed;
}

export class LlmLogRepo {
  private db: Database.Database;

  constructor(database: Database.Database) {
    this.db = database;
  }

  record(input: RecordLlmCallLogInput): AdminLlmCallLogContract {
    const nowMs = typeof input.nowMs === 'number' && Number.isFinite(input.nowMs) ? input.nowMs : Date.now();
    const createdAt = new Date(nowMs).toISOString();
    const id = `llm_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const row: LlmCallLogDbRow = {
      id,
      scene: input.scene,
      status: input.status,
      error_code: clipText(input.errorCode, 64),
      error_message: clipText(input.errorMessage, 500),
      provider_host: clipText(input.providerHost, 128),
      model: clipText(input.model, 128),
      http_status: clampNullableInt(input.httpStatus),
      attempt: Math.max(1, Math.trunc(input.attempt ?? 1)),
      duration_ms: Math.max(0, Math.round(input.durationMs ?? 0)),
      prompt_tokens: clampNullableInt(input.promptTokens),
      completion_tokens: clampNullableInt(input.completionTokens),
      total_tokens: clampNullableInt(input.totalTokens),
      dossier_id: clipText(input.dossierId, 100),
      user_id: clipText(input.userId, 100),
      device_id: clipText(input.deviceId, 120),
      template_id: clipText(input.templateId, 100),
      created_at: createdAt,
      created_at_ms: nowMs,
    };

    this.db
      .prepare(
        `INSERT INTO llm_call_logs (
          id, scene, status, error_code, error_message, provider_host, model,
          http_status, attempt, duration_ms, prompt_tokens, completion_tokens, total_tokens,
          dossier_id, user_id, device_id, template_id, created_at, created_at_ms
        ) VALUES (
          @id, @scene, @status, @error_code, @error_message, @provider_host, @model,
          @http_status, @attempt, @duration_ms, @prompt_tokens, @completion_tokens, @total_tokens,
          @dossier_id, @user_id, @device_id, @template_id, @created_at, @created_at_ms
        )`
      )
      .run(row);

    return mapRow(row);
  }

  list(params: LlmCallLogListParams): {
    items: AdminLlmCallLogContract[];
    total: number;
    summary: AdminLlmLogSummaryContract;
  } {
    const whereClauses: string[] = [];
    const args: Record<string, string | number> = {};

    if (params.scene) {
      whereClauses.push('scene = @scene');
      args.scene = params.scene;
    }
    if (params.status) {
      whereClauses.push('status = @status');
      args.status = params.status;
    }
    if (params.errorCode) {
      whereClauses.push('error_code = @errorCode');
      args.errorCode = params.errorCode;
    }
    if (typeof params.sinceMs === 'number' && Number.isFinite(params.sinceMs)) {
      whereClauses.push('created_at_ms >= @sinceMs');
      args.sinceMs = params.sinceMs;
    }
    if (params.search && params.search.trim()) {
      whereClauses.push(
        '(id LIKE @search OR model LIKE @search OR provider_host LIKE @search OR error_code LIKE @search OR error_message LIKE @search OR dossier_id LIKE @search OR user_id LIKE @search)'
      );
      args.search = `%${params.search.trim()}%`;
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
    const countRow = this.db
      .prepare(`SELECT COUNT(*) AS count FROM llm_call_logs ${whereSql}`)
      .get(args) as { count: number };

    const items = this.db
      .prepare(
        `SELECT * FROM llm_call_logs ${whereSql} ORDER BY created_at_ms DESC LIMIT @limit OFFSET @offset`
      )
      .all({ ...args, limit: params.limit, offset: params.offset }) as LlmCallLogDbRow[];

    // 概览统计仅按时间窗口与场景计算，方便筛选「仅看失败」时仍能看到全局成功率
    const summaryClauses: string[] = [];
    const summaryArgs: Record<string, string | number> = {};
    if (params.scene) {
      summaryClauses.push('scene = @scene');
      summaryArgs.scene = params.scene;
    }
    if (typeof params.sinceMs === 'number' && Number.isFinite(params.sinceMs)) {
      summaryClauses.push('created_at_ms >= @sinceMs');
      summaryArgs.sinceMs = params.sinceMs;
    }
    const summaryWhere = summaryClauses.length > 0 ? `WHERE ${summaryClauses.join(' AND ')}` : '';
    const summaryRow = this.db
      .prepare(
        `SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) AS success_count,
          SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) AS error_count,
          SUM(CASE WHEN status = 'fallback' THEN 1 ELSE 0 END) AS fallback_count,
          SUM(CASE WHEN status = 'retry' THEN 1 ELSE 0 END) AS retry_count,
          AVG(CASE WHEN duration_ms > 0 THEN duration_ms ELSE NULL END) AS avg_duration_ms,
          SUM(COALESCE(total_tokens, 0)) AS total_tokens,
          MAX(CASE WHEN status = 'error' THEN created_at ELSE NULL END) AS last_error_at
        FROM llm_call_logs ${summaryWhere}`
      )
      .get(summaryArgs) as SummaryDbRow;

    return {
      items: items.map(mapRow),
      total: countRow?.count ?? 0,
      summary: {
        total: summaryRow?.total ?? 0,
        success: summaryRow?.success_count ?? 0,
        error: summaryRow?.error_count ?? 0,
        fallback: summaryRow?.fallback_count ?? 0,
        retry: summaryRow?.retry_count ?? 0,
        avgDurationMs: Math.round(summaryRow?.avg_duration_ms ?? 0),
        totalTokens: summaryRow?.total_tokens ?? 0,
        lastErrorAt: summaryRow?.last_error_at ?? null,
      },
    };
  }

  countErrorsSince(sinceMs: number): number {
    const row = this.db
      .prepare(
        `SELECT COUNT(*) AS count FROM llm_call_logs
         WHERE created_at_ms >= ?
           AND (status = 'error' OR (status = 'fallback' AND COALESCE(error_code, '') != 'low_credibility'))`
      )
      .get(sinceMs) as { count: number };
    return row?.count ?? 0;
  }

  pruneOlderThanDays(days: number): number {
    const safeDays = Math.max(1, Math.min(365, Math.trunc(days)));
    const cutoffMs = Date.now() - safeDays * 24 * 60 * 60 * 1000;
    const info = this.db
      .prepare('DELETE FROM llm_call_logs WHERE created_at_ms < ?')
      .run(cutoffMs);
    return info.changes;
  }
}
