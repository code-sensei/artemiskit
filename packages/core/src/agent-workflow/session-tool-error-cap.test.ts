import { afterEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ToolCall } from '../adapters/types';
import { fixtureCall, fixtureWorkflow } from './evidence-fixtures/default-evidence';
import { readWorkflowRecord } from './records';
import { AgentWorkflowSchema } from './schema';
import { runAgentWorkflow } from './session';
import type { AgentTarget, AgentTurnRequest, AgentTurnResult } from './target';

// Checkpoint tests round-trip a durable on-disk store; allow for a loaded machine.
setDefaultTimeout(30_000);

const roots: string[] = [];
afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

const capped = (maxToolErrors: number) =>
  fixtureWorkflow({}, { tool_errors: 'return', max_tool_errors: maxToolErrors });

const wrong = (index: number) =>
  fixtureCall(`call-wrong-${index}`, 'read_document', { id: `REF-${index}` });
const RECOVERING = [
  [wrong(1)],
  [wrong(2)],
  [fixtureCall('call-read', 'read_document', { id: 'doc-42' })],
  [fixtureCall('call-write', 'write_file', { path: 'summary.txt', content: 'ALPHA' })],
];
const UNBOUNDED = Array.from({ length: 50 }, (_, index) => [wrong(index)]);

function answer(calls: ToolCall[]): Extract<AgentTurnResult, { status: 'completed' }> {
  return {
    status: 'completed',
    id: 'answer',
    model: 'fixture-model',
    message: {
      role: 'assistant',
      content: calls.length ? '' : 'done',
      ...(calls.length ? { tool_calls: calls } : {}),
    },
    tokens: { prompt: 2, completion: 1, total: 3 },
    usageAvailable: true,
    latencyMs: 1,
    finishReason: calls.length ? 'tool_calls' : 'stop',
  };
}

/** Stateless model: step N answers after N tool results. */
function target(steps: ToolCall[][]): AgentTarget & { requests: AgentTurnRequest[] } {
  const requests: AgentTurnRequest[] = [];
  return {
    provider: 'custom',
    requests,
    capabilities: async () => ({ status: 'available', toolUse: true, transportCancellation: true }),
    turn: async (request) => {
      requests.push(structuredClone(request));
      const seen = request.messages.filter((message) => message.role === 'tool').length;
      return answer(steps[seen] ?? []);
    },
  };
}

describe('workflow tool-error cap', () => {
  test('the schema accepts a cap only with tool_errors: return', () => {
    const base = fixtureWorkflow({}, { tool_errors: 'return' });
    const parse = (environment: Record<string, unknown>) =>
      AgentWorkflowSchema.safeParse({
        ...base,
        environment: { ...base.environment, ...environment },
      }).success;
    expect(parse({ max_tool_errors: 0 })).toBe(true);
    expect(parse({ max_tool_errors: 10 })).toBe(true);
    expect(parse({ max_tool_errors: 1000 })).toBe(true);
    expect(parse({ max_tool_errors: 1001 })).toBe(false);
    expect(parse({ max_tool_errors: -1 })).toBe(false);
    expect(parse({ max_tool_errors: 1.5 })).toBe(false);
    expect(parse({ max_tool_errors: '3' })).toBe(false);
    expect(parse({ tool_errors: 'stop', max_tool_errors: 3 })).toBe(false);
    const strict = fixtureWorkflow();
    expect(
      AgentWorkflowSchema.safeParse({
        ...strict,
        environment: { ...strict.environment, max_tool_errors: 3 },
      }).success
    ).toBe(false);
  });

  test('errors within the cap go back to the model and are counted', async () => {
    const { record } = await runAgentWorkflow({ workflow: capped(2), target: target(RECOVERING) });
    expect(record.execution).toBe('completed');
    expect(record.taskVerification).toBe('passed');
    expect(record.configuration?.maxToolErrors).toBe(2);
    expect(record.budgets.toolErrors).toBe(2);
    expect(() => readWorkflowRecord(record)).not.toThrow();
  });

  test('the error past the cap stops the run as max_tool_errors and is never returned', async () => {
    const model = target(UNBOUNDED);
    const { record } = await runAgentWorkflow({ workflow: capped(2), target: model });
    expect(record.execution).toBe('budget_exceeded');
    expect(record.reason).toBe('max_tool_errors');
    expect(record.budgets).toMatchObject({ toolErrors: 3, toolCalls: 3, modelRequests: 3 });
    expect(record.taskVerification).toBe('unavailable');
    expect(record.outcomes.reason).toBe('execution_incomplete');
    // The model saw two returned errors; the third ended the run instead.
    expect(model.requests).toHaveLength(3);
    expect(model.requests[2].messages.filter((message) => message.role === 'tool')).toHaveLength(2);
    expect(() => readWorkflowRecord(record)).not.toThrow();
  });

  test('a cap of zero stops on the first tool error', async () => {
    const { record } = await runAgentWorkflow({ workflow: capped(0), target: target(UNBOUNDED) });
    expect(record.reason).toBe('max_tool_errors');
    expect(record.budgets.toolErrors).toBe(1);
    expect(record.budgets.toolCalls).toBe(1);
    expect(() => readWorkflowRecord(record)).not.toThrow();
  });

  test('without a cap, returned errors stop only at max_actions, as before', async () => {
    const { record } = await runAgentWorkflow({
      workflow: fixtureWorkflow({}, { tool_errors: 'return' }),
      target: target(UNBOUNDED),
    });
    expect(record.reason).toBe('max_actions');
    expect(record.budgets).not.toHaveProperty('toolErrors');
    expect(record.configuration).not.toHaveProperty('maxToolErrors');
  });

  test('the cap is part of the configuration hash only when set', async () => {
    const hashOf = async (workflow: ReturnType<typeof fixtureWorkflow>) =>
      (await runAgentWorkflow({ workflow, target: target(RECOVERING) })).record.configuration
        ?.sha256;
    const unset = await hashOf(fixtureWorkflow({}, { tool_errors: 'return' }));
    expect(await hashOf(capped(5))).not.toBe(unset);
    expect(await hashOf(capped(5))).not.toBe(await hashOf(capped(6)));
  });

  test('records whose cap evidence is inconsistent are rejected', async () => {
    const { record: stopped } = await runAgentWorkflow({
      workflow: capped(2),
      target: target(UNBOUNDED),
    });
    const { record: completed } = await runAgentWorkflow({
      workflow: capped(2),
      target: target(RECOVERING),
    });
    const tamper = (source: typeof stopped, change: (value: typeof stopped) => void) => {
      const copy = structuredClone(source);
      change(copy);
      // Serialised, as saved records are, so a field set to undefined is absent.
      return () => readWorkflowRecord(JSON.stringify(copy));
    };
    expect(
      tamper(completed, (value) => {
        value.budgets.toolErrors = undefined;
      })
    ).toThrow();
    expect(
      tamper(completed, (value) => {
        value.budgets.toolErrors = 3;
      })
    ).toThrow();
    expect(
      tamper(completed, (value) => {
        if (value.configuration) value.configuration.maxToolErrors = undefined;
      })
    ).toThrow();
    expect(
      tamper(stopped, (value) => {
        value.budgets.toolErrors = 2;
      })
    ).toThrow();
    expect(
      tamper(stopped, (value) => {
        if (value.configuration) value.configuration.toolErrors = undefined;
      })
    ).toThrow();
    expect(
      tamper(stopped, (value) => {
        if (value.configuration) value.configuration.maxToolErrors = undefined;
        value.budgets.toolErrors = undefined;
      })
    ).toThrow();
  });

  test('records written before the cap existed still read', () => {
    const golden = JSON.parse(
      readFileSync(join(import.meta.dir, 'evidence-fixtures/default-evidence.golden.json'), 'utf8')
    ) as Record<string, string>;
    for (const name of ['workflowToolErrorsReturned', 'workflowToolErrorsUnbounded'])
      expect(() => readWorkflowRecord(golden[name])).not.toThrow();
  });

  test('the count survives a checkpoint pause and resume', async () => {
    const root = await mkdtemp(join(tmpdir(), 'artemis-tool-error-cap-'));
    roots.push(root);
    const checkpoint = (mode: 'create' | 'resume') => ({
      directory: join(root, 'checkpoint'),
      mode,
      configurationId: 'fixture-transport',
    });
    // Pause after the first model request and its returned error.
    const paused = await runAgentWorkflow({
      workflow: capped(1),
      target: target(UNBOUNDED),
      checkpoint: checkpoint('create'),
      pauseAfterActions: 2,
    });
    expect(paused.record.reason).toBe('checkpoint_paused');
    expect(paused.record.budgets.toolErrors).toBe(1);

    const resumed = await runAgentWorkflow({
      workflow: capped(1),
      target: target(UNBOUNDED),
      checkpoint: checkpoint('resume'),
    });
    expect(resumed.record.reason).toBe('max_tool_errors');
    expect(resumed.record.budgets.toolErrors).toBe(2);
    expect(() => readWorkflowRecord(resumed.record)).not.toThrow();
  });

  test('a capped checkpoint cannot be resumed without its cap', async () => {
    const root = await mkdtemp(join(tmpdir(), 'artemis-tool-error-cap-'));
    roots.push(root);
    const directory = join(root, 'checkpoint');
    await runAgentWorkflow({
      workflow: capped(3),
      target: target(UNBOUNDED),
      checkpoint: { directory, mode: 'create', configurationId: 'fixture-transport' },
      pauseAfterActions: 2,
    });
    const resumed = await runAgentWorkflow({
      workflow: fixtureWorkflow({}, { tool_errors: 'return' }),
      target: target(UNBOUNDED),
      checkpoint: { directory, mode: 'resume', configurationId: 'fixture-transport' },
    });
    expect(resumed.record.execution).not.toBe('completed');
    expect(resumed.record.reason).toMatch(/^checkpoint_/);
  });
});
