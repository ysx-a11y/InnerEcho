import { config } from '../config.js';
import { isLlmBaseUrlAllowed } from './security.js';
import { logger } from '../logger.js';
import {
  extractProviderHost,
  sanitizeLlmErrorText,
  type LlmAttemptTelemetry,
} from './llmLogSanitizer.js';

/**
 * 审讯室专用的对话调用。
 *
 * 与 `callLlm`（卷宗分析）的区别：这里要的是自然语言回复，不要求 JSON，
 * 输出上限由管理端配置（默认 300 token），并且只会重试一次网络/超时错误。
 */
export interface LlmChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LlmChatInput {
  messages: LlmChatMessage[];
  maxOutputTokens: number;
  temperature?: number;
  timeoutMs?: number;
  onAttempt?: (attempt: LlmAttemptTelemetry) => void;
}

export interface LlmChatResult {
  ok: boolean;
  content?: string;
  errorCode?: string;
  errorMessage?: string;
  httpStatus?: number;
  providerHost?: string | null;
  model?: string;
  durationMs?: number;
  promptTokens?: number | null;
  completionTokens?: number | null;
  totalTokens?: number | null;
}

interface LlmChatUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
}

export async function callLlmChat(input: LlmChatInput): Promise<LlmChatResult> {
  const baseUrl = config.llmBaseUrl.replace(/\/+$/, '');
  const apiKey = config.llmApiKey.trim();
  const model = config.llmModel.trim();
  const providerHost = extractProviderHost(baseUrl);

  const emit = (telemetry: LlmAttemptTelemetry) => {
    try {
      input.onAttempt?.(telemetry);
    } catch {
      // 日志回调不干扰主调用链
    }
  };

  if (!apiKey) {
    emit({
      attempt: 1,
      status: 'error',
      errorCode: 'missing_api_key',
      errorMessage: 'Missing LLM_API_KEY',
      durationMs: 0,
      providerHost,
      model,
    });
    return { ok: false, errorCode: 'missing_api_key', errorMessage: 'Missing LLM_API_KEY', providerHost, model, durationMs: 0 };
  }
  if (!isLlmBaseUrlAllowed(baseUrl)) {
    const errorMessage = `LLM base URL host not allowed: ${baseUrl}`;
    emit({
      attempt: 1,
      status: 'error',
      errorCode: 'host_not_allowed',
      errorMessage: sanitizeLlmErrorText(errorMessage),
      durationMs: 0,
      providerHost,
      model,
    });
    return { ok: false, errorCode: 'host_not_allowed', errorMessage, providerHost, model, durationMs: 0 };
  }

  const endpoint = `${baseUrl}/chat/completions`;
  const startedAt = Date.now();
  const maxTokens = Math.max(1, Math.trunc(input.maxOutputTokens));
  const timeoutMs = input.timeoutMs ?? 40_000;

  let lastError = '';
  let lastErrorCode = 'empty_content';
  for (let attempt = 1; attempt <= 2; attempt++) {
    const attemptStart = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      logger.info({ endpoint, model, attempt, maxTokens }, 'Interrogation LLM calling');
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: input.messages,
          temperature: input.temperature ?? 0.8,
          max_tokens: maxTokens,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const rawErrText = await res.text();
        const safeErrText = sanitizeLlmErrorText(rawErrText, 300);
        const errorMessage = `LLM provider returned status ${res.status}`;
        logger.error(
          { status: res.status, endpoint, errText: safeErrText, durationMs: Date.now() - startedAt, attempt },
          'Interrogation LLM endpoint error'
        );
        emit({
          attempt,
          status: 'error',
          errorCode: 'http_error',
          errorMessage: safeErrText ? `${errorMessage}: ${safeErrText}` : errorMessage,
          httpStatus: res.status,
          durationMs: Date.now() - attemptStart,
          providerHost,
          model,
        });
        return {
          ok: false,
          errorCode: 'http_error',
          errorMessage,
          httpStatus: res.status,
          providerHost,
          model,
          durationMs: Date.now() - startedAt,
        };
      }

      const data = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
        usage?: LlmChatUsage;
      };
      const promptTokens = data?.usage?.prompt_tokens ?? null;
      const completionTokens = data?.usage?.completion_tokens ?? null;
      const totalTokens = data?.usage?.total_tokens ?? null;
      const content = (data?.choices?.[0]?.message?.content ?? '').trim();
      if (!content) {
        lastError = 'LLM returned empty content';
        lastErrorCode = 'empty_content';
        emit({
          attempt,
          status: attempt === 1 ? 'retry' : 'error',
          errorCode: 'empty_content',
          errorMessage: lastError,
          durationMs: Date.now() - attemptStart,
          providerHost,
          model,
          promptTokens,
          completionTokens,
          totalTokens,
        });
        logger.warn({ endpoint, model, attempt }, 'Interrogation LLM returned empty content, retrying');
        continue;
      }
      emit({
        attempt,
        status: 'success',
        durationMs: Date.now() - attemptStart,
        providerHost,
        model,
        promptTokens,
        completionTokens,
        totalTokens,
      });
      return {
        ok: true,
        content,
        providerHost,
        model,
        durationMs: Date.now() - startedAt,
        promptTokens,
        completionTokens,
        totalTokens,
      };
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      const errorCode = isAbort ? 'timeout' : 'network_error';
      const message = err instanceof Error ? err.message : String(err);
      const safeMsg = sanitizeLlmErrorText(message, 300);
      lastError = message;
      lastErrorCode = errorCode;
      logger.error({ err: safeMsg, endpoint, model, durationMs: Date.now() - startedAt, attempt, errorCode }, 'Interrogation LLM exception');
      emit({
        attempt,
        status: attempt === 1 ? 'retry' : 'error',
        errorCode,
        errorMessage: safeMsg,
        durationMs: Date.now() - attemptStart,
        providerHost,
        model,
      });
      if (attempt === 1) continue;
      return { ok: false, errorCode, errorMessage: message, providerHost, model, durationMs: Date.now() - startedAt };
    } finally {
      clearTimeout(timeout);
    }
  }
  return { ok: false, errorCode: lastErrorCode, errorMessage: lastError || 'LLM returned empty content', providerHost, model, durationMs: Date.now() - startedAt };
}
