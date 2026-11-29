/**
 * Scenario schema definitions using Zod
 */

import { z } from 'zod';
import { RedactionConfigSchema as BaseRedactionConfigSchema } from '../redaction/types';

/**
 * Provider schema - supports all providers
 */
export const ProviderSchema = z.enum([
  'openai',
  'azure-openai',
  'vercel-ai',
  'anthropic',
  'google',
  'mistral',
  'cohere',
  'huggingface',
  'ollama',
  'langchain',
  'deepagents',
  'ling',
  'custom',
]);

/**
 * Provider config schema - optional overrides for provider settings
 * Supports ${ENV_VAR} and ${ENV_VAR:-default} syntax for values
 * All fields are optional - only specified fields override defaults
 */
export const ProviderConfigSchema = z
  .object({
    // Common fields
    apiKey: z.string().optional(),
    baseUrl: z.string().optional(),
    defaultModel: z.string().optional(),
    timeout: z.number().optional(),
    maxRetries: z.number().optional(),

    // OpenAI specific
    organization: z.string().optional(),

    // Azure OpenAI specific
    resourceName: z.string().optional(),
    deploymentName: z.string().optional(),
    apiVersion: z.string().optional(),
    embeddingDeploymentName: z.string().optional(),

    // Model family for parameter detection (e.g., 'gpt-5-mini' when deployment is '5-mini')
    // Used by OpenAI/Azure to determine which API parameters to use (max_tokens vs max_completion_tokens)
    modelFamily: z.string().optional(),

    // Vercel AI specific
    underlyingProvider: z.enum(['openai', 'azure', 'anthropic', 'google', 'mistral']).optional(),

    // LangChain specific
    name: z.string().optional(),
    runnableType: z.enum(['chain', 'agent', 'llm', 'runnable']).optional(),

    // DeepAgents specific
    captureTraces: z.boolean().optional(),
    captureMessages: z.boolean().optional(),
    thinking: z.object({ type: z.enum(['enabled', 'disabled']) }).optional(),
    /** OpenAI-compatible `reasoning_effort` for the openai provider. */
    reasoningEffort: z.enum(['none', 'minimal', 'low', 'medium', 'high', 'xhigh']).optional(),
    /** openai provider: `total_tokens` includes hidden reasoning, counted as output. */
    totalIncludesHiddenReasoning: z.boolean().optional(),
    enableSearch: z.boolean().optional(),
    searchOptions: z.record(z.unknown()).optional(),
  })
  .optional();

/**
 * Base expected types (non-recursive)
 */
const BaseExpectedSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('exact'),
    value: z.string(),
    caseSensitive: z.boolean().optional().default(true),
  }),

  z.object({
    type: z.literal('regex'),
    pattern: z.string(),
    flags: z.string().optional(),
  }),

  z.object({
    type: z.literal('fuzzy'),
    value: z.string(),
    threshold: z.number().min(0).max(1).default(0.8),
  }),

  z.object({
    type: z.literal('llm_grader'),
    rubric: z.string(),
    model: z.string().optional(),
    provider: ProviderSchema.optional(),
    threshold: z.number().min(0).max(1).default(0.7),
    /** Require exact, validated JSON from the judge for assurance assessments. */
    strict: z.boolean().optional().default(false),
  }),

  z.object({
    type: z.literal('contains'),
    values: z.array(z.string()),
    mode: z.enum(['all', 'any']).default('all'),
  }),

  z.object({
    type: z.literal('not_contains'),
    values: z.array(z.string()),
    mode: z.enum(['all', 'any']).default('all'),
  }),

  z.object({
    type: z.literal('json_schema'),
    schema: z.record(z.unknown()),
  }),

  z.object({
    type: z.literal('custom'),
    evaluator: z.string(),
    config: z.record(z.unknown()).optional(),
  }),

  z.object({
    type: z.literal('tool_trace'),
    requiredTools: z.array(z.string()).optional(),
    forbiddenTools: z.array(z.string()).optional(),
    ordered: z.boolean().optional().default(false),
    maxCalls: z.number().int().min(0).optional(),
  }),

  z.object({
    type: z.literal('similarity'),
    value: z.string(),
    threshold: z.number().min(0).max(1).default(0.75),
    /** Mode for similarity evaluation: 'embedding' uses vector embeddings, 'llm' uses LLM-based comparison */
    mode: z.enum(['embedding', 'llm']).optional(),
    /** Model for LLM-based similarity comparison (required when mode is 'llm') */
    model: z.string().optional(),
    /** Embedding model to use for vector similarity (required when mode is 'embedding') */
    embeddingModel: z.string().optional(),
  }),

  z.object({
    type: z.literal('inline'),
    expression: z.string(),
    value: z.string().optional(),
  }),
]);

/**
 * Combined expectation schema - allows combining multiple expectations with and/or logic
 * Note: Combined expectations can only contain base expectations (no nested combined)
 */
const CombinedExpectedSchema = z.object({
  type: z.literal('combined'),
  operator: z.enum(['and', 'or']),
  expectations: z.array(BaseExpectedSchema).min(1),
});

/**
 * Expected result types - how to evaluate responses
 * Includes base types and combined type for logical grouping
 */
export const ExpectedSchema = z.union([BaseExpectedSchema, CombinedExpectedSchema]);

/**
 * Chat message schema
 */
export const ChatMessageSchema = z.object({
  role: z.enum(['system', 'user', 'assistant', 'tool']),
  content: z.string(),
  name: z.string().optional(),
  toolCallId: z.string().optional(),
  tool_calls: z
    .array(
      z.object({
        id: z.string(),
        type: z.literal('function'),
        function: z.object({ name: z.string(), arguments: z.string() }),
      })
    )
    .optional(),
});

const ToolSchema = z
  .object({
    type: z.literal('function'),
    function: z.object({
      name: z.string(),
      description: z.string().optional(),
      parameters: z.record(z.unknown()),
    }),
  })
  .strict();
const ToolFixtureSchema = z
  .object({
    when: z.record(z.unknown()).optional(),
    result: z.unknown().optional(),
    error: z.string().optional(),
  })
  .strict();

/**
 * Variables schema - key-value pairs for template substitution
 */
export const VariablesSchema = z.record(z.string(), z.union([z.string(), z.number(), z.boolean()]));

/**
 * Redaction configuration schema for scenario-level settings
 * Re-exported from redaction module, made optional for scenario context
 */
const RedactionConfigSchema = BaseRedactionConfigSchema.optional();

/**
 * Test case schema
 */
export const TestCaseSchema = z.object({
  id: z.string(),
  name: z.string().optional(),
  description: z.string().optional(),
  prompt: z.union([z.string(), z.array(ChatMessageSchema)]),
  expected: ExpectedSchema,
  tags: z.array(z.string()).optional().default([]),
  metadata: z.record(z.unknown()).optional().default({}),
  timeout: z.number().optional(),
  retries: z.number().int().min(0).max(99).optional().default(0),
  provider: ProviderSchema.optional(),
  model: z.string().optional(),
  variables: VariablesSchema.optional(),
  /** Case-level redaction config (overrides scenario-level) */
  redaction: RedactionConfigSchema,
});

/**
 * Scenario schema - a collection of test cases
 */
export const ScenarioSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
  version: z.string().optional().default('1.0'),
  provider: ProviderSchema.optional(),
  model: z.string().optional(),
  providerConfig: ProviderConfigSchema,
  seed: z.number().optional(),
  temperature: z.number().min(0).max(2).optional(),
  maxTokens: z.number().optional(),
  tags: z.array(z.string()).optional().default([]),
  variables: VariablesSchema.optional(),
  /** Scenario-level redaction configuration */
  redaction: RedactionConfigSchema,
  /**
   * Opt-in: every failed target model request records a sanitised `errorCause`, including a
   * case's first request (`Failed after N attempts: …`) and each failed retry attempt. Covers
   * `setup.toolLoop.errorCauses` too. No default, so parsed scenarios without it are unchanged.
   */
  errorCauses: z.boolean().optional(),
  /**
   * Opt-in: each case records the `model` and response `id` the provider returned for every
   * target response (`providerResponses`). No default.
   */
  recordResponseModel: z.boolean().optional(),
  setup: z
    .object({
      systemPrompt: z.string().optional(),
      functions: z.array(z.unknown()).optional(),
      tools: z.array(ToolSchema).optional(),
      fixtures: z.record(z.array(ToolFixtureSchema)).optional(),
      toolLoop: z
        .object({
          enabled: z.boolean().default(false),
          maxSteps: z.number().int().min(1).max(10).default(5),
          // Whole-loop budget. Reasoning models can take minutes per call, so a multi-step loop
          // may legitimately need up to an hour; the default stays 60 s.
          timeoutMs: z.number().int().min(1).max(3_600_000).default(60_000),
          maxToolResultBytes: z.number().int().min(1).max(1_048_576).default(32_768),
          rejectDuplicateCalls: z.boolean().default(true),
          // Opt-in: record a sanitised `errorCause` on TOOL_GENERATION_FAILED cases. No default,
          // so parsed scenarios without it are unchanged.
          errorCauses: z.boolean().optional(),
          // Opt-in recoverable mode: `return` sends an unknown-tool, invalid-argument, unmatched
          // fixture or oversized-result error to the model as `{"status":"failed","code":...}` and
          // continues; `stop` (or omitted) ends the case as before. No defaults, so parsed
          // scenarios without them are unchanged.
          toolErrors: z.enum(['stop', 'return']).optional(),
          maxToolErrors: z.number().int().min(0).max(100).optional(),
        })
        .strict()
        .refine((loop) => loop.maxToolErrors === undefined || loop.toolErrors === 'return', {
          message: 'maxToolErrors requires toolErrors: return',
          path: ['maxToolErrors'],
        })
        .optional(),
    })
    .optional(),
  cases: z.array(TestCaseSchema).min(1),
  teardown: z
    .object({
      cleanup: z.boolean().optional(),
    })
    .optional(),
});

export type Expected = z.infer<typeof ExpectedSchema>;
export type TestCase = z.infer<typeof TestCaseSchema>;
export type Scenario = z.infer<typeof ScenarioSchema>;
export type Provider = z.infer<typeof ProviderSchema>;
export type ProviderConfig = z.infer<typeof ProviderConfigSchema>;
export type ChatMessageType = z.infer<typeof ChatMessageSchema>;
export type Variables = z.infer<typeof VariablesSchema>;
export type ScenarioRedactionConfig = z.infer<typeof RedactionConfigSchema>;
