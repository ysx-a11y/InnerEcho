import { type Migration, exec } from './types.js';

/**
 * v42：新增 LLM 调用日志表 llm_call_logs。
 *
 * 仅记录排障元数据（场景、状态、错误码、脱敏截断后的错误摘要、主机名、
 * 模型、HTTP 状态码、重试次、耗时、token 用量与关联业务 ID）。
 * 严禁写入 API Key、Authorization header、完整 prompt、问卷正文、图片 DataURL 或私密自白。
 */
export const migrationV42: Migration = {
  version: 42,
  up(database) {
    exec(
      database,
      `CREATE TABLE IF NOT EXISTS llm_call_logs (
        id TEXT PRIMARY KEY,
        scene TEXT NOT NULL,
        status TEXT NOT NULL,
        error_code TEXT,
        error_message TEXT,
        provider_host TEXT,
        model TEXT,
        http_status INTEGER,
        attempt INTEGER NOT NULL DEFAULT 1,
        duration_ms INTEGER NOT NULL DEFAULT 0,
        prompt_tokens INTEGER,
        completion_tokens INTEGER,
        total_tokens INTEGER,
        dossier_id TEXT,
        user_id TEXT,
        device_id TEXT,
        template_id TEXT,
        created_at TEXT NOT NULL,
        created_at_ms INTEGER NOT NULL
      )`
    );
    exec(
      database,
      'CREATE INDEX IF NOT EXISTS idx_llm_call_logs_created_ms ON llm_call_logs(created_at_ms DESC)'
    );
    exec(
      database,
      'CREATE INDEX IF NOT EXISTS idx_llm_call_logs_status_created ON llm_call_logs(status, created_at_ms DESC)'
    );
    exec(
      database,
      'CREATE INDEX IF NOT EXISTS idx_llm_call_logs_scene_created ON llm_call_logs(scene, created_at_ms DESC)'
    );
  },
};
