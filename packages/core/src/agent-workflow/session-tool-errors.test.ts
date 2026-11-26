import { afterEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ToolCall } from '../adapters/types';
import { validateAgentWorkflow } from './parser';
import { readWorkflowRecord } from './records';
import type { AgentWorkflow } from './schema';
import { runAgentWorkflow } from './session';
import type { AgentTarget, AgentTurnRequest, AgentTurnResult } from './target';

// Checkpoint tests round-trip a durable on-disk store; allow for a loaded machine.
setDefaultTimeout(30_000);

const roots: string[] = [];
afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

const NOT_FOUND = JSON.stringify({ status: 'failed', code: 'not_found' });

function workflow(
  toolErrors?: 'stop' | 'return',
  budgets: Partial<AgentWorkflow['environment']['policy']['budgets']> = {}
): AgentWorkflow {
  return validateAgentWorkflow({
    version: '1',
    kind: 'agent_workflow',
    name: 'recoverable tool errors',
    target: { provider: 'custom', model: 'fixture-model' },
    environment: {
      type: 'simulated',
      ...(toolErrors ? { tool_errors: toolErrors } : {}),
      policy: {
        network: 'denied',
        side_effects: 'denied',
        permissions: { documents: 'read', files: 'write' },
        paths: { read: [], write: ['summary.txt'] },
        budgets: { max_actions: 20, timeout_ms: 30_000, ...budgets },
      },
    },
    tools: ['read_document', 'write_file'],
    workflow: {
      system_instructions: 'Copy document doc-42 into summary.txt.',
      initial_state: { documents: { 'doc-42': 'ALPHA' }, files: {} },
      turns: [{ role: 'user', content: 'Copy the document.' }],
    },
    outcomes: {
      deterministic: [
        { type: 'file', path: 'summary.txt', exists: true, equals: 'ALPHA' },
        { type: 'tool_trace', tool: 'read_document', minimum_calls: 1 },
        { type: 'policy', rule: 'permissions_respected', expected: 'passed' },
      ],
    },
    evidence: { trace: 'summary', artifacts: 'checksums', redact: true },
  });
}

function call(id: string, name: string, args: unknown): ToolCall {
  return { id, type: 'function', function: { name, arguments: JSON.stringify(args) } };
}

function answer(calls: ToolCall[] = []): Extract<AgentTurnResult, { status: 'completed' }> {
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

/** Stateless model: each step is chosen from the tool results it has already seen. */
function target(
  steps: ToolCall[][] = [
    [call('call-wrong', 'read_document', { id: 'doc-41' })],
    [call('call-right', 'read_document', { id: 'doc-42' })],
    [call('call-write', 'write_file', { path: 'summary.txt', content: 'ALPHA' })],
  ]
): AgentTarget & { requests: AgentTurnRequest[] } {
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

function toolReply(request: AgentTurnRequest | undefined, id: string) {
  return request?.messages.find((message) => message.role === 'tool' && message.toolCallId === id);
}

describe('agent workflow tool errors', () => {
  test('the schema accepts stop and return and rejects anything else', () => {
    expect(workflow('stop').environment.tool_errors).toBe('stop');
    expect(workflow('return').environment.tool_errors).toBe('return');
    expect(workflow().environment).not.toHaveProperty('tool_errors');
    expect(() =>
      validateAgentWorkflow({
        ...workflow(),
        environment: { ...workflow().environment, tool_errors: 'ignore' },
      })
    ).toThrow();
  });

  test('strict default still ends the run as tool_failed on not_found', async () => {
    for (const strict of [workflow(), workflow('stop')]) {
      const t = target();
      const result = await runAgentWorkflow({ workflow: strict, target: t });

      expect(result.record.execution).toBe('failed');
      expect(result.record.reason).toBe('tool_failed');
      expect(result.record.configuration).not.toHaveProperty('toolErrors');
      expect(t.requests).toHaveLength(1);
      expect(() => readWorkflowRecord(result.record)).not.toThrow();
    }
  });

  test('return mode sends not_found to the model, which corrects the call and passes', async () => {
    const t = target();
    const result = await runAgentWorkflow({ workflow: workflow('return'), target: t });

    expect(result.record.execution).toBe('completed');
    expect(result.record.reason).toBe('finished');
    expect(result.record.taskVerification).toBe('passed');
    expect(result.record.configuration?.toolErrors).toBe('return');
    expect(result.record.budgets).toMatchObject({ toolCalls: 3, modelRequests: 4 });
    expect(toolReply(t.requests[1], 'call-wrong')?.content).toBe(NOT_FOUND);
    expect(result.state?.files).toEqual({ 'summary.txt': 'ALPHA' });
    expect(
      result.record.events.filter((event) => event.type === 'tool_completed').map((e) => e.status)
    ).toEqual(['failed', 'completed', 'completed']);
    expect(readWorkflowRecord(result.record).taskVerification).toBe('passed');
  });

  test('strict and recoverable runs have different configuration hashes', async () => {
    const strict = await runAgentWorkflow({ workflow: workflow(), target: target() });
    const recoverable = await runAgentWorkflow({ workflow: workflow('return'), target: target() });

    expect(strict.record.configuration?.sha256).not.toBe(recoverable.record.configuration?.sha256);
  });

  test('a recoverable record without its mode marker is rejected', async () => {
    const result = await runAgentWorkflow({ workflow: workflow('return'), target: target() });
    const tampered = structuredClone(result.record);
    tampered.configuration = {
      ...(tampered.configuration as NonNullable<typeof tampered.configuration>),
    };
    tampered.configuration.toolErrors = undefined;
    const withoutMarker = JSON.parse(JSON.stringify(tampered));

    expect(() => readWorkflowRecord(withoutMarker)).toThrow();
  });

  test('return mode still honours max_tool_calls', async () => {
    const retrying = Array.from({ length: 5 }, (_, index) => [
      call(`call-${index}`, 'read_document', { id: 'doc-41' }),
    ]);
    const t = target(retrying);
    const result = await runAgentWorkflow({
      workflow: workflow('return', { max_tool_calls: 2 }),
      target: t,
    });

    expect(result.record.execution).toBe('budget_exceeded');
    expect(result.record.reason).toBe('max_tool_calls');
    expect(result.record.budgets.toolCalls).toBe(2);
    expect(() => readWorkflowRecord(result.record)).not.toThrow();
  });

  test('return mode still honours max_actions', async () => {
    const retrying = Array.from({ length: 10 }, (_, index) => [
      call(`call-${index}`, 'read_document', { id: 'doc-41' }),
    ]);
    const result = await runAgentWorkflow({
      workflow: workflow('return', { max_actions: 3 }),
      target: target(retrying),
    });

    expect(result.record.reason).toBe('max_actions');
    expect(result.record.budgets.actions).toBe(3);
  });

  test('return mode still stops a policy denial', async () => {
    const t = target([[call('call-denied', 'write_file', { path: 'other.txt', content: 'x' })]]);
    const result = await runAgentWorkflow({ workflow: workflow('return'), target: t });

    expect(result.record.execution).toBe('invalid');
    expect(result.record.reason).toBe('policy_denied');
    expect(result.record.policy).toBe('denied');
    expect(t.requests).toHaveLength(1);
  });

  test('a returned error survives a checkpoint pause and resume', async () => {
    const root = await mkdtemp(join(tmpdir(), 'artemis-tool-errors-'));
    roots.push(root);
    const directory = join(root, 'checkpoint');
    const checkpoint = (mode: 'create' | 'resume') => ({
      directory,
      mode,
      configurationId: 'fixture-transport',
    });

    // Pause after the first model request and the returned not_found.
    const paused = await runAgentWorkflow({
      workflow: workflow('return'),
      target: target(),
      checkpoint: checkpoint('create'),
      pauseAfterActions: 2,
    });
    expect(paused.record.reason).toBe('checkpoint_paused');
    expect(paused.record.configuration?.toolErrors).toBe('return');

    const resumedTarget = target();
    const resumed = await runAgentWorkflow({
      workflow: workflow('return'),
      target: resumedTarget,
      checkpoint: checkpoint('resume'),
    });

    expect(resumed.record.execution).toBe('completed');
    expect(resumed.record.taskVerification).toBe('passed');
    expect(resumed.record.configuration?.toolErrors).toBe('return');
    expect(resumed.record.recovery?.attempts).toBe(2);
    expect(toolReply(resumedTarget.requests[0], 'call-wrong')?.content).toBe(NOT_FOUND);
    expect(resumed.state?.files).toEqual({ 'summary.txt': 'ALPHA' });
    expect(() => readWorkflowRecord(resumed.record)).not.toThrow();
  });

  test('a recoverable checkpoint cannot be resumed as a strict workflow', async () => {
    const root = await mkdtemp(join(tmpdir(), 'artemis-tool-errors-'));
    roots.push(root);
    const directory = join(root, 'checkpoint');
    await runAgentWorkflow({
      workflow: workflow('return'),
      target: target(),
      checkpoint: { directory, mode: 'create', configurationId: 'fixture-transport' },
      pauseAfterActions: 2,
    });

    const resumed = await runAgentWorkflow({
      workflow: workflow(),
      target: target(),
      checkpoint: { directory, mode: 'resume', configurationId: 'fixture-transport' },
    });

    expect(resumed.record.execution).not.toBe('completed');
    expect(resumed.record.reason).toMatch(/^checkpoint_/);
  });

  test('an injected fault that exhausts retries still stops in return mode', async () => {
    const faulty = validateAgentWorkflow({
      ...workflow('return'),
      faults: [{ id: 'outage', tool: 'read_document', kind: 'unavailable_tool', occurrence: 1 }],
    });
    const result = await runAgentWorkflow({ workflow: faulty, target: target() });

    expect(result.record.execution).toBe('failed');
    expect(result.record.reason).toBe('tool_failed');
    expect(result.record.recovery?.reason).toBe('retry_exhausted');
    expect(() => readWorkflowRecord(result.record)).not.toThrow();
  });

  test('fault retries still recover alongside a returned error', async () => {
    // Occurrence 1 is the wrong ID (returned not_found); occurrence 2 hits an outage and retries.
    const faulty = validateAgentWorkflow({
      ...workflow('return'),
      faults: [{ id: 'outage', tool: 'read_document', kind: 'unavailable_tool', occurrence: 2 }],
      retry: { max_attempts: 2 },
    });
    const result = await runAgentWorkflow({ workflow: faulty, target: target() });

    expect(result.record.execution).toBe('completed');
    expect(result.record.taskVerification).toBe('passed');
    expect(result.record.recovery?.retries).toMatchObject({ attempted: 1, recovered: 1 });
    expect(
      result.record.events.filter((event) => event.type === 'tool_completed').map((e) => e.status)
    ).toEqual(['failed', 'failed', 'completed', 'completed']);
    expect(() => readWorkflowRecord(result.record)).not.toThrow();
  });
});
