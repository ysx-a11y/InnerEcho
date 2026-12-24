import { type Migration, exec } from './types.js';

/**
 * v43：新增互动小游戏结果记录表 game_records。
 *
 * 用于留存「3 秒潜意识二选一」等产生真实倾向信号的互动玩法结果
 * （词对选择、反应耗时、判定摘要、可选 user_id 与设备标识）。
 * 不存储 IP、邮箱或其他敏感正文。
 */
export const migrationV43: Migration = {
  version: 43,
  up(database) {
    exec(
      database,
      `CREATE TABLE IF NOT EXISTS game_records (
        id TEXT PRIMARY KEY,
        game_type TEXT NOT NULL,
        user_id TEXT,
        device_id TEXT NOT NULL,
        avg_elapsed_ms INTEGER,
        right_count INTEGER,
        verdict TEXT,
        choices_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        created_at_ms INTEGER NOT NULL
      )`
    );
    exec(
      database,
      'CREATE INDEX IF NOT EXISTS idx_game_records_type_created ON game_records(game_type, created_at_ms DESC)'
    );
    exec(
      database,
      'CREATE INDEX IF NOT EXISTS idx_game_records_user ON game_records(user_id, created_at_ms DESC)'
    );
    exec(
      database,
      'CREATE INDEX IF NOT EXISTS idx_game_records_device ON game_records(device_id, created_at_ms DESC)'
    );
  },
};
