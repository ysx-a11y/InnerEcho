import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { migrateDatabase } from '../migrations.js';
import { DossierRepo } from './dossierRepo.js';
import type { FullDossierData, LlmAnalysisJson } from '../../types.js';

const openDatabases: Database.Database[] = [];

afterEach(() => {
  for (const database of openDatabases.splice(0)) {
    try {
      database.close();
    } catch {
      // ignore
    }
  }
});

function createRepo(): DossierRepo {
  const database = new Database(':memory:');
  openDatabases.push(database);
  // 与 server/db/connection.ts 的初始化口径一致：内存测试库不校验外键，
  // 便于直接以测试 user_id 写入卷宗，无需额外造 users 行。
  database.pragma('foreign_keys = OFF');
  migrateDatabase(database);
  return new DossierRepo(database);
}

const FIRST_PHOTO = 'data:image/png;base64,AAAA';
const SECOND_PHOTO = 'data:image/png;base64,BBBB';

function sampleDossier(): FullDossierData {
  return {
    chapter1: {
      nickname: '摘要测试者',
      occupation: '建筑师',
      personaTrait: '冷静自持',
      age: '29',
      maritalStatus: '未婚',
      hasBoyfriend: '无',
      avatarUrls: [FIRST_PHOTO, SECOND_PHOTO],
      avatarUrl: FIRST_PHOTO,
      surfaceTrait: '人前理性克制',
      innerDesire: '渴望被看穿',
    },
    chapter2: {
      boundaryText: '边界一',
      fantasyText: '幻想一',
      relationPreference: '深度契约',
      awakeningMoment: '某个瞬间',
    },
    chapter3: { secretWords: '暗号一', secretRule: '规则一' },
    depthRating: 'deep',
    selectedShadowTags: ['角色倒错', '深度臣服'],
  };
}

const SAMPLE_ANALYSIS: LlmAnalysisJson = {
  credibilityScore: 90,
  credibilityLevel: 'high',
  archetypeTitle: '暗夜执笔者',
  archetypeSubtitle: '在理智与失控中漫游',
  dominanceIndex: 75,
  submissionIndex: 60,
  restraintIndex: 85,
  sensoryThreshold: 80,
  personaDeconstruction: '外在理性克制',
  shadowDeconstruction: '内在渴望被看穿',
  psychologicalSublimation: '接纳双面自我',
  resonanceKeywords: ['支配', '臣服'],
};

describe('DossierRepo 列表摘要', () => {
  it('只回卡片所需字段：首图 + 摘要指标，不回私密原文与全量照片', async () => {
    const repo = createRepo();
    await repo.saveDossier('user-light-summary', null, sampleDossier(), SAMPLE_ANALYSIS);

    const [summary] = await repo.listDossierSummariesByUserId('user-light-summary');
    expect(summary).toBeTruthy();
    expect(summary.chapter1?.nickname).toBe('摘要测试者');
    expect(summary.chapter1?.occupation).toBe('建筑师');
    expect(summary.chapter1?.personaTrait).toBe('冷静自持');
    // 卡片只用首图：列表不再回传全部照片
    expect(summary.chapter1?.avatarUrl).toBe(FIRST_PHOTO);
    expect(summary.chapter1?.avatarUrls).toEqual([FIRST_PHOTO]);
    // 私密原文不下发
    expect(summary.chapter1?.innerDesire).toBeUndefined();
    expect(summary.chapter1?.surfaceTrait).toBeUndefined();
    // 卡片需要的称号与四维指标保留
    expect(summary.archetypeTitle).toBe('暗夜执笔者');
    expect(summary.archetypeSubtitle).toBe('在理智与失控中漫游');
    expect(summary.dominanceIndex).toBe(75);
    expect(summary.submissionIndex).toBe(60);
    expect(summary.restraintIndex).toBe(85);
    expect(summary.sensoryThreshold).toBe(80);
    expect(summary.depthRating).toBe('deep');
    expect(summary.selectedShadowTags).toEqual(['角色倒错', '深度臣服']);
  });

  it('最新卷宗摘要仍保持完整第一章（登录恢复与卡片工坊依赖）', async () => {
    const repo = createRepo();
    await repo.saveDossier('user-latest-summary', null, sampleDossier(), SAMPLE_ANALYSIS);

    const latest = await repo.getLatestDossierSummaryByUserId('user-latest-summary');
    expect(latest?.chapter1?.innerDesire).toBe('渴望被看穿');
    expect(latest?.chapter1?.avatarUrls).toEqual([FIRST_PHOTO, SECOND_PHOTO]);
  });
});
