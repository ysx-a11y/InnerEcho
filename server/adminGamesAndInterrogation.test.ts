import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createAdminApp, createUserApp } from './app.js';
import { db, getRawDatabase } from './db.js';

const userApp = createUserApp();
const adminApp = createAdminApp();
const ADMIN_TOKEN = 'test-only-admin-token';

beforeEach(() => {
  const raw = getRawDatabase();
  raw.exec('DELETE FROM game_records');
  raw.exec('DELETE FROM interrogation_messages');
  raw.exec('DELETE FROM interrogation_sessions');
  raw.exec('DELETE FROM security_events');
  raw.exec('DELETE FROM security_event_chain_state');
});

describe('game records & audited interrogation transcript endpoints', () => {
  it('saves quick_choice game records, skips bots, and aggregates pairStats for admin', async () => {
    const payload = {
      gameType: 'quick_choice',
      avgElapsedMs: 850,
      rightCount: 2,
      verdict: '你在秩序与越界之间保持平衡。',
      choices: [
        { axis: '权责本能', left: '掌控', right: '失控', picked: '失控', side: 'right', elapsedMs: 700 },
        { axis: '面具裂痕', left: '体面', right: '坠落', picked: '体面', side: 'left', elapsedMs: 1000 },
      ],
    };

    const botRes = await request(userApp)
      .post('/api/games/records')
      .set('X-Device-Id', 'dev_bot_1')
      .set('User-Agent', 'Googlebot/2.1')
      .send(payload);
    expect(botRes.status).toBe(200);
    expect(botRes.body.recorded).toBe(false);

    const badRes = await request(userApp)
      .post('/api/games/records')
      .set('X-Device-Id', 'dev_game_1')
      .send({ ...payload, gameType: 'unknown' });
    expect(badRes.status).toBe(400);

    const saveRes = await request(userApp)
      .post('/api/games/records')
      .set('X-Device-Id', 'dev_game_1')
      .set('User-Agent', 'Mozilla/5.0')
      .send(payload);
    expect(saveRes.status).toBe(200);
    expect(saveRes.body.recorded).toBe(true);

    const unauth = await request(adminApp).get('/api/admin/games/records');
    expect(unauth.status).toBe(401);

    const adminRes = await request(adminApp)
      .get('/api/admin/games/records?gameType=quick_choice')
      .set('x-admin-token', ADMIN_TOKEN);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.total).toBe(1);
    expect(adminRes.body.summary.avgElapsedMs).toBe(850);
    expect(adminRes.body.summary.pairStats).toHaveLength(2);
    expect(adminRes.body.summary.pairStats[0]).toMatchObject({
      axis: '权责本能',
      leftCount: 0,
      rightCount: 1,
    });
  });

  it('returns interrogation transcript and summary to admin and writes an audit event', async () => {
    const session = db.interrogation.createSession('usr_itr_test');
    db.interrogation.appendExchange({
      sessionId: session.id,
      userId: 'usr_itr_test',
      userContent: '我平时都很克制。',
      assistantContent: '那是什么让你偏偏今晚想卸下防备？',
      maxTurns: 5,
    });
    db.interrogation.setSummary(session.id, 'usr_itr_test', '核心矛盾：白昼高度自控，夜里渴望松手。');

    const unauth = await request(adminApp).get(`/api/admin/interrogation/sessions/${session.id}`);
    expect(unauth.status).toBe(401);

    const missing = await request(adminApp)
      .get('/api/admin/interrogation/sessions/itr_nonexistent')
      .set('x-admin-token', ADMIN_TOKEN);
    expect(missing.status).toBe(404);

    const detail = await request(adminApp)
      .get(`/api/admin/interrogation/sessions/${session.id}`)
      .set('x-admin-token', ADMIN_TOKEN);
    expect(detail.status).toBe(200);
    expect(detail.body.session.summary).toContain('核心矛盾');
    expect(detail.body.messages).toHaveLength(2);

    const audit = await db.listSecurityEvents({
      eventType: 'interrogation_transcript_read',
      limit: 10,
      offset: 0,
    });
    expect(audit.total).toBe(1);
    expect(audit.items[0].target_id).toBe(session.id);
  });
});
