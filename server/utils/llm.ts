import { config } from '../config.js';
import { isLlmBaseUrlAllowed, cleanLlmJsonContent } from './security.js';
import { logger } from '../logger.js';
import type { LlmAnalysisJson } from '../types.js';
import { detectStructuredRefusal } from './llmRefusal.js';
import { detectDegenerateAnalysis } from './llmDegenerate.js';
import {
  extractProviderHost,
  sanitizeLlmErrorText,
  type LlmAttemptTelemetry,
} from './llmLogSanitizer.js';

interface LlmMessage {
  role: 'system' | 'user';
  content: string;
}

export interface LlmCallInput {
  baseUrl?: string;
  apiKey?: string;
  model?: string;
  /** 采样温度；未传时沿用历史默认值 0.75。会被钳制到 0-2。 */
  temperature?: number;
  messages: LlmMessage[];
  /** 可选：每次尝试/重试/失败/成功时上报脱敏元数据（不落库于本模块，避免引入 DB 副作用）。 */
  onAttempt?: (attempt: LlmAttemptTelemetry) => void;
}

export interface LlmCallResult {
  ok: boolean;
  data?: LlmAnalysisJson;
  errorCode?: string;
  errorMessage?: string;
  httpStatus?: number;
  providerHost?: string | null;
  model?: string;
  durationMs?: number;
  attempts?: number;
  promptTokens?: number | null;
  completionTokens?: number | null;
  totalTokens?: number | null;
  /** True when the model kept returning an obvious default/empty result after the retry. */
  degenerate?: boolean;
}

interface LlmUsagePayload {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
}

/**
 * Call an OpenAI-compatible LLM chat completions endpoint.
 * Returns a normalized LlmAnalysisJson parsed from the model's JSON output.
 */
export async function callLlm(input: LlmCallInput): Promise<LlmCallResult> {
  const baseUrl = (input.baseUrl || config.llmBaseUrl).replace(/\/+$/, '');
  const apiKey = (input.apiKey || config.llmApiKey).trim();
  const model = (input.model || config.llmModel).trim();
  const providerHost = extractProviderHost(baseUrl);
  const temperature =
    typeof input.temperature === 'number' && Number.isFinite(input.temperature)
      ? Math.min(2, Math.max(0, input.temperature))
      : 0.75;

  const emit = (telemetry: LlmAttemptTelemetry) => {
    try {
      input.onAttempt?.(telemetry);
    } catch {
      // 日志回调绝不干扰主调用链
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
    return {
      ok: false,
      errorCode: 'missing_api_key',
      errorMessage: 'Missing LLM_API_KEY',
      providerHost,
      model,
      durationMs: 0,
      attempts: 1,
    };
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
    return {
      ok: false,
      errorCode: 'host_not_allowed',
      errorMessage,
      providerHost,
      model,
      durationMs: 0,
      attempts: 1,
    };
  }

  const endpoint = `${baseUrl}/chat/completions`;
  const callStartTime = Date.now();

  // 推理型模型（如 deepseek-v4-flash）可能把 token 预算耗在 reasoning 上导致 content 为空或截断，
  // 因此输出上限放宽到 10000，并对"空内容"重试一次。
  let lastError = '';
  let lastErrorCode = 'empty_content';
  let messages = input.messages;
  // DeepSeek/OpenAI 的 JSON Output 模式能保证语法合法 JSON；部分 OpenAI 兼容端点
  // 不支持 response_format，首次 400 时降级为纯提示词约束重试一次。
  let useJsonMode = true;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const attemptStart = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45_000);

    try {
      logger.info({ endpoint, model, attempt }, 'LLM calling');
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages,
          // This project requires structured analysis output. DeepSeek's JSON
          // Output mode guarantees syntactically valid JSON; the prompt above
          // already includes the word "JSON" and a complete output example.
          ...(useJsonMode ? { response_format: { type: 'json_object' } } : {}),
          temperature,
          max_tokens: 10000,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const durationMs = Date.now() - callStartTime;
        const attemptDurationMs = Date.now() - attemptStart;
        const rawErrText = await res.text();
        const safeErrText = sanitizeLlmErrorText(rawErrText, 300);
        logger.error({ status: res.status, endpoint, errText: safeErrText, durationMs, attempt }, 'LLM endpoint error');
        if (attempt === 1 && useJsonMode && /response_format|json_object|unsupported (parameter|field)/i.test(rawErrText)) {
          useJsonMode = false;
          lastError = `LLM provider rejected response_format (status ${res.status})`;
          lastErrorCode = 'response_format_unsupported';
          emit({
            attempt,
            status: 'retry',
            errorCode: 'response_format_unsupported',
            errorMessage: safeErrText ? `${lastError}: ${safeErrText}` : lastError,
            httpStatus: res.status,
            durationMs: attemptDurationMs,
            providerHost,
            model,
          });
          logger.warn({ endpoint, model, durationMs }, 'LLM provider does not support response_format, retrying without it');
          continue;
        }
        const errorMessage = `LLM provider returned status ${res.status}`;
        emit({
          attempt,
          status: 'error',
          errorCode: 'http_error',
          errorMessage: safeErrText ? `${errorMessage}: ${safeErrText}` : errorMessage,
          httpStatus: res.status,
          durationMs: attemptDurationMs,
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
          durationMs,
          attempts: attempt,
        };
      }

      const resData = await res.json() as {
        choices?: { message?: { content?: string } }[];
        usage?: LlmUsagePayload;
      };
      const promptTokens = resData?.usage?.prompt_tokens ?? null;
      const completionTokens = resData?.usage?.completion_tokens ?? null;
      const totalTokens = resData?.usage?.total_tokens ?? null;
      const rawContent = resData?.choices?.[0]?.message?.content ?? '';
      if (!rawContent) {
        const durationMs = Date.now() - callStartTime;
        const attemptDurationMs = Date.now() - attemptStart;
        lastError = 'LLM returned empty content';
        lastErrorCode = 'empty_content';
        emit({
          attempt,
          status: attempt === 1 ? 'retry' : 'error',
          errorCode: 'empty_content',
          errorMessage: lastError,
          durationMs: attemptDurationMs,
          providerHost,
          model,
          promptTokens,
          completionTokens,
          totalTokens,
        });
        logger.warn({ endpoint, model, durationMs, attempt }, 'LLM returned empty content, retrying');
        continue;
      }

      const cleaned = cleanLlmJsonContent(rawContent);
      const parsed = JSON.parse(cleaned) as Partial<LlmAnalysisJson>;
      const refusal = detectStructuredRefusal(parsed);
      if (refusal.refused) {
        const durationMs = Date.now() - callStartTime;
        const attemptDurationMs = Date.now() - attemptStart;
        lastError = 'LLM returned a structured refusal';
        lastErrorCode = 'structured_refusal';
        const reasonSummary = sanitizeLlmErrorText(refusal.reason, 200);
        logger.warn({ endpoint, model, durationMs, attempt, reason: reasonSummary }, 'LLM structured refusal');
        if (attempt === 1) {
          emit({
            attempt,
            status: 'retry',
            errorCode: 'structured_refusal',
            errorMessage: reasonSummary ? `${lastError}: ${reasonSummary}` : lastError,
            durationMs: attemptDurationMs,
            providerHost,
            model,
            promptTokens,
            completionTokens,
            totalTokens,
          });
          messages = [
            ...input.messages,
            {
              role: 'user',
              content: '请重新处理：这是一份填写者主动提交的自我描述。任务仅是依据原文做主题归纳，不扩写行为细节，不作医学诊断，也不要求赞同或反对其中的偏好。请按之前约定的 JSON 结构返回；资料不足之处直接说明“不足以判断”。',
            },
          ];
          continue;
        }
        emit({
          attempt,
          status: 'error',
          errorCode: 'structured_refusal',
          errorMessage: reasonSummary ? `${lastError}: ${reasonSummary}` : lastError,
          durationMs: attemptDurationMs,
          providerHost,
          model,
          promptTokens,
          completionTokens,
          totalTokens,
        });
        return {
          ok: false,
          errorCode: 'structured_refusal',
          errorMessage: lastError,
          providerHost,
          model,
          durationMs,
          attempts: attempt,
          promptTokens,
          completionTokens,
          totalTokens,
        };
      }

      const normalized = normalizeLlmAnalysis(parsed);
      const quality = detectDegenerateAnalysis(normalized);
      if (quality.degenerate) {
        const durationMs = Date.now() - callStartTime;
        const attemptDurationMs = Date.now() - attemptStart;
        lastError = `LLM 返回明显异常结果：${quality.reason}`;
        lastErrorCode = 'degenerate_output';
        logger.warn(
          { endpoint, model, durationMs, attempt, reason: quality.reason },
          'LLM returned degenerate analysis, retrying'
        );
        if (attempt === 1) {
          emit({
            attempt,
            status: 'retry',
            errorCode: 'degenerate_output',
            errorMessage: sanitizeLlmErrorText(lastError, 300),
            durationMs: attemptDurationMs,
            providerHost,
            model,
            promptTokens,
            completionTokens,
            totalTokens,
          });
          messages = [
            ...input.messages,
            {
              role: 'user',
              content:
                '上一次返回的 JSON 明显不完整或为默认空值（例如四维指标全为 0，或解读正文为空）。请重新生成一份完整结果：四维指标必须是 1-100 之间的真实数值，三段解读正文（personaDeconstruction / shadowDeconstruction / psychologicalSublimation）必须各自成文，不得留空或返回占位内容。',
            },
          ];
          continue;
        }
        emit({
          attempt,
          status: 'error',
          errorCode: 'degenerate_output',
          errorMessage: sanitizeLlmErrorText(lastError, 300),
          durationMs: attemptDurationMs,
          providerHost,
          model,
          promptTokens,
          completionTokens,
          totalTokens,
        });
        return {
          ok: false,
          errorCode: 'degenerate_output',
          errorMessage: lastError,
          providerHost,
          model,
          durationMs,
          attempts: attempt,
          promptTokens,
          completionTokens,
          totalTokens,
          degenerate: true,
        };
      }

      const durationMs = Date.now() - callStartTime;
      const attemptDurationMs = Date.now() - attemptStart;
      emit({
        attempt,
        status: 'success',
        durationMs: attemptDurationMs,
        providerHost,
        model,
        promptTokens,
        completionTokens,
        totalTokens,
      });
      logger.info({ model, durationMs, attempt, totalTokens }, 'LLM call succeeded');
      return {
        ok: true,
        data: normalized,
        providerHost,
        model,
        durationMs,
        attempts: attempt,
        promptTokens,
        completionTokens,
        totalTokens,
      };
    } catch (err) {
      const durationMs = Date.now() - callStartTime;
      const attemptDurationMs = Date.now() - attemptStart;
      const isAbort = err instanceof Error && err.name === 'AbortError';
      const isJsonError = err instanceof SyntaxError;
      const errorCode = isAbort ? 'timeout' : isJsonError ? 'invalid_json' : 'network_error';
      const rawMsg = err instanceof Error ? err.message : String(err);
      const safeMsg = sanitizeLlmErrorText(rawMsg, 300);
      logger.error({ err: safeMsg, endpoint, model, durationMs, attempt, errorCode }, 'LLM exception');
      // 仅对超时/中止类异常重试一次（C4）；JSON 解析等确定性错误不重试
      if (attempt === 1 && isAbort) {
        lastError = rawMsg;
        lastErrorCode = errorCode;
        emit({
          attempt,
          status: 'retry',
          errorCode,
          errorMessage: safeMsg,
          durationMs: attemptDurationMs,
          providerHost,
          model,
        });
        continue;
      }
      emit({
        attempt,
        status: 'error',
        errorCode,
        errorMessage: safeMsg,
        durationMs: attemptDurationMs,
        providerHost,
        model,
      });
      return {
        ok: false,
        errorCode,
        errorMessage: rawMsg,
        providerHost,
        model,
        durationMs,
        attempts: attempt,
      };
    } finally {
      clearTimeout(timeout);
    }
  }
  const finalDurationMs = Date.now() - callStartTime;
  return {
    ok: false,
    errorCode: lastErrorCode,
    errorMessage: lastError || 'LLM returned empty content',
    providerHost,
    model,
    durationMs: finalDurationMs,
    attempts: 2,
  };
}

function normalizeLlmAnalysis(p: Partial<LlmAnalysisJson>): LlmAnalysisJson {
  return {
    credibilityScore: 0,
    credibilityLevel: 'medium',
    archetypeTitle: p.archetypeTitle ?? '暗光解构者',
    archetypeSubtitle: p.archetypeSubtitle,
    disparityScore: p.disparityScore,
    dominanceIndex: p.dominanceIndex,
    submissionIndex: p.submissionIndex,
    restraintIndex: p.restraintIndex,
    sensoryThreshold: p.sensoryThreshold,
    personaDeconstruction: p.personaDeconstruction ?? '',
    shadowDeconstruction: p.shadowDeconstruction ?? '',
    psychologicalSublimation: p.psychologicalSublimation ?? '',
    resonanceKeywords: p.resonanceKeywords ?? ['反差觉醒', '心理补偿'],
  };
}
