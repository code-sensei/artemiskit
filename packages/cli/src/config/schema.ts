/**
 * Configuration schema for artemis.config.yaml
 */

import { z } from 'zod';

const ProviderConfigSchema = z.object({
  apiKey: z.string().optional(),
  baseUrl: z.string().optional(),
  defaultModel: z.string().optional(),
  timeout: z.number().optional(),
  maxRetries: z.number().optional(),
  // OpenAI specific
  organization: z.string().optional(),
  // Azure specific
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
  // Reasoning controls. Without these keys the loader strips them, so configured reasoning would
  // silently never reach the provider.
  /** OpenAI-compatible `reasoning_effort` sent with every request (openai provider). */
  reasoningEffort: z.enum(['none', 'minimal', 'low', 'medium', 'high', 'xhigh']).optional(),
  /**
   * The server's `total_tokens` counts hidden reasoning missing from `completion_tokens` (openai
   * provider, e.g. Google's Gemini endpoint for thinking models). Counts the difference as output.
   */
  totalIncludesHiddenReasoning: z.boolean().optional(),
  /** Ling thinking switch (ling provider). */
  thinking: z.object({ type: z.enum(['enabled', 'disabled']) }).optional(),
});

const StorageConfigSchema = z.object({
  type: z.enum(['supabase', 'local']).default('local'),
  url: z.string().optional(),
  anonKey: z.string().optional(),
  bucket: z.string().optional(),
  basePath: z.string().optional(),
});

const OutputConfigSchema = z.object({
  format: z.enum(['json', 'html', 'both']).default('json'),
  dir: z.string().default('./artemis-output'),
});

const CIConfigSchema = z.object({
  failOnRegression: z.boolean().default(true),
  regressionThreshold: z.number().min(0).max(1).default(0.05),
  baselineStrategy: z.enum(['latest', 'tagged', 'specific']).default('latest'),
  baselineRunId: z.string().optional(),
});

export const WorkflowJudgeLimitsSchema = z
  .object({
    maxRequests: z.number().int().positive().max(20),
    maxTokens: z.number().int().positive().max(1_000_000),
    maxOutputTokens: z.number().int().positive().max(100_000),
    timeoutMs: z.number().int().positive().max(60_000),
  })
  .strict();

export const ArtemisConfigSchema = z.object({
  project: z.string().default('default'),
  provider: z.string().optional(),
  model: z.string().optional(),
  providers: z.record(ProviderConfigSchema).optional(),
  workflowJudge: WorkflowJudgeLimitsSchema.optional(),
  storage: StorageConfigSchema.optional(),
  scenariosDir: z.string().default('./scenarios'),
  output: OutputConfigSchema.optional(),
  ci: CIConfigSchema.optional(),
});

export type ArtemisConfig = z.infer<typeof ArtemisConfigSchema>;
export type ProviderConfig = z.infer<typeof ProviderConfigSchema>;
export type StorageConfig = z.infer<typeof StorageConfigSchema>;
