import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAdminApp } from './app.js';
import { db, getRawDatabase } from './db.js';
import { callLlm } from './utils/llm.js';
import { extractProviderHost, sanitizeLlmErrorText, type LlmAttemptTelemetry } from './utils/llmLogSanitizer.js';

const app = createAdminApp();
const ADMIN_TOKEN = 'test-only-admin-token';

beforeEach(() => {
  getRawDatabase().exec('DELETE FROM llm_call_logs');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('llmLogSanitizer', () => {
  it('redacts bearer tokens, sk keys, and api_key pairs and extracts hostname only', () => {
    const raw =
      'upstream failed Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.abc key=sk-secret1234567890 api_key="my-secret"';
    const cleaned = sanitizeLlmErrorText(raw);
    expect(cleaned).not.toContain('eyJhbGciOiJIUzI1NiJ9');
    expect(cleaned).not.toContain('sk-secret1234567890');
    expect(cleaned).not.toContain('my-secret');
    expect(cleaned).toContain('[REDACTED]');

    expect(extractProviderHost('https://api.deepseek.com/v1?token=abc')).toBe('api.deepseek.com');
    expect(extractProviderHost('not-a-url')).toBeNull();
  });

  it('reports sanitized retry/error/success telemetry from callLlm', async () => {
    const attempts: LlmAttemptTelemetry[] = [];
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [{ message: { content: '' } }],
          usage: { prompt_tokens: 10, completion_tokens: 0, total_tokens: 10 },
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        text: async () => 'Invalid API key sk-should-never-appear-123456',
      } as Response);
    vi.stubGlobal('fetch', fetchMock);

    const result = await callLlm({
      messages: [{ role: 'user', content: '测试' }],
      onAttempt: (entry) => attempts.push(entry),
    });

    expect(result.ok).toBe(false);
    expect(result.httpStatus).toBe(401);
    expect(attempts).toHaveLength(2);
    expect(attempts[0].status).toBe('retry');
    expect(attempts[0].errorCode).toBe('empty_content');
    expect(attempts[1].status).toBe('error');
    expect(attempts[1].httpStatus).toBe(401);
    expect(attempts[1].errorMessage).not.toContain('sk-should-never-appear-123456');
    expect(attempts[1].errorMessage).toContain('sk-[REDACTED]');
  });
});

describe('GET / DELETE /api/admin/llm-logs', () => {
  it('requires valid admin token and validates query params', async () => {
    const noToken = await request(app).get('/api/admin/llm-logs');
    expect(noToken.status).toBe(401);

    const badToken = await request(app)
      .get('/api/admin/llm-logs')
      .set('x-admin-token', 'wrong-token');
    expect(badToken.status).toBe(403);

    const badQuery = await request(app)
      .get('/api/admin/llm-logs?status=bogus')
      .set('x-admin-token', ADMIN_TOKEN);
    expect(badQuery.status).toBe(400);
  });

  it('lists, filters, summarizes, and prunes old logs cleanly', async () => {
    const now = Date.now();
    const fortyDaysAgo = now - 40 * 24 * 60 * 60 * 1000;

    db.llmLogs.record({
      scene: 'dossier_analyze',
      status: 'success',
      providerHost: 'api.deepseek.com',
      model: 'deepseek-chat',
      durationMs: 1200,
      promptTokens: 200,
      completionTokens: 150,
      totalTokens: 350,
      dossierId: 'dos_ok',
      nowMs: now - 10_000,
    });
    db.llmLogs.record({
      scene: 'dossier_reanalyze',
      status: 'error',
      errorCode: 'http_error',
      errorMessage: 'LLM provider returned status 502: bad gateway',
      providerHost: 'api.deepseek.com',
      model: 'deepseek-chat',
      httpStatus: 502,
      attempt: 1,
      durationMs: 800,
      dossierId: 'dos_err',
      nowMs: now - 5_000,
    });
    db.llmLogs.record({
      scene: 'dossier_analyze',
      status: 'fallback',
      errorCode: 'http_error',
      errorMessage: 'LLM 调用失败，已落库兜底报告',
      providerHost: 'api.deepseek.com',
      model: 'deepseek-chat',
      durationMs: 800,
      dossierId: 'dos_err',
      nowMs: now - 4_000,
    });
    db.llmLogs.record({
      scene: 'interrogation_chat',
      status: 'error',
      errorCode: 'timeout',
      errorMessage: 'old timeout log',
      providerHost: 'api.deepseek.com',
      model: 'deepseek-chat',
      durationMs: 40_000,
      nowMs: fortyDaysAgo,
    });

    const recent = await request(app)
      .get('/api/admin/llm-logs?hours=24')
      .set('x-admin-token', ADMIN_TOKEN);
    expect(recent.status).toBe(200);
    expect(recent.body.total).toBe(3);
    expect(recent.body.summary.success).toBe(1);
    expect(recent.body.summary.error).toBe(1);
    expect(recent.body.summary.fallback).toBe(1);
    expect(recent.body.summary.totalTokens).toBe(350);

    const onlyError = await request(app)
      .get('/api/admin/llm-logs?hours=24&status=error&search=dos_err')
      .set('x-admin-token', ADMIN_TOKEN);
    expect(onlyError.status).toBe(200);
    expect(onlyError.body.total).toBe(1);
    expect(onlyError.body.items[0].httpStatus).toBe(502);
    // summary 不受 status 筛选干扰，仍能看到该窗口的全局成功率
    expect(onlyError.body.summary.success).toBe(1);

    const pruned = await request(app)
      .delete('/api/admin/llm-logs?olderThanDays=30')
      .set('x-admin-token', ADMIN_TOKEN);
    expect(pruned.status).toBe(200);
    expect(pruned.body.deleted).toBe(1);

    const allAfter = await request(app)
      .get('/api/admin/llm-logs?hours=all')
      .set('x-admin-token', ADMIN_TOKEN);
    expect(allAfter.body.total).toBe(3);
  });

  it('reports runtime env from /verify and 24h LLM error count (excluding low_credibility) from /pending-counts', async () => {
    const now = Date.now();
    db.llmLogs.record({
      scene: 'dossier_analyze',
      status: 'error',
      errorCode: 'timeout',
      nowMs: now - 10_000,
    });
    db.llmLogs.record({
      scene: 'dossier_analyze',
      status: 'fallback',
      errorCode: 'invalid_json',
      nowMs: now - 8_000,
    });
    // 防刷拦截降级不计入异常角标
    db.llmLogs.record({
      scene: 'dossier_analyze',
      status: 'fallback',
      errorCode: 'low_credibility',
      nowMs: now - 6_000,
    });
    // 超过 24h 的旧错误不计入
    db.llmLogs.record({
      scene: 'dossier_analyze',
      status: 'error',
      errorCode: 'http_error',
      nowMs: now - 25 * 60 * 60 * 1000,
    });

    const verify = await request(app)
      .post('/api/admin/verify')
      .set('x-admin-token', ADMIN_TOKEN)
      .send({});
    expect(verify.status).toBe(200);
    expect(typeof verify.body.env).toBe('string');
    expect(verify.body.env.length).toBeGreaterThan(0);

    const pending = await request(app)
      .get('/api/admin/pending-counts')
      .set('x-admin-token', ADMIN_TOKEN);
    expect(pending.status).toBe(200);
    expect(pending.body.pendingCounts.llmErrors24h).toBe(2);
  });
});
