import os from 'node:os';
import process from 'node:process';
import v8 from 'node:v8';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';
import { getRawDatabase } from '../db/connection.js';
import type { SystemHistoryPoint, SystemMetricsReport } from '../../shared/apiContracts.js';

export type { SystemHistoryPoint, SystemMetricsReport };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);


function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  const val = bytes / Math.pow(1024, i);
  return `${val.toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
}

// Event loop lag measurement
export function measureEventLoopLag(): Promise<number> {
  return new Promise((resolve) => {
    const start = process.hrtime.bigint();
    setImmediate(() => {
      const elapsedNs = Number(process.hrtime.bigint() - start);
      const lagMs = Math.max(0, elapsedNs / 1_000_000 - 0.2);
      resolve(Math.round(lagMs * 100) / 100);
    });
  });
}

// CPU usage tracking state
let lastCpuTime = Date.now();
let lastCpuUsage = process.cpuUsage();
const HISTORY_MAX_LEN = 30;
const historyRingBuffer: SystemHistoryPoint[] = [];

function sampleProcessCpu(): number {
  const now = Date.now();
  const deltaMs = Math.max(1, now - lastCpuTime);
  const deltaUsage = process.cpuUsage(lastCpuUsage);

  lastCpuTime = now;
  lastCpuUsage = process.cpuUsage();

  const numCores = Math.max(1, os.cpus().length);
  // (user + system) in microseconds → convert to ms: / 1000
  const cpuPercent = ((deltaUsage.user + deltaUsage.system) / (deltaMs * 1000 * numCores)) * 100;
  return Math.min(100, Math.max(0, Math.round(cpuPercent * 100) / 100));
}

function getSafeFileSize(filePath: string): number {
  try {
    if (filePath === ':memory:' || !fs.existsSync(filePath)) return 0;
    const stat = fs.statSync(filePath);
    return stat.size;
  } catch {
    return 0;
  }
}

export async function collectSystemMetrics(): Promise<SystemMetricsReport> {
  const timestamp = new Date().toISOString();
  const memUsage = process.memoryUsage();
  const v8Stats = v8.getHeapStatistics();
  const totalSysMem = os.totalmem();
  const freeSysMem = os.freemem();
  const usedSysMem = Math.max(0, totalSysMem - freeSysMem);
  const sysMemPercent = Math.round((usedSysMem / totalSysMem) * 10000) / 100;
  // 堆使用率必须相对 V8 堆运行上限（heap_size_limit）计算；heapTotal 只是“当前已提交”，
  // V8 按需提交内存，heapUsed/heapTotal 长期在 70%~95% 区间，用它做告警阈值会持续误报。
  const heapLimitUsagePercent = Math.round((memUsage.heapUsed / v8Stats.heap_size_limit) * 10000) / 100;
  const heapCommittedPercent = Math.round((memUsage.heapUsed / memUsage.heapTotal) * 10000) / 100;
  const processMemOfSysPercent = Math.round((memUsage.rss / totalSysMem) * 10000) / 100;

  const processCpu = sampleProcessCpu();
  const lagMs = await measureEventLoopLag();

  // Evaluate memory health
  // pm2 在 RSS 达到 400MB 时会重启进程（ecosystem.config.cjs 的 max_memory_restart），
  // 告警线因此对齐这个重启阈值，而不是远高于它、在本机永远不会触发的固定值。
  const PM2_RESTART_LIMIT_BYTES = 400 * 1024 * 1024;
  let memStatus: 'normal' | 'warning' | 'critical' = 'normal';
  if (heapLimitUsagePercent >= 90 || memUsage.rss >= PM2_RESTART_LIMIT_BYTES * 0.9) {
    memStatus = 'critical';
  } else if (heapLimitUsagePercent >= 75 || memUsage.rss >= PM2_RESTART_LIMIT_BYTES * 0.75) {
    memStatus = 'warning';
  }

  // Event loop status
  let eventLoopStatus: 'healthy' | 'busy' | 'stalled' = 'healthy';
  if (lagMs >= 100) {
    eventLoopStatus = 'stalled';
  } else if (lagMs >= 25) {
    eventLoopStatus = 'busy';
  }

  // Database and storage metrics
  const DATA_DIR = path.join(__dirname, '..', 'data');
  const dbFile = config.databaseFile === ':memory:'
    ? ':memory:'
    : path.resolve(config.databaseFile ?? path.join(DATA_DIR, 'database.sqlite'));

  const dbSizeBytes = getSafeFileSize(dbFile);
  const walSizeBytes = getSafeFileSize(`${dbFile}-wal`);

  let totalDossiers = 0;
  let totalUsers = 0;
  let totalEchoes = 0;
  let totalTasks = 0;

  try {
    const rawDb = getRawDatabase();
    totalDossiers = (rawDb.prepare('SELECT COUNT(*) as c FROM dossiers').get() as { c: number })?.c ?? 0;
    totalUsers = (rawDb.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number })?.c ?? 0;
    totalEchoes = (rawDb.prepare('SELECT COUNT(*) as c FROM echo_whispers').get() as { c: number })?.c ?? 0;
    totalTasks = (rawDb.prepare('SELECT COUNT(*) as c FROM user_tasks').get() as { c: number })?.c ?? 0;
  } catch {
    // If DB is busy or query fails, leave counts at 0
  }

  // GeoIP database presence check
  const geoIpPath = path.join(DATA_DIR, 'geo');
  const geoIpExists = fs.existsSync(geoIpPath);

  // Overall system health
  let overallStatus: 'healthy' | 'warning' | 'critical' = 'healthy';
  if (memStatus === 'critical' || eventLoopStatus === 'stalled') {
    overallStatus = 'critical';
  } else if (memStatus === 'warning' || eventLoopStatus === 'busy' || sysMemPercent > 85) {
    overallStatus = 'warning';
  }

  // Update rolling history
  const point: SystemHistoryPoint = {
    timestamp,
    heapUsedMB: Math.round((memUsage.heapUsed / (1024 * 1024)) * 10) / 10,
    rssMB: Math.round((memUsage.rss / (1024 * 1024)) * 10) / 10,
    processCpuPercent: processCpu,
    systemMemoryUsagePercent: sysMemPercent,
  };

  historyRingBuffer.push(point);
  if (historyRingBuffer.length > HISTORY_MAX_LEN) {
    historyRingBuffer.shift();
  }

  const cpus = os.cpus();
  const cpuModel = cpus[0]?.model || 'Generic CPU';
  const cpuSpeed = cpus[0]?.speed || 0;

  return {
    timestamp,
    server: {
      pid: process.pid,
      uptimeSeconds: Math.round(process.uptime()),
      osUptimeSeconds: Math.round(os.uptime()),
      nodeVersion: process.version,
      v8Version: process.versions.v8,
      platform: process.platform,
      arch: process.arch,
      osType: os.type(),
      osRelease: os.release(),
      environment: config.nodeEnv,

      cpu: {
        cores: cpus.length,
        model: cpuModel,
        speedMHz: cpuSpeed,
        loadAvg: os.loadavg() as [number, number, number],
        processCpuPercent: processCpu,
      },

      systemMemory: {
        totalBytes: totalSysMem,
        freeBytes: freeSysMem,
        usedBytes: usedSysMem,
        usagePercent: sysMemPercent,
        totalFormatted: formatBytes(totalSysMem),
        usedFormatted: formatBytes(usedSysMem),
        freeFormatted: formatBytes(freeSysMem),
      },

      processMemory: {
        rss: memUsage.rss,
        heapTotal: memUsage.heapTotal,
        heapUsed: memUsage.heapUsed,
        external: memUsage.external,
        arrayBuffers: memUsage.arrayBuffers,
        heapLimitUsagePercent,
        heapCommittedPercent,
        processMemoryOfSystemPercent: processMemOfSysPercent,
        rssFormatted: formatBytes(memUsage.rss),
        heapTotalFormatted: formatBytes(memUsage.heapTotal),
        heapUsedFormatted: formatBytes(memUsage.heapUsed),
        status: memStatus,
      },

      v8Heap: {
        heapSizeLimit: v8Stats.heap_size_limit,
        totalAvailableSize: v8Stats.total_available_size,
        totalPhysicalSize: v8Stats.total_physical_size,
        mallocedMemory: v8Stats.malloced_memory,
        peakMallocedMemory: v8Stats.peak_malloced_memory,
      },

      eventLoop: {
        lagMs,
        status: eventLoopStatus,
      },

      storage: {
        dbSizeBytes,
        dbSizeFormatted: formatBytes(dbSizeBytes),
        walSizeBytes,
        walSizeFormatted: formatBytes(walSizeBytes),
        totalDossiers,
        totalUsers,
        totalEchoes,
        totalTasks,
      },

      environmentChecks: {
        database: {
          status: 'healthy',
          inMemory: config.databaseFile === ':memory:',
          path: dbFile === ':memory:' ? ':memory:' : path.basename(dbFile),
        },
        llmProvider: {
          status: config.llmApiKey ? 'configured' : 'default_fallback',
          provider: config.llmBaseUrl.includes('deepseek') ? 'DeepSeek' : 'OpenAI/Compatible',
          model: config.llmModel,
          hasCustomApiKey: Boolean(config.llmApiKey),
        },
        sentry: {
          enabled: Boolean(config.sentryDsn),
        },
        geoIpDatabase: {
          status: geoIpExists ? 'loaded' : 'unavailable',
        },
        overallStatus,
      },

      history: [...historyRingBuffer],
    },
  };
}
