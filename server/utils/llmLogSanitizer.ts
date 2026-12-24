/**
 * LLM 日志脱敏与元数据提取纯函数（零数据库依赖）。
 *
 * 硬规则：绝不把 API Key、Authorization/Bearer、Cookie、JWT、
 * 查询参数中的敏感凭据或超长上游正文写入控制台日志或数据库日志。
 */

export function extractProviderHost(rawBaseUrl: string | undefined | null): string | null {
  if (!rawBaseUrl) return null;
  try {
    return new URL(rawBaseUrl).hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function sanitizeLlmErrorText(raw: unknown, maxLen = 400): string {
  const text = raw instanceof Error ? raw.message : typeof raw === 'string' ? raw : String(raw ?? '');
  if (!text) return '';
  const sanitized = text
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
    .replace(/\bsk-[A-Za-z0-9_-]{8,}/g, 'sk-[REDACTED]')
    .replace(/((?:api[_-]?key|token|secret|password|authorization)\s*[:=]\s*["']?)[^\s"',&}]+/gi, '$1[REDACTED]')
    .replace(/\s+/g, ' ')
    .trim();
  return sanitized.length > maxLen ? `${sanitized.slice(0, maxLen)}…` : sanitized;
}

export interface LlmAttemptTelemetry {
  attempt: number;
  status: 'success' | 'error' | 'retry';
  errorCode?: string;
  errorMessage?: string;
  httpStatus?: number;
  durationMs: number;
  providerHost: string | null;
  model: string;
  promptTokens?: number | null;
  completionTokens?: number | null;
  totalTokens?: number | null;
}
