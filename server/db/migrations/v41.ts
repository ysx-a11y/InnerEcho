import { type Migration, all, exec } from './types.js';

const DOSSIER_INDEXES = [
  {
    column: 'depth_rating',
    name: 'idx_dossiers_depth_rating',
    ddl: 'CREATE INDEX IF NOT EXISTS idx_dossiers_depth_rating ON dossiers(depth_rating)',
  },
  {
    column: 'selected_shadow_tags',
    name: 'idx_dossiers_shadow_cover',
    ddl: 'CREATE INDEX IF NOT EXISTS idx_dossiers_shadow_cover ON dossiers(selected_shadow_tags, id)',
  },
] as const;

/**
 * v41：为公开统计大盘补覆盖索引。
 *
 * 生产 dossiers 仅约 340 行，但平均 ~360KB/行（头像 base64 与答题 JSON 内联），
 * 原实现里 `GROUP BY depth_rating` 与 `SELECT id, selected_shadow_tags` 都是
 * 全表扫描：每次要读完整 124MB 行记录，冷查询 110–140ms、接口冷启动 ~1.2s。
 *
 * 两个索引让上述聚合变成 index-only scan（实测 114ms→0.08ms、141ms→0.20ms），
 * 不改查询语义、不改行数据，也不影响写入正确性（每次写入仅多维护两个小索引）。
 *
 * 兼容性：极早期/测试用最小 schema 可能没有 dossiers 表或对应列，
 * 缺失时跳过建索引，不让迁移在非生产形状的库上硬失败。
 */
export const migrationV41: Migration = {
  version: 41,
  up(database) {
    const table = all<{ name: string }>(
      database,
      "SELECT name FROM sqlite_master WHERE type='table' AND name='dossiers'"
    );
    if (table.length === 0) return;

    const existingColumns = new Set(
      all<{ name: string }>(database, "PRAGMA table_info('dossiers')").map((column) => column.name)
    );
    for (const index of DOSSIER_INDEXES) {
      if (existingColumns.has(index.column)) {
        exec(database, index.ddl);
      }
    }
  },
};
