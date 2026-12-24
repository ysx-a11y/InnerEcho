import { getOrCreateDeviceId } from './deviceId';

export type TrackableEventName =
  | 'export_card'
  | 'game_quick_choice_open'
  | 'game_quick_choice_complete'
  | 'game_daily_draw_open'
  | 'game_daily_draw_draw';

/**
 * 轻量匿名行为埋点（仅传事件类型与设备 ID，不含任何正文或隐私字段）。
 * 失败静默忽略，绝不阻塞交互。
 */
export function trackEvent(event: TrackableEventName, dossierId?: string): void {
  try {
    void fetch('/api/events', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Device-Id': getOrCreateDeviceId(),
      },
      credentials: 'include',
      keepalive: true,
      body: JSON.stringify({
        event,
        ...(dossierId ? { dossierId } : {}),
      }),
    }).catch(() => {});
  } catch {
    // 埋点静默失败
  }
}

export interface QuickChoiceRecordPayload {
  gameType: 'quick_choice';
  avgElapsedMs: number;
  rightCount: number;
  verdict: string;
  choices: {
    axis: string;
    left: string;
    right: string;
    picked: string | null;
    side: 'left' | 'right' | 'timeout';
    elapsedMs: number;
  }[];
}

/** 静默保存「3 秒潜意识二选一」完成结果，失败绝不阻塞玩家界面。 */
export function saveGameRecord(payload: QuickChoiceRecordPayload): void {
  try {
    void fetch('/api/games/records', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Device-Id': getOrCreateDeviceId(),
      },
      credentials: 'include',
      keepalive: true,
      body: JSON.stringify(payload),
    }).catch(() => {});
  } catch {
    // 静默失败
  }
}
