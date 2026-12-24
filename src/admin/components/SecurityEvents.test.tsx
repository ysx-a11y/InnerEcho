// @vitest-environment happy-dom
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { adminApi } from '../adminApi';
import { SecurityEvents } from './SecurityEvents';

vi.mock('../adminApi', () => ({
  adminApi: { listSecurityEvents: vi.fn() },
  formatTime: (value: string) => value,
}));

const securityEvent = {
  sequence: 7,
  id: 'security-event-7',
  eventType: 'admin_new_source',
  severity: 'warning' as const,
  requestId: 'request-7',
  ipAddress: '198.51.100.7',
  userAgent: 'security-ui-test',
  method: 'SYSTEM',
  route: '/verify',
  statusCode: 0,
  targetType: 'admin',
  targetId: null,
  responseBytes: null,
  metadata: { count: 1 },
  createdAt: '2026-08-20T01:00:00.000Z',
};

describe('SecurityEvents', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    vi.mocked(adminApi.listSecurityEvents).mockResolvedValue({
      success: true,
      events: [securityEvent],
      total: 1,
      chainValid: false,
      currentIp: '203.0.113.9',
      summary: {
        totalAll: 1,
        hiddenCount: 0,
        severityCounts: { critical: 0, warning: 1, info: 0 },
        topIps: [
          {
            ipAddress: '198.51.100.7',
            count: 1,
            criticalCount: 0,
            warningCount: 1,
            lastSeenAt: '2026-08-20T01:00:00.000Z',
          },
        ],
        topEventTypes: [{ eventType: 'admin_new_source', count: 1 }],
      },
    });
  });

  it('shows a prominent chain warning and keeps event details available', async () => {
    render(<SecurityEvents refreshTrigger={0} />);
    expect((await screen.findByRole('alert')).textContent).toContain('审计链校验失败');
    expect(screen.getAllByText('新管理来源').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('198.51.100.7').length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByText('request-7', { exact: false }).closest('details')?.querySelector('summary') as HTMLElement);
    expect(await screen.findByText('request-7')).toBeTruthy();
    expect(screen.getByText('{"count":1}')).toBeTruthy();
  });

  it('provides the four required anomaly filters and resets pagination on selection', async () => {
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
    window.HTMLElement.prototype.hasPointerCapture = vi.fn();
    window.HTMLElement.prototype.releasePointerCapture = vi.fn();

    render(<SecurityEvents refreshTrigger={0} />);
    await screen.findAllByText('198.51.100.7');

    fireEvent.click(screen.getByRole('combobox', { name: '事件筛选' }));
    expect(screen.getByText('登录失败突发')).toBeTruthy();
    expect(screen.getByText('敏感读取突发')).toBeTruthy();
    expect(screen.getByText('蜜罐永久封禁')).toBeTruthy();
    fireEvent.click(screen.getByRole('option', { name: '新管理来源' }));

    await waitFor(() => expect(adminApi.listSecurityEvents).toHaveBeenLastCalledWith({
      eventType: 'admin_new_source',
      severity: undefined,
      ip: undefined,
      excludeIps: undefined,
      search: undefined,
      hours: undefined,
      limit: 30,
      offset: 0,
    }));
  });

  it('supports IP ranking click-to-filter and display-only whitelist exclusion', async () => {
    render(<SecurityEvents refreshTrigger={0} />);
    await screen.findAllByText('198.51.100.7');

    fireEvent.click(screen.getByRole('button', { name: /过滤当前 IP/ }));
    await waitFor(() => expect(adminApi.listSecurityEvents).toHaveBeenLastCalledWith(
      expect.objectContaining({
        excludeIps: ['203.0.113.9'],
      })
    ));

    fireEvent.click(screen.getByTitle('只看 198.51.100.7'));
    await waitFor(() => expect(adminApi.listSecurityEvents).toHaveBeenLastCalledWith(
      expect.objectContaining({
        ip: '198.51.100.7',
        excludeIps: ['203.0.113.9'],
      })
    ));
  });
});
