import { describe, expect, test } from 'bun:test';
import { validateAgentWorkflow } from './parser';
import { readWorkflowRecord } from './records';
import type { AgentWorkflow } from './schema';
import { runAgentWorkflow } from './session';
import type { AgentTarget, AgentTurnRequest } from './target';

function workflow(generation?: Record<string, unknown>): AgentWorkflow {
  return validateAgentWorkflow({
    version: '1',
    kind: 'agent_workflow',
    name: 'temperature',
    target: {
      provider: 'custom',
      model: 'fixture-model',
      ...(generation ? { generation } : {}),
    },
    environment: {
      type: 'simulated',
      policy: {
        network: 'denied',
        side_effects: 'denied',
        permissions: { documents: 'read' },
        budgets: { max_actions: 5, timeout_ms: 30_000 },
      },
    },
    tools: ['read_document'],
    workflow: {
      system_instructions: 'Answer.',
      initial_state: { documents: {} },
      turns: [{ role: 'user', content: 'Answer.' }],
    },
    outcomes: {
      deterministic: [{ type: 'policy', rule: 'permissions_respected', expected: 'passed' }],
    },
    evidence: { trace: 'summary', artifacts: 'checksums', redact: true },
  });
}

/** Answers every turn at once and keeps the requests the engine sent. */
function target(): AgentTarget & { requests: AgentTurnRequest[] } {
  const requests: AgentTurnRequest[] = [];
  return {
    provider: 'custom',
    requests,
    capabilities: async () => ({ status: 'available', toolUse: true, transportCancellation: true }),
    turn: async (request) => {
      requests.push(structuredClone(request));
      return {
        status: 'completed',
        id: 'answer',
        model: 'fixture-model',
        message: { role: 'assistant', content: 'done' },
        tokens: { prompt: 2, completion: 1, total: 3 },
        usageAvailable: true,
        latencyMs: 1,
        finishReason: 'stop',
      };
    },
  };
}

async function run(generation?: Record<string, unknown>) {
  const t = target();
  const result = await runAgentWorkflow({ workflow: workflow(generation), target: t });
  expect(result.record.execution).toBe('completed');
  expect(t.requests).toHaveLength(1);
  return { record: result.record, request: t.requests[0] };
}

describe('agent workflow temperature', () => {
  test('default is unchanged: temperature 0 is sent and recorded, in the same key order', async () => {
    const { record, request } = await run();
    expect(JSON.stringify(request.generation)).toBe('{"maxTokens":1024,"temperature":0}');
    expect(JSON.stringify(record.configuration?.generation)).toBe(
      '{"maxTokens":1024,"temperature":0}'
    );
    expect(readWorkflowRecord(JSON.parse(JSON.stringify(record))).configuration).toEqual(
      record.configuration
    );
  });

  test('a declared number is sent and recorded as before', async () => {
    const { record, request } = await run({ max_tokens: 64, temperature: 0.7 });
    expect(JSON.stringify(request.generation)).toBe('{"maxTokens":64,"temperature":0.7}');
    expect(record.configuration?.generation).toEqual({ maxTokens: 64, temperature: 0.7 });
  });

  test('provider_default sends no temperature and records null', async () => {
    const { record, request } = await run({ temperature: 'provider_default' });
    expect(request.generation).not.toHaveProperty('temperature');
    expect(JSON.stringify(request.generation)).toBe('{"maxTokens":1024}');
    expect(JSON.stringify(record.configuration?.generation)).toBe(
      '{"maxTokens":1024,"temperature":null}'
    );
    const saved = readWorkflowRecord(JSON.parse(JSON.stringify(record)));
    expect(saved.configuration?.generation.temperature).toBeNull();
  });

  test('the workflow schema accepts only a number or provider_default', () => {
    expect(workflow({ temperature: 'provider_default' }).target.generation?.temperature).toBe(
      'provider_default'
    );
    // An empty YAML value (`temperature:`) parses to null; it must not opt out silently.
    for (const temperature of [null, 'default', 'provider-default', 2.5, -1])
      expect(() => workflow({ temperature })).toThrow();
  });

  test('saved records accept a number or null and still require the field', async () => {
    const { record } = await run();
    const generation = record.configuration?.generation;
    const withGeneration = (value: unknown) => ({
      ...record,
      configuration: { ...record.configuration, generation: value },
    });
    expect(() =>
      readWorkflowRecord(withGeneration({ ...generation, temperature: 1 }))
    ).not.toThrow();
    expect(() =>
      readWorkflowRecord(withGeneration({ ...generation, temperature: null }))
    ).not.toThrow();
    expect(() =>
      readWorkflowRecord(withGeneration({ ...generation, temperature: 'provider_default' }))
    ).toThrow();
    expect(() => readWorkflowRecord(withGeneration({ maxTokens: 1024 }))).toThrow();
  });
});
