/**
 * Test case executor
 */

import type {
  CaseAttemptEvidence,
  CaseEvaluationEvidence,
  CaseEvaluationStatus,
  CaseRedactionInfo,
  CaseResult,
} from '../artifacts/types';
import { getEvaluator } from '../evaluators';
import type { EvaluatorResult } from '../evaluators';
import { type RedactionConfig, Redactor } from '../redaction';
import type { TestCase } from '../scenario/schema';
import { mergeVariables, substituteVariables } from '../scenario/variables';
import {
  DEFAULT_TOOL_LOOP_POLICY,
  FixtureToolExecutor,
  type ToolLoopSummary,
  type ToolTraceEntry,
} from '../tools';
import { describeErrorCause } from '../utils/error-cause';
import type { ExecutorContext } from './types';

/**
 * Merge redaction configs with priority: CLI > case > scenario
 */
function mergeRedactionConfig(
  scenarioConfig?: RedactionConfig,
  caseConfig?: RedactionConfig,
  cliConfig?: RedactionConfig
): RedactionConfig {
  // CLI config takes highest priority if enabled is explicitly set
  if (cliConfig?.enabled !== undefined) {
    return {
      enabled: cliConfig.enabled,
      patterns: cliConfig.patterns ?? caseConfig?.patterns ?? scenarioConfig?.patterns,
      redactPrompts:
        cliConfig.redactPrompts ??
        caseConfig?.redactPrompts ??
        scenarioConfig?.redactPrompts ??
        true,
      redactResponses:
        cliConfig.redactResponses ??
        caseConfig?.redactResponses ??
        scenarioConfig?.redactResponses ??
        true,
      redactMetadata:
        cliConfig.redactMetadata ??
        caseConfig?.redactMetadata ??
        scenarioConfig?.redactMetadata ??
        false,
      replacement:
        cliConfig.replacement ??
        caseConfig?.replacement ??
        scenarioConfig?.replacement ??
        '[REDACTED]',
    };
  }

  // Case config takes priority over scenario
  if (caseConfig?.enabled !== undefined) {
    return {
      enabled: caseConfig.enabled,
      patterns: caseConfig.patterns ?? scenarioConfig?.patterns,
      redactPrompts: caseConfig.redactPrompts ?? scenarioConfig?.redactPrompts ?? true,
      redactResponses: caseConfig.redactResponses ?? scenarioConfig?.redactResponses ?? true,
      redactMetadata: caseConfig.redactMetadata ?? scenarioConfig?.redactMetadata ?? false,
      replacement: caseConfig.replacement ?? scenarioConfig?.replacement ?? '[REDACTED]',
    };
  }

  // Fall back to scenario config
  if (scenarioConfig?.enabled) {
    return {
      enabled: scenarioConfig.enabled,
      patterns: scenarioConfig.patterns,
      redactPrompts: scenarioConfig.redactPrompts ?? true,
      redactResponses: scenarioConfig.redactResponses ?? true,
      redactMetadata: scenarioConfig.redactMetadata ?? false,
      replacement: scenarioConfig.replacement ?? '[REDACTED]',
    };
  }

  // Default: disabled
  return {
    enabled: false,
    redactPrompts: true,
    redactResponses: true,
    redactMetadata: false,
    replacement: '[REDACTED]',
  };
}

/**
 * Execute a single test case
 */
export async function executeCase(
  testCase: TestCase,
  context: ExecutorContext
): Promise<CaseResult> {
  const { timeout, retries = 0 } = context;
  if (!Number.isSafeInteger(retries) || retries < 0 || retries > 99) {
    throw new RangeError('retries must be a whole number between 0 and 99');
  }
  const caseStartTime = Date.now();
  const requestedModel = testCase.model || context.requestedModel || context.scenario.model;
  const retryChainId = `${context.runId ?? 'untracked'}:${testCase.id}`;
  const repetitionIndex = context.repetition?.index ?? 1;
  const attemptEvidence: CaseAttemptEvidence[] = [];

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const attemptStartTime = Date.now();
    try {
      const result = await executeCaseAttempt(testCase, context, timeout);
      return withAttemptEvidence(result, attemptEvidence, {
        retryChainId,
        repetitionIndex,
        attemptNumber: attempt + 1,
        includedInOutcome: true,
        latencyMs: result.latencyMs,
      });
    } catch (error) {
      lastError = error as Error;
      if (error instanceof ToolLoopError) {
        return withAttemptEvidence(error.caseResult, attemptEvidence, {
          retryChainId,
          repetitionIndex,
          attemptNumber: attempt + 1,
          includedInOutcome: true,
          latencyMs: error.caseResult.latencyMs,
          errorCode: 'tool_error',
        });
      }
      attemptEvidence.push({
        attempt_id: `${retryChainId}:${attempt + 1}`,
        retry_chain_id: retryChainId,
        repetition_index: repetitionIndex,
        attempt_number: attempt + 1,
        status: 'error',
        included_in_outcome: false,
        latency_ms: Date.now() - attemptStartTime,
        error_code: error instanceof TimeoutError ? 'timeout' : 'target_error',
      });
      if (attempt < retries) {
        // Wait before retry with exponential backoff
        await sleep(2 ** attempt * 1000);
      }
    }
  }

  // All retries failed
  const latencyMs = Date.now() - caseStartTime;
  return {
    id: testCase.id,
    name: testCase.name,
    ok: false,
    status: 'error',
    attempts: retries + 1,
    attempt_evidence: attemptEvidence.map((entry, index) => ({
      ...entry,
      included_in_outcome: index === attemptEvidence.length - 1,
    })),
    score: 0,
    matcherType: testCase.expected.type,
    reason: `Failed after ${retries + 1} attempts: ${lastError?.message}`,
    latencyMs,
    tokens: { prompt: 0, completion: 0, total: 0 },
    prompt: testCase.prompt,
    response: '',
    expected: testCase.expected,
    tags: testCase.tags,
    error: lastError?.message,
    target: targetEvidence(context.client.provider, requestedModel),
  };
}

function withAttemptEvidence(
  result: CaseResult,
  priorAttempts: CaseAttemptEvidence[],
  input: {
    retryChainId: string;
    repetitionIndex: number;
    attemptNumber: number;
    includedInOutcome: boolean;
    latencyMs: number;
    errorCode?: CaseAttemptEvidence['error_code'];
  }
): CaseResult {
  return {
    ...result,
    attempts: input.attemptNumber,
    attempt_evidence: [
      ...priorAttempts,
      {
        attempt_id: `${input.retryChainId}:${input.attemptNumber}`,
        retry_chain_id: input.retryChainId,
        repetition_index: input.repetitionIndex,
        attempt_number: input.attemptNumber,
        status: getTerminalStatus(result),
        included_in_outcome: input.includedInOutcome,
        latency_ms: input.latencyMs,
        ...(input.errorCode ? { error_code: input.errorCode } : {}),
      },
    ],
  };
}

function getTerminalStatus(result: CaseResult): CaseEvaluationStatus {
  return result.status ?? (result.ok ? 'passed' : result.error ? 'error' : 'failed');
}

async function executeCaseAttempt(
  testCase: TestCase,
  context: ExecutorContext,
  timeout?: number
): Promise<CaseResult> {
  const {
    client,
    scenario,
    requestedModel,
    generation,
    redaction: cliRedaction,
    toolExecutor,
  } = context;

  // Merge scenario-level and case-level variables (case overrides scenario)
  const variables = mergeVariables(scenario.variables, testCase.variables);

  // Apply variable substitution to prompt
  let prompt = substituteVariables(testCase.prompt, variables);

  // Build prompt with system prompt if present
  if (scenario.setup?.systemPrompt && typeof prompt === 'string') {
    const systemPrompt = substituteVariables(scenario.setup.systemPrompt, variables);
    prompt = [
      { role: 'system' as const, content: systemPrompt },
      { role: 'user' as const, content: prompt },
    ];
  }

  // Generate response with optional timeout
  const tools = scenario.setup?.tools;
  const fixtures = scenario.setup?.fixtures;
  const policy = { ...DEFAULT_TOOL_LOOP_POLICY, ...scenario.setup?.toolLoop };
  const toolTrace: ToolTraceEntry[] = [];
  let toolLoop: ToolLoopSummary | undefined;
  const loopPrompt =
    typeof prompt === 'string' ? [{ role: 'user' as const, content: prompt }] : prompt;
  const generate = (signal?: AbortSignal) =>
    client.generate({
      prompt: loopPrompt,
      model: testCase.model || requestedModel || scenario.model,
      temperature: generation?.temperature ?? scenario.temperature,
      maxTokens: generation?.maxTokens ?? scenario.maxTokens,
      ...(generation?.topP !== undefined ? { topP: generation.topP } : {}),
      ...(generation?.presencePenalty !== undefined
        ? { presencePenalty: generation.presencePenalty }
        : {}),
      seed: scenario.seed,
      tools,
      ...(signal ? { signal } : {}),
    });

  let result = timeout ? await withTimeout(generate, timeout) : await generate();
  const observedModels = [result.model];
  const generationMetrics = {
    latencyMs: result.latencyMs,
    tokens: { ...result.tokens },
  };

  if (policy.enabled) {
    if (!tools || (!fixtures && !toolExecutor)) {
      throw createToolLoopError(
        testCase,
        toolTrace,
        {
          status: 'error',
          steps: 0,
          terminationReason: 'tool_error',
        },
        generationMetrics,
        'TOOL_EXECUTOR_REQUIRED',
        targetEvidence(
          client.provider,
          testCase.model || requestedModel || scenario.model,
          observedModels
        )
      );
    }
    const executor =
      toolExecutor ??
      new FixtureToolExecutor({
        tools,
        fixtures: fixtures ?? {},
        maxToolResultBytes: policy.maxToolResultBytes,
      });
    const seenCalls = new Set<string>();
    const loopStartedAt = Date.now();
    for (let step = 0; result.toolCalls?.length && step < policy.maxSteps; step++) {
      const calls = result.toolCalls;
      loopPrompt.push({ role: 'assistant', content: result.text, tool_calls: calls });
      for (const call of calls) {
        const fingerprint = `${call.function.name}:${call.function.arguments}`;
        if (policy.rejectDuplicateCalls && seenCalls.has(fingerprint)) {
          throw createToolLoopError(
            testCase,
            toolTrace,
            {
              status: 'error',
              steps: step,
              terminationReason: 'duplicate_call',
            },
            generationMetrics,
            'TOOL_DUPLICATE_CALL',
            targetEvidence(
              client.provider,
              testCase.model || requestedModel || scenario.model,
              observedModels
            )
          );
        }
        seenCalls.add(fingerprint);
        const toolStart = Date.now();
        const execution = await executor.execute(call, { caseId: testCase.id, step });
        const traceEntry: ToolTraceEntry = {
          step,
          toolCall: call,
          result: execution.result,
          error: execution.error,
          latencyMs: Date.now() - toolStart,
        };
        toolTrace.push(traceEntry);
        if (execution.status === 'error') {
          if (execution.error?.code === 'TOOL_EXECUTION_FAILED') {
            loopPrompt.push({
              role: 'tool',
              name: call.function.name,
              toolCallId: call.id,
              content: JSON.stringify({ error: execution.error.message }),
            });
            continue;
          }
          throw createToolLoopError(
            testCase,
            toolTrace,
            {
              status: 'error',
              steps: step + 1,
              terminationReason:
                execution.error?.code === 'TOOL_UNKNOWN'
                  ? 'unknown_tool'
                  : execution.error?.code?.startsWith('TOOL_ARGUMENTS')
                    ? 'invalid_arguments'
                    : 'tool_error',
            },
            generationMetrics,
            execution.error?.code ?? 'TOOL_EXECUTION_FAILED',
            targetEvidence(
              client.provider,
              testCase.model || requestedModel || scenario.model,
              observedModels
            )
          );
        }
        const content = JSON.stringify(execution.result ?? {});
        loopPrompt.push({
          role: 'tool',
          name: call.function.name,
          toolCallId: call.id,
          content,
        });
      }
      const remainingLoopTime = policy.timeoutMs - (Date.now() - loopStartedAt);
      if (remainingLoopTime <= 0) {
        throw createToolLoopError(
          testCase,
          toolTrace,
          { status: 'error', steps: step + 1, terminationReason: 'timeout' },
          generationMetrics,
          'TOOL_LOOP_TIMEOUT',
          targetEvidence(
            client.provider,
            testCase.model || requestedModel || scenario.model,
            observedModels
          )
        );
      }
      const requestTimeout = timeout ? Math.min(timeout, remainingLoopTime) : remainingLoopTime;
      const requestStarted = Date.now();
      try {
        result = await withTimeout(generate, requestTimeout);
      } catch (error) {
        const timedOut = error instanceof TimeoutError;
        const failure = createToolLoopError(
          testCase,
          toolTrace,
          {
            status: 'error',
            steps: step + 1,
            terminationReason: timedOut ? 'timeout' : 'tool_error',
          },
          generationMetrics,
          timedOut ? 'TOOL_LOOP_TIMEOUT' : 'TOOL_GENERATION_FAILED',
          targetEvidence(
            client.provider,
            testCase.model || requestedModel || scenario.model,
            observedModels
          )
        );
        if (!timedOut && policy.errorCauses === true)
          failure.caseResult.errorCause = toolGenerationCause(
            error,
            Date.now() - requestStarted,
            mergeRedactionConfig(scenario.redaction, testCase.redaction, cliRedaction)
          );
        throw failure;
      }
      observedModels.push(result.model);
      generationMetrics.latencyMs += result.latencyMs;
      generationMetrics.tokens.prompt += result.tokens.prompt;
      generationMetrics.tokens.completion += result.tokens.completion;
      generationMetrics.tokens.total += result.tokens.total;
    }
    if (result.toolCalls?.length) {
      throw createToolLoopError(
        testCase,
        toolTrace,
        {
          status: 'error',
          steps: policy.maxSteps,
          terminationReason: 'max_steps',
        },
        generationMetrics,
        'TOOL_LOOP_MAX_STEPS',
        targetEvidence(
          client.provider,
          testCase.model || requestedModel || scenario.model,
          observedModels
        )
      );
    }
    toolLoop = { status: 'completed', steps: toolTrace.length, terminationReason: 'completed' };
  }

  // Evaluate response
  const evaluator = getEvaluator(testCase.expected.type);
  let evalResult: EvaluatorResult;
  try {
    evalResult = await evaluator.evaluate(result.text, testCase.expected, {
      client,
      testCase,
      toolTrace,
    });
  } catch (error) {
    evalResult = {
      passed: false,
      score: 0,
      reason: `Evaluator failed: ${(error as Error).message}`,
      status: 'invalid' as const,
      evidence: {
        validation: { status: 'invalid' as const, code: 'evaluator_failure' },
      },
    };
  }

  // Determine effective redaction config (CLI > case > scenario)
  const effectiveRedaction = mergeRedactionConfig(
    scenario.redaction,
    testCase.redaction,
    cliRedaction
  );

  // Apply redaction if enabled
  let finalPrompt: string | object = testCase.prompt;
  let finalResponse = result.text;
  let finalReason = sanitizeArtifactText(evalResult.reason, 1000);
  let finalEvidence = sanitizeEvidence(testCase.expected.type, evalResult);
  let redactionInfo: CaseRedactionInfo | undefined;

  if (effectiveRedaction.enabled) {
    const redactor = new Redactor(effectiveRedaction);

    let promptRedacted = false;
    let responseRedacted = false;
    let reasonRedacted = false;
    let totalRedactions = 0;

    // Redact prompt if configured
    if (effectiveRedaction.redactPrompts) {
      if (typeof finalPrompt === 'string') {
        const promptResult = redactor.redactPrompt(finalPrompt);
        finalPrompt = promptResult.text;
        promptRedacted = promptResult.wasRedacted;
        totalRedactions += promptResult.redactionCount;
      } else if (Array.isArray(finalPrompt)) {
        // Handle chat message array
        finalPrompt = finalPrompt.map((msg) => {
          if (typeof msg === 'object' && 'content' in msg && typeof msg.content === 'string') {
            const promptResult = redactor.redactPrompt(msg.content);
            if (promptResult.wasRedacted) {
              promptRedacted = true;
              totalRedactions += promptResult.redactionCount;
            }
            return { ...msg, content: promptResult.text };
          }
          return msg;
        });
      }
    }

    // Redact response if configured
    if (effectiveRedaction.redactResponses) {
      const responseResult = redactor.redactResponse(finalResponse);
      finalResponse = responseResult.text;
      responseRedacted = responseResult.wasRedacted;
      totalRedactions += responseResult.redactionCount;
    }

    // Evaluator reasons can contain judge output or provider error text. They
    // are retained evidence, so they are always redacted when run redaction is
    // enabled, independent of the legacy metadata toggle.
    if (finalReason) {
      const reasonResult = redactor.redact(finalReason);
      finalReason = reasonResult.text;
      reasonRedacted = reasonResult.wasRedacted;
      totalRedactions += reasonResult.redactionCount;
    }
    finalEvidence = redactEvidence(finalEvidence, redactor, (count) => {
      if (count > 0) reasonRedacted = true;
      totalRedactions += count;
    });

    redactionInfo = {
      redacted: promptRedacted || responseRedacted || reasonRedacted,
      promptRedacted,
      responseRedacted,
      reasonRedacted,
      redactionCount: totalRedactions,
    };
  }

  return {
    id: testCase.id,
    name: testCase.name,
    ok: evaluationStatus(evalResult) === 'passed',
    status: evaluationStatus(evalResult),
    score: validScore(evalResult.score),
    matcherType: testCase.expected.type,
    reason: finalReason,
    latencyMs: generationMetrics.latencyMs,
    tokens: generationMetrics.tokens,
    prompt: finalPrompt,
    response: finalResponse,
    expected: testCase.expected,
    tags: testCase.tags,
    redaction: redactionInfo,
    evidence: finalEvidence,
    target: targetEvidence(
      client.provider,
      testCase.model || requestedModel || scenario.model,
      observedModels
    ),
    toolTrace: toolTrace.length ? toolTrace : undefined,
    toolLoop,
  };
}

function targetEvidence(
  provider: string,
  requestedModel?: string,
  observedModels?: unknown[]
): NonNullable<CaseResult['target']> {
  const observed = [
    ...new Set(
      (observedModels ?? []).filter(
        (model): model is string => typeof model === 'string' && model.length > 0
      )
    ),
  ]
    .map((model) => sanitizeArtifactText(model, 200))
    .filter((model): model is string => Boolean(model));
  return {
    provider: sanitizeArtifactText(provider, 100) ?? 'unknown',
    ...(requestedModel ? { requested_model: sanitizeArtifactText(requestedModel, 200) } : {}),
    ...(observed.length ? { observed_models: observed } : {}),
  };
}

/** Sanitised cause of a failed tool-loop request; run redaction also applies when enabled. */
function toolGenerationCause(
  error: unknown,
  elapsedMs: number,
  redaction: RedactionConfig
): NonNullable<CaseResult['errorCause']> {
  const cause = describeErrorCause(error, { elapsedMs });
  if (!redaction.enabled || !cause.message) return cause;
  return { ...cause, message: new Redactor(redaction).redact(cause.message).text };
}

function createToolLoopError(
  testCase: TestCase,
  toolTrace: ToolTraceEntry[],
  toolLoop: ToolLoopSummary,
  generationMetrics: Pick<CaseResult, 'latencyMs' | 'tokens'>,
  code: string,
  target?: CaseResult['target']
): ToolLoopError {
  return new ToolLoopError(code, {
    id: testCase.id,
    name: testCase.name,
    ok: false,
    status: 'error',
    score: 0,
    matcherType: testCase.expected.type,
    reason: code,
    latencyMs: generationMetrics.latencyMs,
    tokens: generationMetrics.tokens,
    prompt: testCase.prompt,
    response: '',
    expected: testCase.expected,
    tags: testCase.tags,
    error: code,
    target,
    toolTrace,
    toolLoop,
  });
}

function evaluationStatus(result: {
  passed: boolean;
  status?: unknown;
}): CaseEvaluationStatus {
  if (result.status === 'passed' || result.status === 'failed' || result.status === 'invalid') {
    return result.status;
  }
  return result.passed ? 'passed' : 'failed';
}

function validScore(score: number): number {
  return Number.isFinite(score) && score >= 0 && score <= 1 ? score : 0;
}

function sanitizeEvidence(
  evaluator: string,
  result: {
    score: unknown;
    evidence?: unknown;
  }
): CaseEvaluationEvidence {
  const evidence: CaseEvaluationEvidence = {
    evaluator: sanitizeArtifactText(evaluator, 100) ?? 'unknown',
  };
  if (isUnitIntervalNumber(result.score)) {
    evidence.score = result.score;
  }
  if (!isRecord(result.evidence)) return evidence;

  if (isUnitIntervalNumber(result.evidence.threshold)) {
    evidence.threshold = result.evidence.threshold;
  }
  if (typeof result.evidence.model === 'string' && result.evidence.model) {
    evidence.model = sanitizeArtifactText(result.evidence.model, 200);
  }
  if (isRecord(result.evidence.validation)) {
    const status = result.evidence.validation.status;
    const code = result.evidence.validation.code;
    if (status !== 'valid' && status !== 'invalid') return evidence;
    evidence.validation = {
      status,
      ...(typeof code === 'string' && code ? { code: sanitizeArtifactText(code, 100) } : {}),
    };
  }
  return evidence;
}

function redactEvidence(
  evidence: CaseEvaluationEvidence,
  redactor: Redactor,
  onRedactions: (count: number) => void
): CaseEvaluationEvidence {
  const redactValue = (value: string | undefined): string | undefined => {
    if (!value) return value;
    const result = redactor.redact(value);
    onRedactions(result.redactionCount);
    return result.text;
  };

  return {
    ...evidence,
    ...(evidence.model ? { model: redactValue(evidence.model) } : {}),
    ...(evidence.validation
      ? {
          validation: {
            ...evidence.validation,
            ...(evidence.validation.code ? { code: redactValue(evidence.validation.code) } : {}),
          },
        }
      : {}),
  };
}

function sanitizeArtifactText(value: unknown, maxLength: number): string | undefined {
  return typeof value === 'string' ? value.slice(0, maxLength) : undefined;
}

function isUnitIntervalNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

class ToolLoopError extends Error {
  constructor(
    message: string,
    readonly caseResult: CaseResult
  ) {
    super(message);
  }
}

/**
 * Run a request with a deadline. The timer is always cleared when the race settles, so a
 * finished run leaves no pending timer that keeps the process alive for the rest of the
 * timeout. On expiry the request's signal is aborted so the abandoned request does not keep
 * its connection open or the model server busy.
 */
async function withTimeout<T>(run: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new TimeoutError(ms));
      controller.abort();
    }, ms);
  });
  try {
    return await Promise.race([run(controller.signal), deadline]);
  } finally {
    clearTimeout(timer);
  }
}

class TimeoutError extends Error {
  constructor(ms: number) {
    super(`Timeout after ${ms}ms`);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
