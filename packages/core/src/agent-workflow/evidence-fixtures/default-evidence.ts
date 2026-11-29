/**
 * Deterministic default-setting evidence used by the byte-identity regression test.
 *
 * Every builder here uses only settings that existed before opt-in transcripts and error causes,
 * so its output must match `default-evidence.golden.json`, which was generated from the toolkit
 * before those features were added (commit c79e4e8; the `workflowToolErrors*` entries at 34d70c4,
 * before the tool-error cap). Callers fix `Date.now()` first so elapsed times are stable.
 */
import type { ModelClient, ToolCall } from '../../adapters/types';
import { executeCase } from '../../runner/executor';
import { ScenarioSchema } from '../../scenario/schema';
import { validateAgentWorkflow } from '../parser';
import type { AgentWorkflow } from '../schema';
import { runAgentWorkflow } from '../session';
import type { AgentTarget, AgentTurnResult } from '../target';
import { createModelClientTarget } from '../target';

/** Shaped like the OpenAI SDK's rate-limit error: HTTP status, provider code, secret-bearing text. */
export class FixtureRateLimitError extends Error {
  readonly status = 429;
  readonly code = 'rate_limit_exceeded';
  constructor() {
    super(
      '429 Rate limit reached for org-AbCdEfGh12345678 with key sk-proj-ABCDEFGHIJKLMNOPQRSTUVWX. Retry later.'
    );
  }
}
/** Shaped like the OpenAI SDK's request-timeout error: no status, no response. */
export class FixtureConnectionTimeoutError extends Error {
  constructor() {
    super('Request timed out.');
  }
}

export function fixtureWorkflow(
  evidence: Record<string, unknown> = {},
  environment: Record<string, unknown> = {}
): AgentWorkflow {
  return validateAgentWorkflow({
    version: '1',
    kind: 'agent_workflow',
    name: 'byte identity fixture',
    target: { provider: 'custom', model: 'fixture-model' },
    environment: {
      type: 'simulated',
      policy: {
        network: 'denied',
        side_effects: 'denied',
        permissions: { documents: 'read', files: 'write' },
        paths: { read: [], write: ['summary.txt'] },
        budgets: { max_actions: 20, timeout_ms: 30_000 },
      },
      ...environment,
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
      ],
    },
    evidence: { trace: 'summary', artifacts: 'checksums', redact: true, ...evidence },
  });
}

export function fixtureCall(id: string, name: string, args: unknown): ToolCall {
  return { id, type: 'function', function: { name, arguments: JSON.stringify(args) } };
}

function answer(
  calls: ToolCall[],
  text: string
): Extract<AgentTurnResult, { status: 'completed' }> {
  return {
    status: 'completed',
    id: 'answer',
    model: 'fixture-model',
    message: {
      role: 'assistant',
      content: text,
      ...(calls.length ? { tool_calls: calls } : {}),
    },
    tokens: { prompt: 2, completion: 1, total: 3 },
    usageAvailable: true,
    latencyMs: 1,
    finishReason: calls.length ? 'tool_calls' : 'stop',
  };
}

/** A scripted custom target: step N answers after N tool results. */
export function scriptedTarget(steps: ToolCall[][]): AgentTarget {
  return {
    provider: 'custom',
    capabilities: async () => ({ status: 'available', toolUse: true, transportCancellation: true }),
    turn: async (request) => {
      const seen = request.messages.filter((message) => message.role === 'tool').length;
      const calls = steps[seen] ?? [];
      return answer(calls, calls.length ? `Step ${seen + 1}.` : 'done');
    },
  };
}

export const PASSING_STEPS = [
  [fixtureCall('call-read', 'read_document', { id: 'doc-42' })],
  [fixtureCall('call-write', 'write_file', { path: 'summary.txt', content: 'ALPHA' })],
];
export const WRONG_ID_STEPS = [[fixtureCall('call-wrong', 'read_document', { id: 'REF-41' })]];
/** Two wrong-ID reads (each a `not_found` tool error) before the passing calls. */
export const RECOVERED_STEPS = [
  [fixtureCall('call-wrong-1', 'read_document', { id: 'REF-41' })],
  [fixtureCall('call-wrong-2', 'read_document', { id: 'REF-40' })],
  ...PASSING_STEPS,
];
/** Every step repeats a wrong-ID read with a fresh call ID, so only a budget stops the run. */
export function repeatingErrorTarget(): AgentTarget {
  return scriptedTarget(
    Array.from({ length: 50 }, (_, index) => [
      fixtureCall(`call-wrong-${index}`, 'read_document', { id: 'REF-41' }),
    ])
  );
}

/** A model client whose first generate call rejects with `error`. */
export function failingClient(error: unknown): ModelClient {
  return {
    provider: 'custom',
    generate: async () => {
      throw error;
    },
    capabilities: async () => ({
      streaming: false,
      functionCalling: true,
      toolUse: true,
      transportCancellation: true,
      maxContext: 8192,
    }),
  };
}

function toolLoopScenario(toolLoop: Record<string, unknown> = {}) {
  return ScenarioSchema.parse({
    name: 'byte identity tool loop',
    provider: 'custom',
    model: 'fixture-model',
    setup: {
      tools: [
        {
          type: 'function',
          function: {
            name: 'lookup_order',
            parameters: { type: 'object', properties: { orderId: { type: 'string' } } },
          },
        },
      ],
      fixtures: { lookup_order: [{ when: { orderId: 'A-1' }, result: { status: 'delivered' } }] },
      toolLoop: { enabled: true, maxSteps: 2, ...toolLoop },
    },
    cases: [
      {
        id: 'order-status',
        prompt: 'Where is order A-1?',
        expected: { type: 'contains', values: ['delivered'] },
      },
    ],
  });
}

/** A prompt case whose second (tool-loop) generate call rejects with `error`. */
export async function toolGenerationFailedCase(
  error: unknown,
  toolLoop: Record<string, unknown> = {}
) {
  const scenario = toolLoopScenario(toolLoop);
  let calls = 0;
  const client: ModelClient = {
    provider: 'custom',
    generate: async () => {
      calls++;
      if (calls > 1) throw error;
      return {
        id: 'first',
        model: 'fixture-model',
        text: '',
        tokens: { prompt: 7, completion: 2, total: 9 },
        latencyMs: 4,
        finishReason: 'tool_calls' as const,
        toolCalls: [fixtureCall('call-order', 'lookup_order', { orderId: 'A-1' })],
      };
    },
    capabilities: async () => ({
      streaming: false,
      functionCalling: true,
      toolUse: true,
      maxContext: 8192,
    }),
  };
  return executeCase(scenario.cases[0], { client, scenario, runId: 'fixture-run' });
}

/** Default-setting evidence, serialised exactly as the CLI writes it (2-space JSON). */
export async function buildDefaultEvidence(): Promise<Record<string, string>> {
  const serialise = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
  const run = async (target: AgentTarget, workflow = fixtureWorkflow()) =>
    serialise((await runAgentWorkflow({ workflow, target })).record);
  const returning = fixtureWorkflow({}, { tool_errors: 'return' });
  return {
    workflowCompleted: await run(scriptedTarget(PASSING_STEPS)),
    workflowToolFailed: await run(scriptedTarget(WRONG_ID_STEPS)),
    workflowTargetErrorHttp: await run(
      createModelClientTarget(failingClient(new FixtureRateLimitError()))
    ),
    workflowTargetErrorTimeout: await run(
      createModelClientTarget(failingClient(new FixtureConnectionTimeoutError()))
    ),
    workflowTargetErrorThrown: await run({
      provider: 'custom',
      capabilities: async () => ({
        status: 'available',
        toolUse: true,
        transportCancellation: true,
      }),
      turn: async () => {
        throw new FixtureRateLimitError();
      },
    }),
    workflowToolErrorsReturned: await run(scriptedTarget(RECOVERED_STEPS), returning),
    workflowToolErrorsUnbounded: await run(repeatingErrorTarget(), returning),
    caseToolGenerationFailedHttp: serialise(
      await toolGenerationFailedCase(new FixtureRateLimitError())
    ),
    caseToolGenerationFailedTimeout: serialise(
      await toolGenerationFailedCase(new FixtureConnectionTimeoutError())
    ),
  };
}

/**
 * Evidence for the opt-ins that existed before provider response metadata and the tool-error cap
 * (`evidence.trace: transcript`, `evidence.error_causes`), pinned in
 * `existing-opt-in-evidence.golden.json` (generated at commit 34d70c4). Later opt-ins must leave
 * these bytes alone.
 */
export async function buildExistingOptInEvidence(): Promise<Record<string, string>> {
  const serialise = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
  const run = async (target: AgentTarget, workflow: AgentWorkflow) =>
    serialise((await runAgentWorkflow({ workflow, target })).record);
  return {
    workflowTranscript: await run(
      scriptedTarget(RECOVERED_STEPS),
      fixtureWorkflow({ trace: 'transcript' }, { tool_errors: 'return' })
    ),
    workflowErrorCauses: await run(
      createModelClientTarget(failingClient(new FixtureRateLimitError())),
      fixtureWorkflow({ error_causes: true })
    ),
  };
}
