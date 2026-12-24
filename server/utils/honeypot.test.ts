import Database from 'better-sqlite3';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Request, Response, NextFunction } from 'express';
import { createAdminApp } from '../app.js';
import { DatabaseFacade, db } from '../db/index.js';
import {
  HoneypotManager,
  honeypotManager,
  honeypotMiddleware,
  normalizeTrapPath,
  type HoneypotBanStore,
} from './honeypot.js';

const adminApp = createAdminApp();
const ADMIN_TOKEN = 'test-only-admin-token';

function databaseStore(facade: DatabaseFacade): HoneypotBanStore {
  return {
    get: (ipKey) => facade.getHoneypotBan(ipKey),
    register: (input) => facade.registerHoneypotTrigger(input),
    delete: (ipKey) => facade.deleteHoneypotBan(ipKey),
    countActive: (nowMs) => facade.countActiveHoneypotBans(nowMs),
    clear: () => facade.clearHoneypotBans(),
    pruneExpired: (cutoffMs) => {
      facade.pruneExpiredHoneypotBans(cutoffMs);
    },
  };
}

describe('HoneypotManager', () => {
  let manager: HoneypotManager;

  beforeEach(() => {
    manager = new HoneypotManager(20);
  });

  it('normalizes encoded, double-slash, dot-segment, and trailing-slash probes', () => {
    expect(normalizeTrapPath('/%2eenv')).toBe('/.env');
    expect(normalizeTrapPath('/%252eenv/')).toBe('/.env');
    expect(normalizeTrapPath('//foo/../.git/config')).toBe('/.git/config');
    expect(normalizeTrapPath('/./config.json/')).toBe('/config.json');

    for (const path of [
      '/.env', '/%2eenv', '/%252eenv', '//.env', '/./.env', '/.env/', '/.env.production',
      '/.git/config', '/%2egit/config', '/.aws/credentials',
      '/config.yaml', '/config.json/', '/dump.tar.gz', '/phpmyadmin/index.php', '/wp-login.php',
      '/actuator/health', '/eval-stdin', '/shell.php', '/api/internal/debug',
      '/api/admin/raw-sql', '/api/v1/system-dump',
    ]) {
      expect(manager.isHoneypotPath(path)).toBe(true);
    }
    for (const path of [
      '/', '/api/banks', '/api/tasks', '/api/auth/login',
      '/api/analyze-dossier', '/articles/contrast-confession.html', '/sitemap.xml',
    ]) {
      expect(manager.isHoneypotPath(path)).toBe(false);
    }
  });

  it('temporarily bans once, escalates permanently on the third trigger, and avoids repeat DB writes after permanent ban', async () => {
    const badIp = '203.0.113.195';
    expect(await manager.isIpBlocked(badIp)).toBe(false);

    const first = await manager.registerHit(badIp, '/.env', 'scanner/1');
    expect(first?.record.triggerCount).toBe(1);
    expect(first?.record.permanent).toBe(false);
    expect(first?.justEscalated).toBe(false);
    const firstBannedAt = first?.record.bannedAt;

    const second = await manager.registerHit(badIp, '/.git/config', 'scanner/1');
    expect(second?.record.triggerCount).toBe(2);
    expect(second?.record.bannedAt).toBe(firstBannedAt);

    const third = await manager.registerHit(badIp, '/wp-login.php', 'scanner/1');
    expect(third?.record.triggerCount).toBe(3);
    expect(third?.record.permanent).toBe(true);
    expect(third?.justEscalated).toBe(true);
    expect(third?.record.bannedUntil).toBeNull();

    // 永久封禁后的重复探测必须短路，不再递增计数或重复触发升级告警
    const fourth = await manager.registerHit(badIp, '/.env.production', 'scanner/2');
    expect(fourth?.alreadyPermanent).toBe(true);
    expect(fourth?.justEscalated).toBe(false);
    expect(fourth?.record.triggerCount).toBe(3);

    expect(await manager.unbanIp(badIp)).toBe(true);
    expect(await manager.isIpBlocked(badIp)).toBe(false);
  });

  it('resets temporary trigger count after decay window and preserves loopback whitelist', async () => {
    const rawDb = new Database(':memory:');
    const facade = new DatabaseFacade(rawDb);
    const decayManager = new HoneypotManager(5, databaseStore(facade), 3, 1_000);
    const ip = '198.51.100.10';

    const hit1 = await decayManager.registerHit(ip, '/.env');
    expect(hit1?.record.triggerCount).toBe(1);

    // 模拟 2 秒前（超出 1 秒衰减窗）的历史记录
    const oldIso = new Date(Date.now() - 2_000).toISOString();
    rawDb.prepare('UPDATE honeypot_bans SET updated_at = ?, banned_until = ? WHERE ip_address = ?')
      .run(oldIso, Date.now() - 1_000, ip);
    await decayManager.isIpBlocked(ip);

    const hitAfterDecay = await decayManager.registerHit(ip, '/.git/config');
    expect(hitAfterDecay?.record.triggerCount).toBe(1);
    expect(hitAfterDecay?.record.permanent).toBe(false);

    for (const localIp of ['127.0.0.1', '::1', 'localhost', 'unknown-ip']) {
      expect(await decayManager.banIp(localIp, '/.env')).toBeNull();
      expect(await decayManager.isIpBlocked(localIp)).toBe(false);
    }
    rawDb.close();
  });

  it('shares persisted bans across manager instances and retains the attack IP for auditing', async () => {
    const rawDb = new Database(':memory:');
    const facade1 = new DatabaseFacade(rawDb);
    const facade2 = new DatabaseFacade(rawDb);
    const manager1 = new HoneypotManager(60_000, databaseStore(facade1));
    const manager2 = new HoneypotManager(60_000, databaseStore(facade2));
    const badIp = '198.51.100.77';

    await manager1.banIp(badIp, '/.env');
    expect(await manager2.isIpBlocked(badIp)).toBe(true);

    const persisted = rawDb.prepare('SELECT ip_key, ip_address FROM honeypot_bans').get() as {
      ip_key: string;
      ip_address: string;
    };
    expect(persisted.ip_key).not.toContain(badIp);
    expect(persisted.ip_key).toHaveLength(64);
    expect(persisted.ip_address).toBe(badIp);
    rawDb.close();
  });
});

describe('honeypotMiddleware & /api/admin/honeypot', () => {
  let res: Partial<Response>;
  let next: NextFunction;

  beforeEach(async () => {
    await honeypotManager.clear();
    await db.clearSecurityEvents();
    next = vi.fn() as unknown as NextFunction;
    res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
    };
  });

  it('passes normal requests and blocks a trapped source on subsequent routes', async () => {
    const normalReq = {
      ip: '198.51.100.1',
      path: '/api/tasks',
      headers: { 'user-agent': 'Mozilla/5.0' },
      socket: {},
    } as unknown as Request;
    await honeypotMiddleware(normalReq, res as Response, next);
    expect(next).toHaveBeenCalledOnce();

    vi.clearAllMocks();
    const attackerIp = '198.51.100.99';
    const probeReq = {
      ip: attackerIp,
      path: '/%2eenv',
      method: 'GET',
      headers: { 'user-agent': 'curl/7.68.0' },
      socket: {},
    } as unknown as Request;
    await honeypotMiddleware(probeReq, res as Response, next);
    expect(res.status).toHaveBeenCalledWith(404);

    vi.clearAllMocks();
    const blockedReq = {
      ip: attackerIp,
      path: '/api/tasks',
      method: 'GET',
      headers: { 'user-agent': 'Mozilla/5.0' },
      socket: {},
    } as unknown as Request;
    await honeypotMiddleware(blockedReq, res as Response, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('records only one critical event on escalation to permanent ban (no event spam on 4th+ hits)', async () => {
    const attackerIp = '198.51.100.111';
    for (const path of ['/.env', '/.git/config', '/wp-login.php', '/api/debug/status', '/.env']) {
      const req = {
        ip: attackerIp,
        path,
        method: 'GET',
        headers: { 'user-agent': 'persistent-scanner' },
        socket: {},
      } as unknown as Request;
      await honeypotMiddleware(req, res as Response, next);
    }

    await vi.waitFor(async () => {
      const events = await db.listSecurityEvents({
        eventType: 'honeypot_permanent_ban',
        limit: 10,
        offset: 0,
      });
      expect(events.total).toBe(1);
      expect(events.items[0].severity).toBe('critical');
      expect(JSON.parse(events.items[0].metadata_json).triggerCount).toBe(3);
    });
  });

  it('lists and unbans honeypot entries via authenticated admin endpoints and audits the unban', async () => {
    await honeypotManager.banIp('203.0.113.55', '/.env', 'scanner-ua');

    const unauth = await request(adminApp).get('/api/admin/honeypot');
    expect(unauth.status).toBe(401);

    const invalidKey = await request(adminApp)
      .delete('/api/admin/honeypot/not-a-valid-key')
      .set('x-admin-token', ADMIN_TOKEN);
    expect(invalidKey.status).toBe(400);

    const listed = await request(adminApp)
      .get('/api/admin/honeypot?scope=active&search=203.0.113.55')
      .set('x-admin-token', ADMIN_TOKEN);
    expect(listed.status).toBe(200);
    expect(listed.body.total).toBe(1);
    expect(listed.body.summary.tempTotal).toBe(1);
    const ipKey = listed.body.items[0].ipKey as string;

    const unbanned = await request(adminApp)
      .delete(`/api/admin/honeypot/${ipKey}`)
      .set('x-admin-token', ADMIN_TOKEN);
    expect(unbanned.status).toBe(200);
    expect(unbanned.body.deleted).toBe(true);
    expect(await honeypotManager.isIpBlocked('203.0.113.55')).toBe(false);

    const auditEvents = await db.listSecurityEvents({
      eventType: 'honeypot_unban',
      limit: 10,
      offset: 0,
    });
    expect(auditEvents.total).toBe(1);
  });
});
