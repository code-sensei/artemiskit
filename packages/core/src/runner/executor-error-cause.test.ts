import { describe, expect, it } from 'bun:test';
import type { ModelClient } from '../adapters/types';
import {
  FixtureConnectionTimeoutError,
  FixtureRateLimitError,
  fixtureCall,
  toolGenerationFailedCase,
} from '../agent-workflow/evidence-fixtures/default-evidence';
import { ScenarioSchema } from '../scenario/schema';
import { executeCase } from './executor';

describe('TOOL_GENERATION_FAILED error causes (toolLoop.errorCauses)', () => {
  it('keeps the error string and latency and adds a sanitised HTTP cause', async () => {
    const result = await toolGenerationFailedCase(new FixtureRateLimitError(), {
      errorCauses: true,
    });

    expect(result.error).toBe('TOOL_GENERATION_FAILED');
    expect(result.reason).toBe('TOOL_GENERATION_FAILED');
    expect(result.latencyMs).toBe(4);
    expect(result.attempt_evidence?.[0]?.error_code).toBe('tool_error');
    const cause = structuredClone(result.errorCause);
    expect(cause?.class).toBe('FixtureRateLimitError');
    expect(cause?.code).toBe('rate_limit_exceeded');
    expect(cause?.httpStatus).toBe(429);
    expect(cause?.responseReceived).toBe(true);
    expect(typeof cause?.elapsedMs).toBe('number');
    expect(cause?.message).toContain('429 Rate limit reached');
    expect(cause?.message).not.toContain('sk-proj');
  });

  it('tells a request timeout apart from a rate limit', async () => {
    const result = await toolGenerationFailedCase(new FixtureConnectionTimeoutError(), {
      errorCauses: true,
    });

    expect(result.error).toBe('TOOL_GENERATION_FAILED');
    expect(result.errorCause).toEqual({
      class: 'FixtureConnectionTimeoutError',
      message: 'Request timed out.',
      responseReceived: false,
      elapsedMs: expect.any(Number),
    });
  });

  it('records nothing without the opt-in, and parsed scenarios carry no new key', async () => {
    const result = await toolGenerationFailedCase(new FixtureRateLimitError());
    expect(result).not.toHaveProperty('errorCause');
    const parsed = ScenarioSchema.parse({
      name: 'x',
      setup: { toolLoop: { enabled: true } },
      cases: [{ id: 'a', prompt: 'p', expected: { type: 'exact', value: 'v' } }],
    });
    expect(parsed.setup?.toolLoop).not.toHaveProperty('errorCauses');
  });

  it('applies run redaction to the cause message when redaction is enabled', async () => {
    const scenario = ScenarioSchema.parse({
      name: 'redacted tool loop',
      provider: 'custom',
      model: 'fixture-model',
      redaction: { enabled: true, patterns: ['ORDER-\\d+'] },
      setup: {
        tools: [
          {
            type: 'function',
            function: { name: 'lookup_order', parameters: { type: 'object', properties: {} } },
          },
        ],
        fixtures: { lookup_order: [{ result: { status: 'delivered' } }] },
        toolLoop: { enabled: true, errorCauses: true },
      },
      cases: [{ id: 'c', prompt: 'p', expected: { type: 'contains', values: ['x'] } }],
    });
    let calls = 0;
    const client: ModelClient = {
      provider: 'custom',
      generate: async () => {
        if (++calls > 1) throw new Error('upstream failed for ORDER-1234');
        return {
          id: 'first',
          model: 'fixture-model',
          text: '',
          tokens: { prompt: 1, completion: 1, total: 2 },
          latencyMs: 1,
          finishReason: 'tool_calls' as const,
          toolCalls: [fixtureCall('call-1', 'lookup_order', {})],
        };
      },
      capabilities: async () => ({
        streaming: false,
        functionCalling: true,
        toolUse: true,
        maxContext: 1,
      }),
    };
    const result = await executeCase(scenario.cases[0], { client, scenario });
    expect(result.error).toBe('TOOL_GENERATION_FAILED');
    expect(result.errorCause?.message).toBe('upstream failed for [REDACTED]');
  });

  it('adds no cause to a TOOL_LOOP_TIMEOUT', async () => {
    const scenario = ScenarioSchema.parse({
      name: 'deadline',
      provider: 'custom',
      model: 'fixture-model',
      setup: {
        tools: [
          {
            type: 'function',
            function: { name: 'lookup_order', parameters: { type: 'object', properties: {} } },
          },
        ],
        fixtures: { lookup_order: [{ result: { status: 'delivered' } }] },
        toolLoop: { enabled: true, errorCauses: true, timeoutMs: 50 },
      },
      cases: [{ id: 'c', prompt: 'p', expected: { type: 'contains', values: ['x'] } }],
    });
    let calls = 0;
    const client: ModelClient = {
      provider: 'custom',
      generate: async (options) => {
        if (++calls > 1)
          return new Promise((_, reject) =>
            options.signal?.addEventListener('abort', () => reject(new Error('aborted')))
          );
        return {
          id: 'first',
          model: 'fixture-model',
          text: '',
          tokens: { prompt: 1, completion: 1, total: 2 },
          latencyMs: 1,
          finishReason: 'tool_calls' as const,
          toolCalls: [fixtureCall('call-1', 'lookup_order', {})],
        };
      },
      capabilities: async () => ({
        streaming: false,
        functionCalling: true,
        toolUse: true,
        maxContext: 1,
      }),
    };
    const result = await executeCase(scenario.cases[0], { client, scenario });
    expect(result.error).toBe('TOOL_LOOP_TIMEOUT');
    expect(result).not.toHaveProperty('errorCause');
  });
});
