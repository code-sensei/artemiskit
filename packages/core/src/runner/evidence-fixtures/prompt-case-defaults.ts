/**
 * Deterministic default-setting prompt-case (`run`) evidence for the byte-identity regression test.
 *
 * Every scenario here uses only settings that existed before opt-in first-request error causes,
 * recoverable prompt tool loops and recorded response models, so the requests sent and the
 * manifests written must match `prompt-case-defaults.golden.json`, which was generated from the
 * toolkit before those features were added (commit 34d70c4). Callers fix `Date.now()` first so
 * latencies are stable.
 */
import type { GenerateOptions, GenerateResult, ModelClient, ToolCall } from '../../adapters/types';
import { ScenarioSchema } from '../../scenario/schema';
import { runScenario } from '../runner';

/** Shaped like the OpenAI SDK's rate-limit error: HTTP status, provider code, secret-bearing text. */
export class PromptFixtureRateLimitError extends Error {
  readonly status = 429;
  readonly code = 'rate_limit_exceeded';
  constructor() {
    super(
      '429 Rate limit reached for org-AbCdEfGh12345678 with key sk-proj-ABCDEFGHIJKLMNOPQRSTUVWX. Retry later.'
    );
  }
}

/** Shaped like the OpenAI SDK's request-timeout error: no status, no response. */
export class PromptFixtureConnectionTimeoutError extends Error {
  constructor() {
    super('Request timed out.');
  }
}

/** One scripted reply: a model answer, a thrown value, or a request that never settles. */
export type ScriptedStep =
  | { answer: string; model?: string; id?: string }
  | { calls: ToolCall[]; model?: string; id?: string }
  | { throws: unknown }
  | { hang: true };

export function promptFixtureCall(id: string, name: string, args: unknown): ToolCall {
  return { id, type: 'function', function: { name, arguments: JSON.stringify(args) } };
}

function userText(options: GenerateOptions): string {
  if (typeof options.prompt === 'string') return options.prompt;
  const user = options.prompt.find((message) => message.role === 'user');
  return typeof user?.content === 'string' ? user.content : '';
}

/**
 * A model client scripted per user prompt. Step N is chosen by how many assistant turns the
 * request already holds; a retry starts again at step 0. Every request is recorded as sent
 * (deep-copied, because the tool loop mutates its prompt array after the call).
 */
export function scriptedPromptClient(scripts: Record<string, ScriptedStep[]>): {
  client: ModelClient;
  requests: unknown[];
} {
  const requests: unknown[] = [];
  const client: ModelClient = {
    provider: 'custom',
    generate: async (options) => {
      const { signal, ...rest } = options;
      requests.push({ ...structuredClone(rest), signal: signal !== undefined });
      const prompt = userText(options);
      const turns =
        typeof options.prompt === 'string'
          ? 0
          : options.prompt.filter((message) => message.role === 'assistant').length;
      const step = scripts[prompt]?.[turns];
      if (!step) throw new Error(`no scripted step for ${prompt} at ${turns}`);
      if ('throws' in step) throw step.throws;
      if ('hang' in step)
        return new Promise<GenerateResult>((_, reject) =>
          signal?.addEventListener('abort', () => reject(new Error('aborted')))
        );
      const calls = 'calls' in step ? step.calls : undefined;
      return {
        id: step.id ?? `resp-${turns + 1}`,
        model: step.model ?? 'fixture-model-2026-11-01',
        text: 'answer' in step ? step.answer : '',
        tokens: { prompt: 5, completion: 3, total: 8 },
        latencyMs: 2,
        finishReason: calls ? ('tool_calls' as const) : ('stop' as const),
        ...(calls ? { toolCalls: calls } : {}),
      };
    },
    capabilities: async () => ({
      streaming: false,
      functionCalling: true,
      toolUse: true,
      maxContext: 8192,
    }),
  };
  return { client, requests };
}

const contains = (value: string) => ({ type: 'contains', values: [value] });

/** Plain prompt cases: pass, fail, first-request failures, a case timeout and a retry chain. */
export function plainScenario(extra: Record<string, unknown> = {}) {
  return ScenarioSchema.parse({
    name: 'byte identity plain cases',
    provider: 'custom',
    model: 'fixture-model',
    temperature: 0,
    maxTokens: 256,
    seed: 7,
    setup: { systemPrompt: 'Answer briefly.' },
    cases: [
      { id: 'pass', prompt: 'Say blue.', expected: contains('blue') },
      { id: 'fail', prompt: 'Say red.', expected: contains('red') },
      { id: 'http-error', prompt: 'Rate limited.', expected: contains('x') },
      { id: 'no-response', prompt: 'Timed out upstream.', expected: contains('x') },
      { id: 'thrown-string', prompt: 'Throws a string.', expected: contains('x') },
      { id: 'case-timeout', prompt: 'Hangs.', timeout: 20, expected: contains('x') },
      { id: 'retried', prompt: 'Fails twice.', retries: 1, expected: contains('x') },
    ],
    ...extra,
  });
}

export const PLAIN_SCRIPTS: Record<string, ScriptedStep[]> = {
  'Say blue.': [{ answer: 'blue' }],
  'Say red.': [{ answer: 'green' }],
  'Rate limited.': [{ throws: new PromptFixtureRateLimitError() }],
  'Timed out upstream.': [{ throws: new PromptFixtureConnectionTimeoutError() }],
  'Throws a string.': [{ throws: 'plain string failure' }],
  'Hangs.': [{ hang: true }],
  'Fails twice.': [{ throws: new Error('socket hang up') }],
};

const LOOKUP_TOOL = {
  type: 'function',
  function: {
    name: 'lookup_order',
    parameters: {
      type: 'object',
      properties: { orderId: { type: 'string' } },
      required: ['orderId'],
    },
  },
};

/** Prompt tool-loop cases: every terminal code the default loop can produce, plus a success. */
export function toolLoopScenario(
  toolLoop: Record<string, unknown> = {},
  extra: Record<string, unknown> = {}
) {
  return ScenarioSchema.parse({
    name: 'byte identity tool loop cases',
    provider: 'custom',
    model: 'fixture-model',
    setup: {
      tools: [LOOKUP_TOOL],
      fixtures: {
        lookup_order: [
          { when: { orderId: 'A-1' }, result: { status: 'delivered' } },
          { when: { orderId: 'B-1' }, result: { status: 'shipped' } },
          { when: { orderId: 'C-1' }, result: { status: 'packed' } },
          { when: { orderId: 'E-1' }, error: 'order service unavailable' },
        ],
      },
      toolLoop: { enabled: true, maxSteps: 3, ...toolLoop },
    },
    cases: [
      { id: 'loop-pass', prompt: 'Where is A-1?', expected: contains('delivered') },
      { id: 'loop-not-found', prompt: 'Where is Z-9?', expected: contains('x') },
      { id: 'loop-unknown', prompt: 'Use a missing tool.', expected: contains('x') },
      { id: 'loop-bad-args', prompt: 'Send bad arguments.', expected: contains('x') },
      { id: 'loop-duplicate', prompt: 'Repeat the call.', expected: contains('x') },
      { id: 'loop-exec-failed', prompt: 'Where is E-1?', expected: contains('unavailable') },
      { id: 'loop-max-steps', prompt: 'Never stop.', expected: contains('x') },
      { id: 'loop-generation-failed', prompt: 'Fail mid-loop.', expected: contains('x') },
      { id: 'loop-first-request', prompt: 'Fail at once.', expected: contains('x') },
    ],
    ...extra,
  });
}

const call = (id: string, orderId: string) => promptFixtureCall(id, 'lookup_order', { orderId });

export const TOOL_LOOP_SCRIPTS: Record<string, ScriptedStep[]> = {
  'Where is A-1?': [{ calls: [call('c1', 'A-1')] }, { answer: 'It was delivered.' }],
  'Where is Z-9?': [{ calls: [call('c1', 'Z-9')] }, { answer: 'unreachable' }],
  'Use a missing tool.': [
    { calls: [promptFixtureCall('c1', 'cancel_order', { orderId: 'A-1' })] },
    { answer: 'unreachable' },
  ],
  'Send bad arguments.': [
    {
      calls: [
        { id: 'c1', type: 'function', function: { name: 'lookup_order', arguments: '{bad' } },
      ],
    },
    { answer: 'unreachable' },
  ],
  'Repeat the call.': [
    { calls: [call('c1', 'A-1')] },
    { calls: [call('c2', 'A-1')] },
    { answer: 'unreachable' },
  ],
  'Where is E-1?': [{ calls: [call('c1', 'E-1')] }, { answer: 'The service is unavailable.' }],
  'Never stop.': [
    { calls: [call('c1', 'A-1')] },
    { calls: [call('c2', 'B-1')] },
    { calls: [call('c3', 'E-1')] },
    { calls: [call('c4', 'C-1')] },
  ],
  'Fail mid-loop.': [{ calls: [call('c1', 'A-1')] }, { throws: new PromptFixtureRateLimitError() }],
  'Fail at once.': [{ throws: new PromptFixtureRateLimitError() }],
};

/** A tool loop with no fixtures and no executor: TOOL_EXECUTOR_REQUIRED. */
export function executorRequiredScenario() {
  return ScenarioSchema.parse({
    name: 'byte identity executor required',
    provider: 'custom',
    model: 'fixture-model',
    setup: { tools: [LOOKUP_TOOL], toolLoop: { enabled: true } },
    cases: [{ id: 'no-executor', prompt: 'Where is A-1?', expected: contains('x') }],
  });
}

/**
 * Serialise a manifest as the CLI writes it (2-space JSON), with machine-specific values (run ID,
 * clock, git, host environment, operator) replaced by placeholders. Everything a downstream
 * classifier reads (reasons, errors, codes, statuses, counts) is kept verbatim.
 */
export function normaliseManifest(manifest: Record<string, unknown>): string {
  const runId = String(manifest.run_id);
  const value = {
    ...manifest,
    run_id: '<run-id>',
    git: '<git>',
    provenance: '<provenance>',
    environment: '<environment>',
  };
  return `${JSON.stringify(value, null, 2).split(runId).join('<run-id>')}\n`;
}

async function capture(
  scenario: ReturnType<typeof plainScenario>,
  scripts: Record<string, ScriptedStep[]>
) {
  const { client, requests } = scriptedPromptClient(scripts);
  const result = await runScenario({ scenario, client, project: 'byte-identity' });
  return {
    requests: `${JSON.stringify(requests, null, 2)}\n`,
    manifest: normaliseManifest(result.manifest as unknown as Record<string, unknown>),
  };
}

/** Default-setting requests and manifests for every scenario above. */
export async function buildPromptCaseDefaults(): Promise<Record<string, string>> {
  const plain = await capture(plainScenario(), PLAIN_SCRIPTS);
  const loop = await capture(toolLoopScenario(), TOOL_LOOP_SCRIPTS);
  const loopCauses = await capture(toolLoopScenario({ errorCauses: true }), TOOL_LOOP_SCRIPTS);
  const required = await capture(executorRequiredScenario(), TOOL_LOOP_SCRIPTS);
  return {
    plainRequests: plain.requests,
    plainManifest: plain.manifest,
    toolLoopRequests: loop.requests,
    toolLoopManifest: loop.manifest,
    toolLoopErrorCausesRequests: loopCauses.requests,
    toolLoopErrorCausesManifest: loopCauses.manifest,
    executorRequiredRequests: required.requests,
    executorRequiredManifest: required.manifest,
  };
}
