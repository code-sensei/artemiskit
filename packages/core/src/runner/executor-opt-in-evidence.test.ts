import { afterEach, beforeEach, describe, expect, setSystemTime, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assertRunManifestIntegrity } from '../artifacts/types';
import type { CaseResult } from '../artifacts/types';
import type { Scenario } from '../scenario/schema';
import { ScenarioSchema } from '../scenario/schema';
import type { ToolExecutor } from '../tools';
import {
  PLAIN_SCRIPTS,
  type ScriptedStep,
  TOOL_LOOP_SCRIPTS,
  normaliseManifest,
  plainScenario,
  promptFixtureCall,
  scriptedPromptClient,
  toolLoopScenario,
} from './evidence-fixtures/prompt-case-defaults';
import { executeCase } from './executor';
import { runScenario } from './runner';

const golden = JSON.parse(
  readFileSync(join(import.meta.dir, 'evidence-fixtures/prompt-case-defaults.golden.json'), 'utf8')
) as Record<string, string>;

beforeEach(() => setSystemTime(new Date('2026-11-29T00:00:00.000Z')));
afterEach(() => setSystemTime());

async function run(scenario: Scenario, scripts: Record<string, ScriptedStep[]>) {
  const { client, requests } = scriptedPromptClient(scripts);
  const result = await runScenario({ scenario, client, project: 'byte-identity' });
  const byId = new Map(result.cases.map((c) => [c.id, c]));
  return {
    requests: `${JSON.stringify(requests, null, 2)}\n`,
    requestList: requests as Array<{ prompt: Array<Record<string, unknown>> }>,
    manifest: normaliseManifest(result.manifest as unknown as Record<string, unknown>),
    rawManifest: result.manifest,
    get: (id: string) => byId.get(id) as CaseResult,
  };
}

/** Plain-scenario runs include a 1 s retry backoff, so each opt-in variant runs once. */
const plainRuns = new Map<string, ReturnType<typeof run>>();
function runPlain(extra: Record<string, unknown>) {
  const key = JSON.stringify(extra);
  if (!plainRuns.has(key)) plainRuns.set(key, run(plainScenario(extra), PLAIN_SCRIPTS));
  return plainRuns.get(key) as ReturnType<typeof run>;
}

/** Remove only the opt-in fields, so the rest can be compared with the default bytes. */
function withoutOptInFields(manifest: string): string {
  const value = JSON.parse(manifest);
  for (const c of value.cases) {
    c.errorCause = undefined;
    c.providerResponses = undefined;
    for (const attempt of c.attempt_evidence ?? []) attempt.error_cause = undefined;
  }
  return `${JSON.stringify(value, null, 2)}\n`;
}

const tools = (toolLoop: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  toolLoopScenario(toolLoop, extra);
const lookup = (id: string, orderId: string) => promptFixtureCall(id, 'lookup_order', { orderId });

describe('scenario errorCauses: first-request failures', () => {
  test('adds causes only: requests, reasons, errors and all other bytes are unchanged', async () => {
    const opted = await runPlain({ errorCauses: true });
    expect(opted.requests).toBe(golden.plainRequests);
    expect(withoutOptInFields(opted.manifest)).toBe(golden.plainManifest);
    const loop = await run(tools({}, { errorCauses: true }), TOOL_LOOP_SCRIPTS);
    expect(loop.requests).toBe(golden.toolLoopRequests);
    expect(withoutOptInFields(loop.manifest)).toBe(golden.toolLoopManifest);
  });

  test('records a sanitised HTTP cause on a plain case whose request fails', async () => {
    const { get } = await runPlain({ errorCauses: true });
    const result = get('http-error');
    expect(result.reason).toStartWith('Failed after 1 attempts: 429 Rate limit reached');
    expect(result.errorCause).toEqual({
      class: 'PromptFixtureRateLimitError',
      code: 'rate_limit_exceeded',
      httpStatus: 429,
      message: expect.stringContaining('429 Rate limit reached'),
      responseReceived: true,
      elapsedMs: 0,
    });
    expect(result.errorCause?.message).not.toContain('sk-proj');
    expect(result.errorCause?.message).not.toContain('org-AbCd');
    expect(result.attempt_evidence?.[0]?.error_cause).toEqual(result.errorCause);
  });

  test('tells no-response, thrown-string and case-timeout failures apart', async () => {
    const { get } = await runPlain({ errorCauses: true });
    expect(get('no-response').errorCause).toEqual({
      class: 'PromptFixtureConnectionTimeoutError',
      message: 'Request timed out.',
      responseReceived: false,
      elapsedMs: 0,
    });
    expect(get('thrown-string').errorCause).toEqual({
      class: 'string',
      message: 'plain string failure',
      responseReceived: null,
      elapsedMs: 0,
    });
    expect(get('case-timeout').errorCause).toMatchObject({
      class: 'TimeoutError',
      message: 'Timeout after 20ms',
      responseReceived: false,
    });
    expect(get('pass')).not.toHaveProperty('errorCause');
    expect(get('fail')).not.toHaveProperty('errorCause');
  });

  test('records every failed attempt of a retry chain; the case keeps the last', async () => {
    const { get } = await runPlain({ errorCauses: true });
    const result = get('retried');
    expect(result.reason).toBe('Failed after 2 attempts: socket hang up');
    expect(result.attempt_evidence?.map((a) => a.error_cause?.message)).toEqual([
      'socket hang up',
      'socket hang up',
    ]);
    expect(result.errorCause).toEqual(result.attempt_evidence?.[1]?.error_cause);
  });

  test('covers tool-loop requests: first request and TOOL_GENERATION_FAILED', async () => {
    const { get } = await run(tools({}, { errorCauses: true }), TOOL_LOOP_SCRIPTS);
    const first = get('loop-first-request');
    expect(first.reason).toStartWith('Failed after 1 attempts: 429');
    expect(first.errorCause?.httpStatus).toBe(429);
    const mid = get('loop-generation-failed');
    expect(mid.reason).toBe('TOOL_GENERATION_FAILED');
    expect(mid.errorCause?.httpStatus).toBe(429);
    expect(mid.attempt_evidence?.[0]?.error_cause).toEqual(mid.errorCause);
    expect(get('loop-not-found')).not.toHaveProperty('errorCause');
  });

  test('toolLoop.errorCauses alone keeps its pre-existing scope', async () => {
    const { get } = await run(tools({ errorCauses: true }), TOOL_LOOP_SCRIPTS);
    expect(get('loop-first-request')).not.toHaveProperty('errorCause');
    const mid = get('loop-generation-failed');
    expect(mid.errorCause?.httpStatus).toBe(429);
    expect(mid.attempt_evidence?.[0]).not.toHaveProperty('error_cause');
  });

  test('a local executor failure in the same attempt records no cause', async () => {
    const scenario = tools({}, { errorCauses: true });
    const executor: ToolExecutor = {
      execute: async () => {
        throw new Error('executor crashed');
      },
    };
    const { client } = scriptedPromptClient(TOOL_LOOP_SCRIPTS);
    const result = await executeCase(scenario.cases[0], {
      client,
      scenario,
      toolExecutor: executor,
    });
    expect(result.reason).toBe('Failed after 1 attempts: executor crashed');
    expect(result).not.toHaveProperty('errorCause');
    expect(result.attempt_evidence?.[0]).not.toHaveProperty('error_cause');
  });

  test('applies run redaction to the cause message', async () => {
    const scenario = plainScenario({
      errorCauses: true,
      redaction: { enabled: true, patterns: ['ORDER-\\d+'] },
    });
    const { client } = scriptedPromptClient({
      'Say blue.': [{ throws: new Error('upstream failed for ORDER-1234') }],
    });
    const result = await executeCase(scenario.cases[0], { client, scenario });
    expect(result.errorCause?.message).toBe('upstream failed for [REDACTED]');
  });

  test('opted-in manifests pass the integrity check; a malformed attempt cause fails it', async () => {
    const { rawManifest } = await runPlain({ errorCauses: true });
    expect(() => assertRunManifestIntegrity(rawManifest)).not.toThrow();
    const broken = structuredClone(rawManifest);
    const attempt = broken.cases[2]?.attempt_evidence?.[0];
    if (!attempt) throw new Error('fixture case missing');
    (attempt as unknown as Record<string, unknown>).error_cause = { class: 'x', secret: 'y' };
    expect(() => assertRunManifestIntegrity(broken)).toThrow('malformed attempt evidence');
  });
});

describe('setup.toolLoop.toolErrors: return', () => {
  const RECOVERING: Record<string, ScriptedStep[]> = {
    'Where is Z-9?': [
      { calls: [lookup('c1', 'Z-9')] },
      { calls: [lookup('c2', 'A-1')] },
      { answer: 'x: it was delivered.' },
    ],
    'Use a missing tool.': [
      { calls: [promptFixtureCall('c1', 'cancel_order', { orderId: 'A-1' })] },
      { answer: 'I cannot cancel, it was delivered.' },
    ],
    'Send bad arguments.': [
      {
        calls: [
          { id: 'c1', type: 'function', function: { name: 'lookup_order', arguments: '{bad' } },
        ],
      },
      { answer: 'Sorry.' },
    ],
  };

  test('returns an unmatched call as a structured error and grades the final answer', async () => {
    const { get, requestList } = await run(tools({ toolErrors: 'return' }), RECOVERING);
    const result = get('loop-not-found');
    expect(result.status).toBe('passed');
    expect(result.toolLoop).toEqual({
      status: 'completed',
      steps: 2,
      terminationReason: 'completed',
      toolErrorsReturned: 1,
    });
    expect(result.toolTrace?.[0]?.error?.code).toBe('TOOL_FIXTURE_NOT_FOUND');
    const second = requestList.find(
      (r) => r.prompt.some((m) => m.content === 'Where is Z-9?') && r.prompt.length === 3
    );
    expect(second?.prompt[2]).toEqual({
      role: 'tool',
      name: 'lookup_order',
      toolCallId: 'c1',
      content: '{"status":"failed","code":"TOOL_FIXTURE_NOT_FOUND"}',
    });
  });

  test('returns unknown-tool and invalid-argument errors too; grading is unchanged', async () => {
    const { get } = await run(tools({ toolErrors: 'return' }), RECOVERING);
    expect(get('loop-unknown').toolLoop?.toolErrorsReturned).toBe(1);
    expect(get('loop-unknown').status).toBe('failed');
    expect(get('loop-unknown').reason).toBe('Missing required values (mode: all)');
    expect(get('loop-bad-args').toolLoop?.toolErrorsReturned).toBe(1);
  });

  test('ends with TOOL_LOOP_MAX_TOOL_ERRORS when the cap is exceeded', async () => {
    const scripts: Record<string, ScriptedStep[]> = {
      'Where is Z-9?': [
        { calls: [lookup('c1', 'Z-9')] },
        { calls: [lookup('c2', 'Z-8')] },
        { answer: 'unreachable' },
      ],
    };
    const { get } = await run(tools({ toolErrors: 'return', maxToolErrors: 1 }), scripts);
    const result = get('loop-not-found');
    expect(result.status).toBe('error');
    expect(result.reason).toBe('TOOL_LOOP_MAX_TOOL_ERRORS');
    expect(result.error).toBe('TOOL_LOOP_MAX_TOOL_ERRORS');
    expect(result.toolLoop).toEqual({
      status: 'error',
      steps: 2,
      terminationReason: 'max_tool_errors',
      toolErrorsReturned: 1,
    });
    expect(result.toolTrace).toHaveLength(2);
  });

  test('maxToolErrors: 0 ends on the first error with the cap reason', async () => {
    const { get } = await run(tools({ toolErrors: 'return', maxToolErrors: 0 }), RECOVERING);
    expect(get('loop-not-found').reason).toBe('TOOL_LOOP_MAX_TOOL_ERRORS');
    expect(get('loop-not-found').toolLoop?.toolErrorsReturned).toBe(0);
  });

  test('keeps the existing budgets: repeated errors end at TOOL_LOOP_MAX_STEPS', async () => {
    const scripts: Record<string, ScriptedStep[]> = {
      'Where is Z-9?': [1, 2, 3, 4].map((n) => ({ calls: [lookup(`c${n}`, `Z-${n}`)] })),
    };
    const { get } = await run(tools({ toolErrors: 'return' }), scripts);
    expect(get('loop-not-found').reason).toBe('TOOL_LOOP_MAX_STEPS');
    expect(get('loop-not-found').toolLoop).toEqual({
      status: 'error',
      steps: 3,
      terminationReason: 'max_steps',
      toolErrorsReturned: 3,
    });
  });

  test('fixture errors and duplicate calls behave as by default', async () => {
    const { get, requestList } = await run(tools({ toolErrors: 'return' }), TOOL_LOOP_SCRIPTS);
    const failed = get('loop-exec-failed');
    expect(failed.status).toBe('passed');
    expect(failed.toolLoop?.toolErrorsReturned).toBe(0);
    const retry = requestList.find(
      (r) => r.prompt.some((m) => m.content === 'Where is E-1?') && r.prompt.length === 3
    );
    expect(retry?.prompt[2]?.content).toBe('{"error":"order service unavailable"}');
    expect(get('loop-duplicate').reason).toBe('TOOL_DUPLICATE_CALL');
  });

  test('toolErrors: stop matches the default case results', async () => {
    const stop = await run(tools({ toolErrors: 'stop' }), TOOL_LOOP_SCRIPTS);
    const defaults = JSON.parse(golden.toolLoopManifest);
    const stopped = JSON.parse(stop.manifest);
    expect(stop.requests).toBe(golden.toolLoopRequests);
    expect(stopped.cases).toEqual(defaults.cases);
  });

  test('schema: maxToolErrors requires return; defaults add no keys', () => {
    const base = {
      name: 'x',
      cases: [{ id: 'a', prompt: 'p', expected: { type: 'exact', value: 'v' } }],
    };
    expect(
      ScenarioSchema.safeParse({ ...base, setup: { toolLoop: { maxToolErrors: 2 } } }).success
    ).toBe(false);
    expect(
      ScenarioSchema.safeParse({ ...base, setup: { toolLoop: { toolErrors: 'retry' } } }).success
    ).toBe(false);
    const parsed = ScenarioSchema.parse({ ...base, setup: { toolLoop: { enabled: true } } });
    expect(parsed.setup?.toolLoop).not.toHaveProperty('toolErrors');
    expect(parsed.setup?.toolLoop).not.toHaveProperty('maxToolErrors');
    expect(parsed).not.toHaveProperty('errorCauses');
    expect(parsed).not.toHaveProperty('recordResponseModel');
  });
});

describe('scenario recordResponseModel', () => {
  test('adds provider responses only; every other byte is unchanged', async () => {
    const plain = await runPlain({ recordResponseModel: true });
    expect(plain.requests).toBe(golden.plainRequests);
    expect(withoutOptInFields(plain.manifest)).toBe(golden.plainManifest);
    const loop = await run(tools({}, { recordResponseModel: true }), TOOL_LOOP_SCRIPTS);
    expect(withoutOptInFields(loop.manifest)).toBe(golden.toolLoopManifest);
  });

  test('records each returned model and response ID in order', async () => {
    const plain = await runPlain({ recordResponseModel: true });
    expect(plain.get('pass').providerResponses).toEqual([
      { id: 'resp-1', model: 'fixture-model-2026-11-01' },
    ]);
    expect(plain.get('http-error').providerResponses).toEqual([]);
    const loop = await run(tools({}, { recordResponseModel: true }), TOOL_LOOP_SCRIPTS);
    expect(loop.get('loop-pass').providerResponses).toEqual([
      { id: 'resp-1', model: 'fixture-model-2026-11-01' },
      { id: 'resp-2', model: 'fixture-model-2026-11-01' },
    ]);
    expect(loop.get('loop-generation-failed').providerResponses).toEqual([
      { id: 'resp-1', model: 'fixture-model-2026-11-01' },
    ]);
    expect(() => assertRunManifestIntegrity(loop.rawManifest)).not.toThrow();
  });

  test('bounds identifiers and omits empty ones', async () => {
    const scenario = plainScenario({ recordResponseModel: true });
    const { client } = scriptedPromptClient({
      'Say blue.': [{ answer: 'blue', model: 'm'.repeat(300), id: '' }],
    });
    const result = await executeCase(scenario.cases[0], { client, scenario });
    expect(result.providerResponses).toEqual([{ model: 'm'.repeat(200) }]);
  });

  test('the integrity check rejects malformed provider responses', async () => {
    const { rawManifest } = await runPlain({ recordResponseModel: true });
    const broken = structuredClone(rawManifest);
    (broken.cases[0] as unknown as Record<string, unknown>).providerResponses = [{ model: 5 }];
    expect(() => assertRunManifestIntegrity(broken)).toThrow('malformed provider responses');
  });
});
