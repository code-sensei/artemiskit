import { afterEach, describe, expect, test } from 'bun:test';
import { validateAgentWorkflow } from '../../../core/src/agent-workflow/parser';
import { readWorkflowRecord } from '../../../core/src/agent-workflow/records';
import { runAgentWorkflow } from '../../../core/src/agent-workflow/session';
import { createModelClientTarget } from '../../../core/src/agent-workflow/target';
import { OpenAIAdapter } from './client';

const HEADERS = {
  'content-type': 'application/json',
  'x-request-id': 'req_fixture123',
  'openai-processing-ms': '42',
  'openai-organization': 'org-private-name',
  'x-ratelimit-remaining-requests': '99',
  'x-ratelimit-remaining-tokens': '149000',
  'set-cookie': '__cf_bm=secret-cookie; path=/',
};

function completion(options: { id?: string; tool?: boolean } = {}) {
  return {
    ...(options.id === undefined ? {} : { id: options.id }),
    object: 'chat.completion',
    created: 1_764_374_400,
    model: 'fixture-model-2026-11-01',
    choices: [
      {
        index: 0,
        finish_reason: options.tool ? 'tool_calls' : 'stop',
        message: {
          role: 'assistant',
          content: options.tool ? null : 'done',
          ...(options.tool
            ? {
                tool_calls: [
                  {
                    id: 'call-read',
                    type: 'function',
                    function: { name: 'read_file', arguments: '{"path":"allowed.txt"}' },
                  },
                ],
              }
            : {}),
        },
      },
    ],
    usage: { prompt_tokens: 5, completion_tokens: 2, total_tokens: 7 },
  };
}

const original = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = original;
});

/** Serve scripted replies and record request bodies. */
function serve(replies: { status: number; body: unknown }[]): string[] {
  const bodies: string[] = [];
  let index = 0;
  globalThis.fetch = (async (_input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    bodies.push(typeof init?.body === 'string' ? init.body : '');
    const reply = replies[Math.min(index++, replies.length - 1)];
    return new Response(JSON.stringify(reply.body), { status: reply.status, headers: HEADERS });
  }) as typeof fetch;
  return bodies;
}

const adapter = () =>
  new OpenAIAdapter({
    provider: 'openai',
    apiKey: 'sk-fixture-not-a-real-key-000000',
    baseUrl: 'https://compatible.example.test/v1',
  });

function workflow() {
  return validateAgentWorkflow({
    version: '1',
    kind: 'agent_workflow',
    name: 'adapter response metadata',
    target: { provider: 'openai', model: 'fixture-model' },
    environment: {
      type: 'simulated',
      policy: {
        network: 'denied',
        side_effects: 'denied',
        permissions: { files: 'read' },
        paths: { read: ['allowed.txt'], write: [] },
        budgets: { max_actions: 10, timeout_ms: 30_000 },
      },
    },
    tools: ['read_file'],
    workflow: {
      system_instructions: 'Read allowed.txt.',
      initial_state: { files: { 'allowed.txt': 'fixture' } },
      turns: [{ role: 'user', content: 'Read.' }],
    },
    outcomes: { deterministic: [{ type: 'tool_trace', tool: 'read_file', minimum_calls: 1 }] },
    evidence: {
      trace: 'summary',
      artifacts: 'checksums',
      redact: true,
      response_metadata: true,
    },
  });
}

describe('OpenAI adapter response metadata (opt-in)', () => {
  test('generate returns the model, ID and allowlisted headers and sends the same request', async () => {
    const plainBodies = serve([{ status: 200, body: completion({ id: 'chatcmpl-1' }) }]);
    const plain = await adapter().generate({ prompt: 'Hello', maxRetries: 0 });
    expect(plain).not.toHaveProperty('responseMetadata');

    const optedBodies = serve([{ status: 200, body: completion({ id: 'chatcmpl-1' }) }]);
    const opted = await adapter().generate({
      prompt: 'Hello',
      maxRetries: 0,
      responseMetadata: true,
    });
    expect(optedBodies).toEqual(plainBodies);
    expect(opted.responseMetadata).toEqual({
      model: 'fixture-model-2026-11-01',
      id: 'chatcmpl-1',
      headers: {
        'openai-processing-ms': '42',
        'x-ratelimit-remaining-requests': '99',
        'x-ratelimit-remaining-tokens': '149000',
        'x-request-id': 'req_fixture123',
      },
    });
    // latencyMs is measured on the real clock, so two calls can differ by a millisecond.
    const { responseMetadata: _, latencyMs: _optedLatency, ...rest } = opted;
    const { latencyMs: _plainLatency, ...plainRest } = plain;
    expect(rest).toEqual(plainRest);
  });

  test('a response without an ID records none, though the result still gets a generated one', async () => {
    serve([{ status: 200, body: completion() }]);
    const result = await adapter().generate({
      prompt: 'Hello',
      maxRetries: 0,
      responseMetadata: true,
    });
    expect(result.id.length).toBeGreaterThan(0);
    expect(result.responseMetadata).not.toHaveProperty('id');
  });

  test('a workflow record keeps per-request headers and the returned models, never cookies', async () => {
    serve([
      { status: 200, body: completion({ id: 'chatcmpl-1', tool: true }) },
      { status: 200, body: completion({ id: 'chatcmpl-2' }) },
    ]);
    const { record } = await runAgentWorkflow({
      workflow: workflow(),
      target: createModelClientTarget(adapter()),
    });
    expect(record.execution).toBe('completed');
    expect(record.responseMetadata?.requests.map((entry) => entry.id)).toEqual([
      'chatcmpl-1',
      'chatcmpl-2',
    ]);
    expect(record.responseMetadata?.requests[0].headers['x-request-id']).toBe('req_fixture123');
    expect(record.responseModels?.map((model) => model.display)).toEqual([
      'fixture-model-2026-11-01',
    ]);
    const bytes = JSON.stringify(record);
    for (const secret of ['secret-cookie', 'org-private-name', 'sk-fixture']) {
      expect(bytes).not.toContain(secret);
    }
    expect(() => readWorkflowRecord(bytes)).not.toThrow();
  });

  test('an HTTP 429 records a failed request with its rate-limit headers', async () => {
    serve([
      {
        status: 429,
        body: { error: { message: 'Rate limit reached.', code: 'rate_limit_exceeded' } },
      },
    ]);
    const { record } = await runAgentWorkflow({
      workflow: workflow(),
      target: createModelClientTarget(adapter()),
    });
    expect(record.reason).toBe('target_error');
    expect(record.responseMetadata?.requests).toEqual([
      {
        operationId: 'model-1',
        outcome: 'failed',
        reported: true,
        headers: {
          'openai-processing-ms': '42',
          'x-ratelimit-remaining-requests': '99',
          'x-ratelimit-remaining-tokens': '149000',
          'x-request-id': 'req_fixture123',
        },
      },
    ]);
    expect(() => readWorkflowRecord(record)).not.toThrow();
  });
});
