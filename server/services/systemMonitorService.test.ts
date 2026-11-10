import { describe, it, expect } from 'vitest';
import { collectSystemMetrics, measureEventLoopLag } from './systemMonitorService.js';

describe('systemMonitorService', () => {
  it('measures event loop lag smoothly', async () => {
    const lagMs = await measureEventLoopLag();
    expect(typeof lagMs).toBe('number');
    expect(lagMs).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(lagMs)).toBe(true);
  });

  it('collects comprehensive server, memory, storage, and environment metrics', async () => {
    const result = await collectSystemMetrics();
    expect(result).toBeDefined();
    expect(result.timestamp).toBeDefined();

    const { server } = result;
    // Process basic info
    expect(server.pid).toBeGreaterThan(0);
    expect(server.nodeVersion.startsWith('v')).toBe(true);
    expect(server.platform).toBeDefined();
    expect(server.arch).toBeDefined();

    // CPU Metrics
    expect(server.cpu.cores).toBeGreaterThanOrEqual(1);
    expect(typeof server.cpu.model).toBe('string');
    expect(server.cpu.processCpuPercent).toBeGreaterThanOrEqual(0);
    expect(server.cpu.processCpuPercent).toBeLessThanOrEqual(100);

    // System Memory
    expect(server.systemMemory.totalBytes).toBeGreaterThan(0);
    expect(server.systemMemory.usagePercent).toBeGreaterThanOrEqual(0);
    expect(server.systemMemory.usagePercent).toBeLessThanOrEqual(100);
    expect(typeof server.systemMemory.totalFormatted).toBe('string');

    // Process Memory
    expect(server.processMemory.rss).toBeGreaterThan(0);
    expect(server.processMemory.heapTotal).toBeGreaterThan(0);
    expect(server.processMemory.heapUsed).toBeGreaterThan(0);
    expect(server.processMemory.heapLimitUsagePercent).toBeGreaterThan(0);
    expect(server.processMemory.heapLimitUsagePercent).toBeLessThanOrEqual(100);
    expect(server.processMemory.heapCommittedPercent).toBeGreaterThan(0);
    expect(server.processMemory.heapCommittedPercent).toBeLessThanOrEqual(100);
    expect(['normal', 'warning', 'critical']).toContain(server.processMemory.status);

    // V8 Heap
    expect(server.v8Heap.heapSizeLimit).toBeGreaterThan(0);

    // Event Loop
    expect(['healthy', 'busy', 'stalled']).toContain(server.eventLoop.status);

    // Storage
    expect(server.storage.dbSizeBytes).toBeGreaterThanOrEqual(0);
    expect(typeof server.storage.dbSizeFormatted).toBe('string');
    expect(server.storage.totalDossiers).toBeGreaterThanOrEqual(0);

    // Environment checks
    expect(server.environmentChecks.database.status).toBe('healthy');
    expect(['configured', 'default_fallback']).toContain(server.environmentChecks.llmProvider.status);
    expect(['healthy', 'warning', 'critical']).toContain(server.environmentChecks.overallStatus);

    // History
    expect(Array.isArray(server.history)).toBe(true);
    expect(server.history.length).toBeGreaterThanOrEqual(1);
    const lastPoint = server.history[server.history.length - 1];
    expect(lastPoint.heapUsedMB).toBeGreaterThan(0);
    expect(lastPoint.rssMB).toBeGreaterThan(0);
  });
});

