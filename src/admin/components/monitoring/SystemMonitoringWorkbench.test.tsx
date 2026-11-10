// @vitest-environment happy-dom
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { adminApi } from '../../adminApi';
import { SystemMonitoringWorkbench } from './SystemMonitoringWorkbench';
import type { SystemMetricsReport } from '../../adminTypes';

vi.mock('../../adminApi', () => ({
  adminApi: {
    getSystemMetrics: vi.fn(),
    triggerGc: vi.fn(),
  },
}));

vi.mock('../dashboard/useECharts', () => ({
  useChartTheme: () => ({
    isDark: true,
    textColor: '#f1f5f9',
    subTextColor: '#94a3b8',
    borderColor: 'rgba(255, 255, 255, 0.1)',
    splitLineColor: 'rgba(255, 255, 255, 0.06)',
    tooltipBg: 'rgba(15, 23, 42, 0.94)',
    tooltipBorder: 'rgba(255, 255, 255, 0.16)',
    tooltipText: '#f8fafc',
    axisLineColor: 'rgba(255, 255, 255, 0.12)',
  }),
  useEChartsInstance: () => ({
    containerRef: { current: null },
    chartInstance: { current: { setOption: vi.fn(), resize: vi.fn(), clear: vi.fn(), dispose: vi.fn() } },
    theme: {
      isDark: true,
      textColor: '#f1f5f9',
      subTextColor: '#94a3b8',
      borderColor: 'rgba(255, 255, 255, 0.1)',
      splitLineColor: 'rgba(255, 255, 255, 0.06)',
      tooltipBg: 'rgba(15, 23, 42, 0.94)',
      tooltipBorder: 'rgba(255, 255, 255, 0.16)',
      tooltipText: '#f8fafc',
      axisLineColor: 'rgba(255, 255, 255, 0.12)',
    },
  }),
}));

const mockMetrics: SystemMetricsReport = {
  timestamp: '2026-11-10T06:00:00.000Z',
  server: {
    pid: 12345,
    uptimeSeconds: 3665,
    osUptimeSeconds: 72000,
    nodeVersion: 'v22.10.0',
    v8Version: '12.4.254.20',
    platform: 'win32',
    arch: 'x64',
    osType: 'Windows_NT',
    osRelease: '10.0.22631',
    environment: 'production',

    cpu: {
      cores: 8,
      model: '13th Gen Intel(R) Core(TM) i7-13700H',
      speedMHz: 2900,
      loadAvg: [0.45, 0.32, 0.28],
      processCpuPercent: 1.2,
    },

    systemMemory: {
      totalBytes: 34359738368,
      freeBytes: 17179869184,
      usedBytes: 17179869184,
      usagePercent: 50,
      totalFormatted: '32.0 GB',
      usedFormatted: '16.0 GB',
      freeFormatted: '16.0 GB',
    },

    processMemory: {
      rss: 125829120,
      heapTotal: 67108864,
      heapUsed: 41943040,
      external: 8388608,
      arrayBuffers: 2097152,
      heapLimitUsagePercent: 0.98,
      heapCommittedPercent: 62.5,
      processMemoryOfSystemPercent: 0.37,
      rssFormatted: '120.0 MB',
      heapTotalFormatted: '64.0 MB',
      heapUsedFormatted: '40.0 MB',
      status: 'normal',
    },

    v8Heap: {
      heapSizeLimit: 4294967296,
      totalAvailableSize: 4253024256,
      totalPhysicalSize: 67108864,
      mallocedMemory: 1048576,
      peakMallocedMemory: 2097152,
    },

    eventLoop: {
      lagMs: 1.25,
      status: 'healthy',
    },

    storage: {
      dbSizeBytes: 1048576,
      dbSizeFormatted: '1.0 MB',
      walSizeBytes: 204800,
      walSizeFormatted: '200.0 KB',
      totalDossiers: 128,
      totalUsers: 84,
      totalEchoes: 42,
      totalTasks: 35,
    },

    environmentChecks: {
      database: { status: 'healthy', inMemory: false, path: 'e:/InnerEcho/data/database.sqlite' },
      llmProvider: { status: 'configured', provider: 'deepseek', model: 'deepseek-chat', hasCustomApiKey: true },
      sentry: { enabled: false },
      geoIpDatabase: { status: 'loaded' },
      overallStatus: 'healthy',
    },

    history: [
      {
        timestamp: '2026-11-10T06:00:00.000Z',
        heapUsedMB: 40,
        rssMB: 120,
        processCpuPercent: 1.2,
        systemMemoryUsagePercent: 50,
      },
    ],
  },
};

describe('SystemMonitoringWorkbench', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(adminApi.getSystemMetrics).mockResolvedValue(mockMetrics);
    vi.mocked(adminApi.triggerGc).mockResolvedValue({
      success: true,
      message: 'GC complete',
      gcExecuted: true,
    });
  });

  it('renders system overview banner and metrics cards', async () => {
    render(<SystemMonitoringWorkbench />);

    // 检查服务进程信息与 Node 版本
    expect(await screen.findByText(/PID #12345/)).toBeTruthy();
    expect(screen.getByText(/全组件就绪/)).toBeTruthy();

    // 检查前端内存卡片与后端内存卡片
    expect(screen.getByText('前端客户端内存与性能')).toBeTruthy();
    expect(screen.getByText('后端服务进程内存 (Node.js / V8)')).toBeTruthy();

    // 检查服务器资源与运行环境卡片
    expect(screen.getByText('服务器硬件与存储资源')).toBeTruthy();
    expect(screen.getByText('运行环境与就绪门禁')).toBeTruthy();

    // 检查硬件核心数与型号展示
    expect(screen.getByText('8 核心')).toBeTruthy();
    expect(screen.getByText('13th Gen Intel(R) Core(TM) i7-13700H')).toBeTruthy();

    // 检查 SQLite 数据统计
    expect(screen.getByText('128')).toBeTruthy(); // 卷宗
    expect(screen.getByText('84')).toBeTruthy();  // 用户
  });

  it('triggers V8 GC upon clicking the button', async () => {
    render(<SystemMonitoringWorkbench />);

    const gcBtn = await screen.findByRole('button', { name: /触发 GC 回收/ });
    fireEvent.click(gcBtn);

    await waitFor(() => {
      expect(adminApi.triggerGc).toHaveBeenCalledTimes(1);
    });
  });

  it('supports interval switching and manual refresh', async () => {
    render(<SystemMonitoringWorkbench />);

    const refreshBtn = await screen.findByRole('button', { name: /立即同步/ });
    fireEvent.click(refreshBtn);

    await waitFor(() => {
      expect(adminApi.getSystemMetrics).toHaveBeenCalled();
    });

    const pauseBtn = screen.getByRole('button', { name: /暂停/ });
    fireEvent.click(pauseBtn);
    expect(pauseBtn.className).toContain('bg-primary');
  });
});

