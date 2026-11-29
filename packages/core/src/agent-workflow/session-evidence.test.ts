import { afterEach, describe, expect, setSystemTime, test } from 'bun:test';
import { createHash } from 'node:crypto';
import {
  FixtureConnectionTimeoutError,
  FixtureRateLimitError,
  PASSING_STEPS,
  WRONG_ID_STEPS,
  failingClient,
  fixtureCall,
  fixtureWorkflow,
  scriptedTarget,
} from './evidence-fixtures/default-evidence';
import { validateAgentWorkflow } from './parser';
import { readWorkflowRecord } from './records';
import { runAgentWorkflow } from './session';
import { type AgentTarget, createModelClientTarget } from './target';
import { WORKFLOW_TRANSCRIPT_TRUNCATION_MARKER } from './transcript-evidence';

const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const roundTrip = (record: unknown) => readWorkflowRecord(JSON.stringify(record));

afterEach(() => setSystemTime());

describe('workflow evidence options', () => {
  test('the schema accepts the opt-ins and rejects inconsistent or out-of-range settings', () => {
    expect(fixtureWorkflow({ trace: 'transcript' }).evidence.trace).toBe('transcript');
    expect(
      fixtureWorkflow({ trace: 'transcript', transcript_max_bytes: 4096 }).evidence
        .transcript_max_bytes
    ).toBe(4096);
    expect(fixtureWorkflow({ error_causes: true }).evidence.error_causes).toBe(true);
    expect(fixtureWorkflow().evidence).toEqual({
      trace: 'summary',
      artifacts: 'checksums',
      redact: true,
    });
    for (const bad of [
      { transcript_max_bytes: 4096 },
      { trace: 'transcript', transcript_max_bytes: 1023 },
      { trace: 'transcript', transcript_max_bytes: 524_289 },
      { trace: 'full' },
      { error_causes: 'yes' },
    ])
      expect(() => fixtureWorkflow(bad)).toThrow();
  });
});

describe('workflow transcript evidence', () => {
  test('records system, user, assistant, tool calls and results in order, keyed to events', async () => {
    const result = await runAgentWorkflow({
      workflow: fixtureWorkflow({ trace: 'transcript' }),
      target: scriptedTarget(PASSING_STEPS),
    });
    const { record } = result;

    expect(record.reason).toBe('finished');
    expect(record.taskVerification).toBe('passed');
    expect(record.configuration?.evidence).toEqual({
      trace: 'transcript',
      transcriptMaxBytes: 65_536,
      errorCauses: false,
    });
    expect(record).not.toHaveProperty('errorCause');
    const transcript = record.transcript;
    expect(transcript).toMatchObject({
      schemaVersion: '1',
      limitBytes: 65_536,
      truncated: false,
      omittedMessages: 0,
      redactions: 0,
    });
    expect(transcript?.messages).toEqual([
      { role: 'system', content: 'Copy document doc-42 into summary.txt.' },
      { role: 'user', content: 'Copy the document.' },
      {
        role: 'assistant',
        content: 'Step 1.',
        toolCalls: [
          { callIdHash: hash('call-read'), name: 'read_document', arguments: '{"id":"doc-42"}' },
        ],
      },
      { role: 'tool', content: expect.stringContaining('ALPHA'), callIdHash: hash('call-read') },
      {
        role: 'assistant',
        content: 'Step 2.',
        toolCalls: [
          {
            callIdHash: hash('call-write'),
            name: 'write_file',
            arguments: '{"path":"summary.txt","content":"ALPHA"}',
          },
        ],
      },
      { role: 'tool', content: expect.any(String), callIdHash: hash('call-write') },
      { role: 'assistant', content: 'done' },
    ]);
    const requested = record.events
      .filter((event) => event.type === 'tool_requested')
      .map((event) => event.requestedCallIdHash);
    expect(requested).toEqual([hash('call-read'), hash('call-write')]);
    expect(roundTrip(record)).toEqual(JSON.parse(JSON.stringify(record)));
  });

  test('a tool_failed run keeps the wrong argument and the tool error for diagnosis', async () => {
    const { record } = await runAgentWorkflow({
      workflow: fixtureWorkflow({ trace: 'transcript' }),
      target: scriptedTarget(WRONG_ID_STEPS),
    });

    expect(record.reason).toBe('tool_failed');
    const messages = record.transcript?.messages ?? [];
    expect(messages.at(-2)?.toolCalls?.[0]).toEqual({
      callIdHash: hash('call-wrong'),
      name: 'read_document',
      arguments: '{"id":"REF-41"}',
    });
    expect(messages.at(-1)).toEqual({
      role: 'tool',
      content: '{"status":"failed","code":"not_found"}',
      callIdHash: hash('call-wrong'),
    });
    expect(() => roundTrip(record)).not.toThrow();
  });

  test('the cap truncates with a marker, counts omitted messages and stays readable', async () => {
    const long = 'x'.repeat(3000);
    const target: AgentTarget = {
      ...scriptedTarget([]),
      turn: async (request) => {
        const seen = request.messages.filter((message) => message.role === 'tool').length;
        const calls =
          seen < 2 ? [fixtureCall(`call-${seen}`, 'read_document', { id: 'doc-42' })] : [];
        return {
          status: 'completed',
          id: 'answer',
          model: 'fixture-model',
          message: {
            role: 'assistant',
            content: long,
            ...(calls.length ? { tool_calls: calls } : {}),
          },
          tokens: { prompt: 2, completion: 1, total: 3 },
          usageAvailable: true,
          latencyMs: 1,
          finishReason: calls.length ? 'tool_calls' : 'stop',
        };
      },
    };
    const { record } = await runAgentWorkflow({
      workflow: fixtureWorkflow({ trace: 'transcript', transcript_max_bytes: 4096 }),
      target,
    });
    const transcript = record.transcript;

    expect(transcript?.truncated).toBe(true);
    expect(transcript?.limitBytes).toBe(4096);
    expect(transcript?.bytes).toBeLessThanOrEqual(4096);
    expect(transcript?.omittedMessages).toBeGreaterThan(0);
    const cut = transcript?.messages.find((message) => message.truncated);
    expect(cut?.content.endsWith(WORKFLOW_TRANSCRIPT_TRUNCATION_MARKER)).toBe(true);
    expect(transcript?.messages.at(-1)).toBe(cut);
    expect(() => roundTrip(record)).not.toThrow();
  });

  test('credentials are redacted and provider round-trip data is never kept', async () => {
    const target: AgentTarget = {
      ...scriptedTarget([]),
      turn: async (request) => {
        const seen = request.messages.filter((message) => message.role === 'tool').length;
        const calls = seen
          ? []
          : [
              {
                ...fixtureCall('call-key', 'read_document', {
                  id: 'doc-42',
                  note: 'Authorization: Bearer abcdef0123456789',
                }),
                extra_content: { google: { thought_signature: 'OPAQUE-SIGNATURE' } },
              },
            ];
        return {
          status: 'completed',
          id: 'answer',
          model: 'fixture-model',
          message: {
            role: 'assistant',
            content: seen ? 'done' : 'Using sk-proj-ABCDEFGHIJKLMNOPQRSTUVWX now.',
            ...(calls.length ? { tool_calls: calls } : {}),
          },
          tokens: { prompt: 2, completion: 1, total: 3 },
          usageAvailable: true,
          latencyMs: 1,
          finishReason: calls.length ? 'tool_calls' : 'stop',
        };
      },
    };
    const { record } = await runAgentWorkflow({
      workflow: validateAgentWorkflow({
        ...fixtureWorkflow({ trace: 'transcript' }),
        outcomes: {
          deterministic: [{ type: 'tool_trace', tool: 'read_document', minimum_calls: 1 }],
        },
      }),
      target,
    });
    const text = JSON.stringify(record.transcript);

    expect(text).not.toContain('sk-proj-ABCDEF');
    expect(text).not.toContain('abcdef0123456789');
    expect(text).not.toContain('OPAQUE-SIGNATURE');
    expect(text).not.toContain('extra_content');
    expect(text).toContain('[REDACTED]');
    expect(record.transcript?.redactions).toBeGreaterThanOrEqual(2);
    expect(() => roundTrip(record)).not.toThrow();
  });
});

describe('workflow target_error causes', () => {
  test('an HTTP provider error keeps reason and adds a sanitised cause', async () => {
    const { record } = await runAgentWorkflow({
      workflow: fixtureWorkflow({ error_causes: true }),
      target: createModelClientTarget(failingClient(new FixtureRateLimitError())),
    });

    // Read first: Bun's toMatchObject writes asymmetric matchers into the received object.
    expect(() => roundTrip(record)).not.toThrow();
    expect(record.execution).toBe('failed');
    expect(record.reason).toBe('target_error');
    expect(record.configuration?.evidence).toEqual({ trace: 'summary', errorCauses: true });
    expect(record).not.toHaveProperty('transcript');
    expect(record.errorCause).toMatchObject({
      class: 'FixtureRateLimitError',
      code: 'rate_limit_exceeded',
      httpStatus: 429,
      responseReceived: true,
      elapsedMs: expect.any(Number),
    });
    const message = record.errorCause?.message ?? '';
    expect(message).toContain('429 Rate limit reached');
    expect(message).not.toContain('sk-proj');
    expect(message).not.toContain('AbCdEfGh12345678');
  });

  test('a request timeout is told apart from a rate limit: no status, no response', async () => {
    const { record } = await runAgentWorkflow({
      workflow: fixtureWorkflow({ error_causes: true }),
      target: createModelClientTarget(failingClient(new FixtureConnectionTimeoutError())),
    });

    expect(record.reason).toBe('target_error');
    expect(record.errorCause).toEqual({
      class: 'FixtureConnectionTimeoutError',
      message: 'Request timed out.',
      responseReceived: false,
      elapsedMs: expect.any(Number),
    });
  });

  test('custom targets: thrown errors, missing causes and malformed causes', async () => {
    const custom = (turn: AgentTarget['turn']): AgentTarget => ({ ...scriptedTarget([]), turn });
    const thrown = await runAgentWorkflow({
      workflow: fixtureWorkflow({ error_causes: true }),
      target: custom(async () => {
        throw new FixtureRateLimitError();
      }),
    });
    expect(() => roundTrip(thrown.record)).not.toThrow();
    expect(thrown.record.errorCause?.class).toBe('FixtureRateLimitError');
    expect(thrown.record.errorCause?.httpStatus).toBe(429);

    const missing = await runAgentWorkflow({
      workflow: fixtureWorkflow({ error_causes: true }),
      target: custom(async () => ({ status: 'error', code: 'target_error' })),
    });
    expect(missing.record.reason).toBe('target_error');
    expect(missing.record.errorCause).toEqual({
      class: 'unknown',
      responseReceived: null,
      elapsedMs: expect.any(Number),
    });

    const malformed = await runAgentWorkflow({
      workflow: fixtureWorkflow({ error_causes: true }),
      target: custom(async () => ({
        status: 'error',
        code: 'target_error',
        cause: { class: 'bad class!', responseReceived: 'maybe' } as never,
      })),
    });
    expect(malformed.record.reason).toBe('target_error');
    expect(malformed.record.errorCause?.class).toBe('unknown');

    const resanitised = await runAgentWorkflow({
      workflow: fixtureWorkflow({ error_causes: true }),
      target: custom(async () => ({
        status: 'error',
        code: 'target_error',
        cause: {
          class: 'Error',
          message: 'key sk-proj-ABCDEFGHIJKLMNOPQRST leaked',
          responseReceived: null,
        },
      })),
    });
    expect(resanitised.record.errorCause?.message).toBe('key [REDACTED] leaked');
    for (const run of [thrown, missing, malformed, resanitised])
      expect(() => roundTrip(run.record)).not.toThrow();
  });

  test('no cause on other stop reasons, even when opted in', async () => {
    const { record } = await runAgentWorkflow({
      workflow: fixtureWorkflow({ error_causes: true }),
      target: scriptedTarget(WRONG_ID_STEPS),
    });
    expect(record.reason).toBe('tool_failed');
    expect(record).not.toHaveProperty('errorCause');
    expect(() => roundTrip(record)).not.toThrow();
  });

  test('opting in only adds fields: everything else matches the default record', async () => {
    setSystemTime(new Date('2026-11-29T00:00:00.000Z'));
    const run = async (evidence: Record<string, unknown>) =>
      (
        await runAgentWorkflow({
          workflow: fixtureWorkflow(evidence),
          target: createModelClientTarget(failingClient(new FixtureRateLimitError())),
        })
      ).record;
    const plain = await run({});
    const opted = structuredClone(await run({ trace: 'transcript', error_causes: true }));
    expect(opted.errorCause).toBeDefined();
    expect(opted.transcript).toBeDefined();
    opted.errorCause = undefined;
    opted.transcript = undefined;
    if (opted.configuration) opted.configuration.evidence = undefined;
    // The workflow definition changed, so its digest does too; nothing else may differ.
    const digest = plain.configuration?.sha256;
    if (opted.configuration && digest) opted.configuration.sha256 = digest;
    opted.outcomes.configurationSha256 = plain.outcomes.configurationSha256;
    expect(JSON.stringify(opted)).toBe(JSON.stringify(plain));
  });
});

describe('workflow record reader and opt-in evidence', () => {
  async function optedRecord() {
    return (
      await runAgentWorkflow({
        workflow: fixtureWorkflow({ trace: 'transcript', error_causes: true }),
        target: createModelClientTarget(failingClient(new FixtureRateLimitError())),
      })
    ).record;
  }

  test('accepts a consistent opted-in record', async () => {
    const record = await optedRecord();
    expect(() => roundTrip(record)).not.toThrow();
  });

  test('rejects opt-in fields that disagree with the configuration marker', async () => {
    // biome-ignore lint/suspicious/noExplicitAny: fixtures write deliberately invalid shapes.
    const mutations: Array<(record: Record<string, any>) => void> = [
      (record) => {
        record.configuration.evidence = undefined;
      },
      (record) => {
        record.configuration.evidence.errorCauses = false;
      },
      (record) => {
        record.configuration.evidence = { trace: 'summary', errorCauses: false };
        record.transcript = undefined;
        record.errorCause = undefined;
      },
      (record) => {
        record.transcript = undefined;
      },
      (record) => {
        record.errorCause = undefined;
      },
      (record) => {
        record.transcript.bytes = record.transcript.limitBytes + 1;
      },
      (record) => {
        record.transcript.limitBytes = 4096;
      },
      (record) => {
        record.transcript.omittedMessages = 1;
      },
      (record) => {
        record.errorCause.extra = 'raw provider text';
      },
      (record) => {
        record.errorCause.httpStatus = 99;
      },
    ];
    for (const mutate of mutations) {
      const record = JSON.parse(JSON.stringify(await optedRecord()));
      mutate(record);
      expect(() => roundTrip(record)).toThrow('Invalid or unsupported workflow record');
    }
  });

  test('rejects an error cause on a record that did not stop with target_error', async () => {
    const { record } = await runAgentWorkflow({
      workflow: fixtureWorkflow({ error_causes: true }),
      target: scriptedTarget(WRONG_ID_STEPS),
    });
    const forged = { ...record, errorCause: { class: 'Error', responseReceived: null } };
    expect(() => roundTrip(forged)).toThrow('Invalid or unsupported workflow record');
  });
});
