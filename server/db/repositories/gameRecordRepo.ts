import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';

export type GameType = 'quick_choice';

export interface GameChoiceEntry {
  axis: string;
  left: string;
  right: string;
  picked: string | null;
  side: 'left' | 'right' | 'timeout';
  elapsedMs: number;
}

export interface RecordGameResultInput {
  gameType: GameType;
  userId?: string | null;
  deviceId: string;
  avgElapsedMs: number;
  rightCount: number;
  verdict: string;
  choices: GameChoiceEntry[];
  nowMs?: number;
}

export interface GameRecordRow {
  id: string;
  game_type: GameType;
  user_id: string | null;
  device_id: string;
  avg_elapsed_ms: number | null;
  right_count: number | null;
  verdict: string | null;
  choices_json: string;
  created_at: string;
  created_at_ms: number;
  email?: string | null;
}

export interface GameRecordItem {
  id: string;
  gameType: GameType;
  userId: string | null;
  email: string | null;
  deviceId: string;
  avgElapsedMs: number;
  rightCount: number;
  verdict: string;
  choices: GameChoiceEntry[];
  createdAt: string;
}

export interface GamePairStat {
  axis: string;
  left: string;
  right: string;
  leftCount: number;
  rightCount: number;
  timeoutCount: number;
  avgElapsedMs: number;
}

export interface GameRecordSummary {
  totalRecords: number;
  uniqueDevices: number;
  avgElapsedMs: number;
  pairStats: GamePairStat[];
}

function safeParseChoices(raw: string): GameChoiceEntry[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as GameChoiceEntry[]) : [];
  } catch {
    return [];
  }
}

function mapRow(row: GameRecordRow): GameRecordItem {
  return {
    id: row.id,
    gameType: row.game_type,
    userId: row.user_id,
    email: row.email ?? null,
    deviceId: row.device_id,
    avgElapsedMs: row.avg_elapsed_ms ?? 0,
    rightCount: row.right_count ?? 0,
    verdict: row.verdict ?? '',
    choices: safeParseChoices(row.choices_json),
    createdAt: row.created_at,
  };
}

export class GameRecordRepo {
  constructor(private readonly db: Database.Database) {}

  record(input: RecordGameResultInput): GameRecordItem {
    const nowMs = typeof input.nowMs === 'number' && Number.isFinite(input.nowMs) ? input.nowMs : Date.now();
    const createdAt = new Date(nowMs).toISOString();
    const id = `gmr_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const row: GameRecordRow = {
      id,
      game_type: input.gameType,
      user_id: input.userId ?? null,
      device_id: input.deviceId.slice(0, 120),
      avg_elapsed_ms: Math.max(0, Math.round(input.avgElapsedMs)),
      right_count: Math.max(0, Math.trunc(input.rightCount)),
      verdict: input.verdict.slice(0, 200),
      choices_json: JSON.stringify(input.choices.slice(0, 12)),
      created_at: createdAt,
      created_at_ms: nowMs,
    };

    this.db
      .prepare(
        `INSERT INTO game_records (
          id, game_type, user_id, device_id, avg_elapsed_ms, right_count,
          verdict, choices_json, created_at, created_at_ms
        ) VALUES (
          @id, @game_type, @user_id, @device_id, @avg_elapsed_ms, @right_count,
          @verdict, @choices_json, @created_at, @created_at_ms
        )`
      )
      .run(row);

    return mapRow(row);
  }

  list(params: {
    gameType: GameType;
    search?: string;
    limit: number;
    offset: number;
  }): { items: GameRecordItem[]; total: number; summary: GameRecordSummary } {
    const clauses = ['g.game_type = @gameType'];
    const args: Record<string, string | number> = { gameType: params.gameType };

    if (params.search && params.search.trim()) {
      clauses.push('(g.device_id LIKE @search OR g.verdict LIKE @search OR u.email LIKE @search)');
      args.search = `%${params.search.trim()}%`;
    }

    const whereSql = `WHERE ${clauses.join(' AND ')}`;
    const totalRow = this.db
      .prepare(
        `SELECT COUNT(*) AS count
         FROM game_records g
         LEFT JOIN users u ON u.id = g.user_id
         ${whereSql}`
      )
      .get(args) as { count: number } | undefined;

    const rows = this.db
      .prepare(
        `SELECT g.*, u.email AS email
         FROM game_records g
         LEFT JOIN users u ON u.id = g.user_id
         ${whereSql}
         ORDER BY g.created_at_ms DESC
         LIMIT @limit OFFSET @offset`
      )
      .all({ ...args, limit: params.limit, offset: params.offset }) as GameRecordRow[];

    const summaryRow = this.db
      .prepare(
        `SELECT COUNT(*) AS total_records,
                COUNT(DISTINCT device_id) AS unique_devices,
                AVG(avg_elapsed_ms) AS avg_elapsed_ms
         FROM game_records
         WHERE game_type = ?`
      )
      .get(params.gameType) as {
        total_records: number;
        unique_devices: number;
        avg_elapsed_ms: number | null;
      } | undefined;

    // 聚合最近 500 局的词对选择倾向（有界计算，避免全表扫大 JSON）
    const sampleRows = this.db
      .prepare(
        `SELECT choices_json FROM game_records
         WHERE game_type = ?
         ORDER BY created_at_ms DESC
         LIMIT 500`
      )
      .all(params.gameType) as { choices_json: string }[];

    const pairMap = new Map<
      string,
      {
        axis: string;
        left: string;
        right: string;
        leftCount: number;
        rightCount: number;
        timeoutCount: number;
        elapsedSum: number;
        elapsedCount: number;
      }
    >();

    for (const s of sampleRows) {
      const choices = safeParseChoices(s.choices_json);
      for (const c of choices) {
        if (!c || !c.axis || !c.left || !c.right) continue;
        const key = `${c.axis}|${c.left}|${c.right}`;
        let entry = pairMap.get(key);
        if (!entry) {
          entry = {
            axis: c.axis,
            left: c.left,
            right: c.right,
            leftCount: 0,
            rightCount: 0,
            timeoutCount: 0,
            elapsedSum: 0,
            elapsedCount: 0,
          };
          pairMap.set(key, entry);
        }
        if (c.side === 'left') entry.leftCount += 1;
        else if (c.side === 'right') entry.rightCount += 1;
        else entry.timeoutCount += 1;
        if (typeof c.elapsedMs === 'number' && Number.isFinite(c.elapsedMs)) {
          entry.elapsedSum += c.elapsedMs;
          entry.elapsedCount += 1;
        }
      }
    }

    const pairStats: GamePairStat[] = [...pairMap.values()].map((e) => ({
      axis: e.axis,
      left: e.left,
      right: e.right,
      leftCount: e.leftCount,
      rightCount: e.rightCount,
      timeoutCount: e.timeoutCount,
      avgElapsedMs: e.elapsedCount > 0 ? Math.round(e.elapsedSum / e.elapsedCount) : 0,
    }));

    return {
      items: rows.map(mapRow),
      total: totalRow?.count ?? 0,
      summary: {
        totalRecords: summaryRow?.total_records ?? 0,
        uniqueDevices: summaryRow?.unique_devices ?? 0,
        avgElapsedMs: Math.round(summaryRow?.avg_elapsed_ms ?? 0),
        pairStats,
      },
    };
  }

  listByUser(userId: string, limit = 10): GameRecordItem[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM game_records
         WHERE user_id = ?
         ORDER BY created_at_ms DESC
         LIMIT ?`
      )
      .all(userId, limit) as GameRecordRow[];
    return rows.map(mapRow);
  }
}
