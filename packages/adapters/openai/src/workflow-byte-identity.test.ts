import { afterEach, beforeEach, describe, expect, setSystemTime, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateAgentWorkflow } from '../../../core/src/agent-workflow/parser';
import { runAgentWorkflow } from '../../../core/src/agent-workflow/session';
import { createModelClientTarget } from '../../../core/src/agent-workflow/target';
import { OpenAIAdapter } from './client';

/**
 * Default-setting OpenAI adapter evidence: the exact HTTP request bodies the adapter sends, its
 * `generate()` result, and the workflow records it produces through `createModelClientTarget`.
 * `workflow-byte-identity.golden.json` was generated at commit 34d70c4, before provider response
 * metadata existed, so an adapter that only reads metadata on opt-in must still match it.
 */
const golden = JSON.parse(
  readFileSync(join(import.meta.dir, 'workflow-byte-identity.golden.json'), 'utf8')
) as Record<string, string>;

type Reply = { status: number; body: unknown; headers?: Record<string, string> };

/** Response headers a real provider sends; the default path must not record any of them. */
const PROVIDER_HEADERS = {
  'content-type': 'application/json',
  'x-request-id': 'req_fixture123',
  'openai-processing-ms': '42',
  'x-ratelimit-remaining-requests': '99',
  'set-cookie': '__cf_bm=secret-cookie; path=/',
};

function completion(tool?: { id: string; name: string; args: unknown }) {
  return {
    id: 'chatcmpl-fixture',
    object: 'chat.completion',
    created: 1_764_374_400,
    model: 'fixture-model-2026-11-01',
    choices: [
      {
        index: 0,
        finish_reason: tool ? 'tool_calls' : 'stop',
        message: {
          role: 'assistant',
          content: tool ? null : 'done',
          ...(tool
            ? {
                tool_calls: [
                  {
                    id: tool.id,
                    type: 'function',
                    function: { name: tool.name, arguments: JSON.stringify(tool.args) },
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

/** Serve scripted replies from `globalThis.fetch`, recording every request line and body. */
async function withFetch<T>(
  replies: Reply[],
  run: () => Promise<T>
): Promise<{ result: T; requests: { method: string; url: string; body: string }[] }> {
  const original = globalThis.fetch;
  const requests: { method: string; url: string; body: string }[] = [];
  let index = 0;
  globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    requests.push({
      method: init?.method ?? 'GET',
      url: String(input),
      body: typeof init?.body === 'string' ? init.body : '',
    });
    const reply = replies[Math.min(index++, replies.length - 1)];
    return new Response(JSON.stringify(reply.body), {
      status: reply.status,
      headers: { ...PROVIDER_HEADERS, ...reply.headers },
    });
  }) as typeof fetch;
  try {
    return { result: await run(), requests };
  } finally {
    globalThis.fetch = original;
  }
}

function adapter() {
  return new OpenAIAdapter({
    provider: 'openai',
    apiKey: 'sk-fixture-not-a-real-key-000000',
    baseUrl: 'https://compatible.example.test/v1',
  });
}

function adapterWorkflow(evidence: Record<string, unknown> = {}) {
  return validateAgentWorkflow({
    version: '1',
    kind: 'agent_workflow',
    name: 'adapter byte identity',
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
    evidence: { trace: 'summary', artifacts: 'checksums', redact: true, ...evidence },
  });
}

const PASSING_REPLIES: Reply[] = [
  {
    status: 200,
    body: completion({ id: 'call-read', name: 'read_file', args: { path: 'allowed.txt' } }),
  },
  { status: 200, body: completion() },
];
const RATE_LIMIT_REPLY: Reply = {
  status: 429,
  body: {
    error: { message: 'Rate limit reached.', type: 'requests', code: 'rate_limit_exceeded' },
  },
};

/** Default-setting adapter evidence, serialised as 2-space JSON. */
async function buildAdapterDefaultEvidence(): Promise<Record<string, string>> {
  const serialise = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
  const workflowRun = (replies: Reply[]) =>
    withFetch(replies, async () => {
      const { record } = await runAgentWorkflow({
        workflow: adapterWorkflow(),
        target: createModelClientTarget(adapter()),
      });
      return record;
    });
  const passing = await workflowRun(PASSING_REPLIES);
  const limited = await workflowRun([RATE_LIMIT_REPLY]);
  const generated = await withFetch(PASSING_REPLIES.slice(1), () =>
    adapter().generate({ prompt: 'Hello', maxTokens: 16, temperature: 0, maxRetries: 0 })
  );
  const rejected = await withFetch([RATE_LIMIT_REPLY], () =>
    adapter()
      .generate({ prompt: 'Hello', maxRetries: 0 })
      .then(
        () => 'resolved',
        (error: unknown) => (error instanceof Error ? error.message : String(error))
      )
  );
  return {
    workflowCompletedRequests: serialise(passing.requests),
    workflowCompletedRecord: serialise(passing.result),
    workflowRateLimitedRequests: serialise(limited.requests),
    workflowRateLimitedRecord: serialise(limited.result),
    generateResult: serialise(generated.result),
    generateRequests: serialise(generated.requests),
    generateRejection: serialise(rejected.result),
  };
}

beforeEach(() => setSystemTime(new Date('2026-11-29T00:00:00.000Z')));
afterEach(() => setSystemTime());

describe('OpenAI adapter default workflow byte identity', () => {
  test('default requests, results, records and error strings match the pre-feature bytes', async () => {
    const current = await buildAdapterDefaultEvidence();
    expect(Object.keys(current).sort()).toEqual(Object.keys(golden).sort());
    for (const [name, bytes] of Object.entries(golden)) expect(current[name]).toBe(bytes);
  });

  test('default outputs record no response metadata', async () => {
    for (const bytes of Object.values(await buildAdapterDefaultEvidence())) {
      expect(bytes).not.toContain('req_fixture123');
      expect(bytes).not.toContain('responseMetadata');
      expect(bytes).not.toContain('secret-cookie');
    }
  });
});
