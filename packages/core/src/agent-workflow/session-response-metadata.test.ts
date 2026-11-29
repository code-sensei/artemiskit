import { afterEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { GenerateOptions, ModelClient, ToolCall } from '../adapters/types';
import {
  FixtureConnectionTimeoutError,
  PASSING_STEPS,
  failingClient,
  fixtureWorkflow,
} from './evidence-fixtures/default-evidence';
import { readWorkflowRecord } from './records';
import { WORKFLOW_RESPONSE_METADATA_MAX_BYTES } from './response-evidence';
import { AgentWorkflowSchema } from './schema';
import { type AgentWorkflowRecord, runAgentWorkflow } from './session';
import {
  type AgentTarget,
  type AgentTurnRequest,
  type AgentTurnResult,
  createModelClientTarget,
} from './target';

// Checkpoint tests round-trip a durable on-disk store; allow for a loaded machine.
setDefaultTimeout(30_000);

const roots: string[] = [];
afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

const sha = (value: string) => createHash('sha256').update(value).digest('hex');
const opted = (evidence: Record<string, unknown> = {}) =>
  fixtureWorkflow({ response_metadata: true, ...evidence });

type Metadata = Record<string, unknown> | undefined;

function answer(
  calls: ToolCall[],
  model: string,
  responseMetadata?: Metadata
): Extract<AgentTurnResult, { status: 'completed' }> {
  return {
    status: 'completed',
    id: 'answer',
    model,
    message: {
      role: 'assistant',
      content: calls.length ? '' : 'done',
      ...(calls.length ? { tool_calls: calls } : {}),
    },
    tokens: { prompt: 2, completion: 1, total: 3 },
    usageAvailable: true,
    latencyMs: 1,
    finishReason: calls.length ? 'tool_calls' : 'stop',
    ...(responseMetadata ? { responseMetadata: responseMetadata as never } : {}),
  };
}

/** Step N answers after N tool results, reporting the metadata `metadataFor(N)` returns. */
function target(
  metadataFor: (step: number) => Metadata,
  modelFor: (step: number) => string = () => 'fixture-model',
  steps: ToolCall[][] = PASSING_STEPS
): AgentTarget & { requests: AgentTurnRequest[] } {
  const requests: AgentTurnRequest[] = [];
  return {
    provider: 'custom',
    requests,
    capabilities: async () => ({ status: 'available', toolUse: true, transportCancellation: true }),
    turn: async (request) => {
      requests.push(structuredClone(request));
      const seen = request.messages.filter((message) => message.role === 'tool').length;
      return answer(steps[seen] ?? [], modelFor(seen), metadataFor(seen));
    },
  };
}

const providerMetadata = (step: number) => ({
  model: `fixture-model-2026-11-0${step + 1}`,
  id: `chatcmpl-${step + 1}`,
  headers: { 'x-request-id': `req_${step + 1}`, 'openai-processing-ms': '40' },
});

describe('workflow response metadata evidence', () => {
  test('the schema accepts response_metadata as a boolean only', () => {
    const base = fixtureWorkflow();
    const parse = (value: unknown) =>
      AgentWorkflowSchema.safeParse({
        ...base,
        evidence: { ...base.evidence, response_metadata: value },
      }).success;
    expect(parse(true)).toBe(true);
    expect(parse(false)).toBe(true);
    expect(parse('yes')).toBe(false);
  });

  test('requests ask for metadata only on opt-in', async () => {
    const plain = target(() => undefined);
    await runAgentWorkflow({ workflow: fixtureWorkflow(), target: plain });
    for (const request of plain.requests) expect(request).not.toHaveProperty('responseMetadata');
    const asking = target(() => undefined);
    await runAgentWorkflow({ workflow: opted(), target: asking });
    for (const request of asking.requests) expect(request.responseMetadata).toBe(true);
  });

  test('records model, ID and headers per request and the distinct returned models', async () => {
    const { record } = await runAgentWorkflow({
      workflow: opted(),
      target: target(providerMetadata),
    });
    expect(record.execution).toBe('completed');
    expect(record.taskVerification).toBe('passed');
    expect(record.configuration?.evidence).toEqual({
      trace: 'summary',
      errorCauses: false,
      responseMetadata: true,
    });
    const requests = record.responseMetadata?.requests ?? [];
    expect(requests.map((entry) => entry.operationId)).toEqual(['model-1', 'model-2', 'model-3']);
    expect(requests[0]).toEqual({
      operationId: 'model-1',
      outcome: 'completed',
      reported: true,
      model: {
        sha256: sha('fixture-model-2026-11-01'),
        display: 'fixture-model-2026-11-01',
      },
      id: 'chatcmpl-1',
      headers: { 'openai-processing-ms': '40', 'x-request-id': 'req_1' },
    });
    expect(record.responseModels?.map((model) => model.display)).toEqual([
      'fixture-model-2026-11-01',
      'fixture-model-2026-11-02',
      'fixture-model-2026-11-03',
    ]);
    expect(record.responseMetadata?.omittedRequests).toBe(0);
    expect(() => readWorkflowRecord(JSON.stringify(record))).not.toThrow();
  });

  test('repeated models are summarised once, and unreported metadata falls back to the turn model', async () => {
    const { record } = await runAgentWorkflow({
      workflow: opted(),
      target: target(
        () => undefined,
        (step) => (step === 1 ? 'other-model' : 'fixture-model')
      ),
    });
    expect(record.responseMetadata?.requests.map((entry) => entry.reported)).toEqual([
      false,
      false,
      false,
    ]);
    expect(record.responseMetadata?.requests[0]).not.toHaveProperty('id');
    expect(record.responseModels?.map((model) => model.display)).toEqual([
      'fixture-model',
      'other-model',
    ]);
    expect(() => readWorkflowRecord(record)).not.toThrow();
  });

  test('hostile target metadata is filtered and redacted before it is recorded', async () => {
    const { record } = await runAgentWorkflow({
      workflow: opted(),
      target: target(() => ({
        model: 'sk-proj-ABCDEFGHIJKLMNOPQRSTUVWX',
        id: 'Bearer abcdefghijklmnopqrstuvwxyz',
        headers: {
          authorization: 'Bearer abcdefghijklmnop',
          'set-cookie': 'session=secret-cookie',
          'x-api-key': 'sk-abcdefghijklmnop',
          'x-request-id': 'req_ok',
        },
        extra: 'unlisted-field-value',
      })),
    });
    const bytes = JSON.stringify(record);
    for (const secret of ['abcdefghijklmnop', 'secret-cookie', 'sk-proj', 'unlisted-field'])
      expect(bytes).not.toContain(secret);
    const entry = record.responseMetadata?.requests[0];
    expect(entry?.headers).toEqual({ 'x-request-id': 'req_ok' });
    expect(entry?.id).toBe('[REDACTED]');
    // A credential-shaped model is redacted, then kept as a hash only.
    expect(entry?.model).toEqual({ sha256: sha('[REDACTED]') });
    expect(() => readWorkflowRecord(record)).not.toThrow();
  });

  test('a failed request records the headers of a provider error', async () => {
    class FixtureApiError extends Error {
      readonly status = 429;
      readonly headers = {
        'x-request-id': 'req_limited',
        'x-ratelimit-remaining-requests': '0',
        'retry-after': '2',
        'set-cookie': '__cf_bm=secret',
      };
    }
    const { record } = await runAgentWorkflow({
      workflow: opted({ error_causes: true }),
      target: createModelClientTarget(failingClient(new FixtureApiError('429 Too Many Requests'))),
    });
    expect(record.reason).toBe('target_error');
    expect(record.errorCause?.httpStatus).toBe(429);
    expect(record.responseMetadata?.requests).toEqual([
      {
        operationId: 'model-1',
        outcome: 'failed',
        reported: true,
        headers: {
          'retry-after': '2',
          'x-ratelimit-remaining-requests': '0',
          'x-request-id': 'req_limited',
        },
      },
    ]);
    expect(record.responseModels).toEqual([]);
    expect(JSON.stringify(record)).not.toContain('__cf_bm');
    expect(() => readWorkflowRecord(record)).not.toThrow();
  });

  test('a failure with no response records an unreported entry', async () => {
    const { record } = await runAgentWorkflow({
      workflow: opted(),
      target: createModelClientTarget(failingClient(new FixtureConnectionTimeoutError())),
    });
    expect(record.reason).toBe('target_error');
    expect(record.responseMetadata?.requests).toEqual([
      { operationId: 'model-1', outcome: 'failed', reported: false, headers: {} },
    ]);
    expect(() => readWorkflowRecord(record)).not.toThrow();
  });

  test('the model client bridge passes the flag and returns adapter metadata', async () => {
    const seen: GenerateOptions[] = [];
    let calls = 0;
    const client: ModelClient = {
      provider: 'custom',
      capabilities: async () => ({
        streaming: false,
        functionCalling: true,
        toolUse: true,
        transportCancellation: true,
        maxContext: 8192,
      }),
      generate: async (options) => {
        seen.push(options);
        const step = PASSING_STEPS[calls++];
        return {
          id: `adapter-${calls}`,
          model: 'adapter-model',
          text: step ? '' : 'done',
          tokens: { prompt: 2, completion: 1, total: 3 },
          latencyMs: 1,
          finishReason: step ? 'tool_calls' : 'stop',
          ...(step ? { toolCalls: step } : {}),
          ...(options.responseMetadata
            ? {
                responseMetadata: {
                  model: 'adapter-model-v2',
                  id: `resp-${calls}`,
                  headers: { 'x-request-id': `req-${calls}` },
                },
              }
            : {}),
        };
      },
    };
    const { record } = await runAgentWorkflow({
      workflow: opted(),
      target: createModelClientTarget(client),
    });
    expect(seen.every((options) => options.responseMetadata === true)).toBe(true);
    expect(record.responseMetadata?.requests[1]).toMatchObject({
      outcome: 'completed',
      reported: true,
      id: 'resp-2',
      headers: { 'x-request-id': 'req-2' },
    });
    expect(record.responseModels?.map((model) => model.display)).toEqual(['adapter-model-v2']);

    seen.length = 0;
    calls = 0;
    const plain = await runAgentWorkflow({
      workflow: fixtureWorkflow(),
      target: createModelClientTarget(client),
    });
    expect(plain.record.execution).toBe('completed');
    for (const options of seen) expect(options).not.toHaveProperty('responseMetadata');
    expect(plain.record).not.toHaveProperty('responseMetadata');
  });

  test('unrequested metadata from a custom target is still an invalid response', async () => {
    const { record } = await runAgentWorkflow({
      workflow: fixtureWorkflow(),
      target: target(providerMetadata),
    });
    expect(record.execution).toBe('invalid');
    expect(record.reason).toBe('invalid_response');
  });

  test('the setting is part of the configuration hash only when set', async () => {
    const hashOf = async (evidence: Record<string, unknown>) =>
      (
        await runAgentWorkflow({
          workflow: fixtureWorkflow(evidence),
          target: target(() => undefined),
        })
      ).record.configuration?.sha256;
    const unset = await hashOf({});
    expect(await hashOf({ response_metadata: true })).not.toBe(unset);
    expect(await hashOf({ response_metadata: false })).not.toBe(unset);
  });

  test('response_metadata: false records nothing new', async () => {
    const { record } = await runAgentWorkflow({
      workflow: fixtureWorkflow({ response_metadata: false }),
      target: target(() => undefined),
    });
    expect(record).not.toHaveProperty('responseMetadata');
    expect(record).not.toHaveProperty('responseModels');
    expect(record.configuration).not.toHaveProperty('evidence');
  });

  test('entries past the size cap are counted, keeping retained entries contiguous', async () => {
    const steps = Array.from({ length: 80 }, (_, index) => [
      {
        id: `call-${index}`,
        type: 'function' as const,
        function: { name: 'read_document', arguments: JSON.stringify({ id: 'doc-42' }) },
      },
    ]);
    const wide = (step: number) => ({
      model: 'fixture-model',
      id: `chatcmpl-${step}-${'i'.repeat(100)}`,
      headers: Object.fromEntries(
        Array.from({ length: 16 }, (_, index) => [`x-ratelimit-h${index}`, 'v'.repeat(120)])
      ),
    });
    const workflow = fixtureWorkflow({ response_metadata: true });
    workflow.environment.policy.budgets.max_actions = 160;
    const { record } = await runAgentWorkflow({
      workflow,
      target: target(wide, undefined, steps),
    });
    const evidence = record.responseMetadata;
    expect(evidence?.omittedRequests).toBeGreaterThan(0);
    expect((evidence?.requests.length ?? 0) + (evidence?.omittedRequests ?? 0)).toBe(
      record.budgets.modelRequests
    );
    expect(evidence?.bytes).toBeLessThanOrEqual(WORKFLOW_RESPONSE_METADATA_MAX_BYTES);
    expect(evidence?.requests.at(-1)?.operationId).toBe(`model-${evidence?.requests.length}`);
    expect(() => readWorkflowRecord(JSON.stringify(record))).not.toThrow();
  });

  test('records whose response evidence is inconsistent are rejected', async () => {
    const { record } = await runAgentWorkflow({
      workflow: opted(),
      target: target(providerMetadata),
    });
    const tamper = (change: (value: AgentWorkflowRecord) => void) => {
      const copy = structuredClone(record);
      change(copy);
      // Serialised, as saved records are, so a field set to undefined is absent.
      return () => readWorkflowRecord(JSON.stringify(copy));
    };
    const first = (value: AgentWorkflowRecord) => {
      const entry = value.responseMetadata?.requests[0];
      if (!entry) throw new Error('missing entry');
      return entry;
    };
    expect(
      tamper((value) => {
        value.responseModels = undefined;
      })
    ).toThrow();
    expect(
      tamper((value) => {
        value.responseMetadata = undefined;
        value.responseModels = undefined;
      })
    ).toThrow();
    expect(
      tamper((value) => {
        if (value.configuration?.evidence)
          value.configuration.evidence.responseMetadata = undefined;
      })
    ).toThrow();
    expect(
      tamper((value) => {
        first(value).headers.authorization = 'Bearer x';
      })
    ).toThrow();
    expect(
      tamper((value) => {
        first(value).operationId = 'model-2';
      })
    ).toThrow();
    expect(
      tamper((value) => {
        value.responseMetadata?.requests.pop();
      })
    ).toThrow();
    expect(
      tamper((value) => {
        value.responseModels?.pop();
      })
    ).toThrow();
    expect(
      tamper((value) => {
        const model = first(value).model;
        if (model) model.display = 'forged-model';
      })
    ).toThrow();
    expect(
      tamper((value) => {
        if (value.responseMetadata) value.responseMetadata.bytes += 1;
      })
    ).toThrow();
  });

  test('entries survive a checkpoint pause and resume', async () => {
    const root = await mkdtemp(join(tmpdir(), 'artemis-response-metadata-'));
    roots.push(root);
    const checkpoint = (mode: 'create' | 'resume') => ({
      directory: join(root, 'checkpoint'),
      mode,
      configurationId: 'fixture-transport',
    });
    const paused = await runAgentWorkflow({
      workflow: opted(),
      target: target(providerMetadata),
      checkpoint: checkpoint('create'),
      pauseAfterActions: 2,
    });
    expect(paused.record.reason).toBe('checkpoint_paused');
    expect(paused.record.responseMetadata?.requests).toHaveLength(1);

    const resumed = await runAgentWorkflow({
      workflow: opted(),
      target: target(providerMetadata),
      checkpoint: checkpoint('resume'),
    });
    expect(resumed.record.execution).toBe('completed');
    expect(resumed.record.responseMetadata?.requests.map((entry) => entry.id)).toEqual([
      'chatcmpl-1',
      'chatcmpl-2',
      'chatcmpl-3',
    ]);
    expect(resumed.record.responseModels).toHaveLength(3);
    expect(() => readWorkflowRecord(resumed.record)).not.toThrow();
  });
});
