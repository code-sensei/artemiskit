/**
 * Core types and interfaces for model adapters
 */
import type { ResponseMetadata } from './response-metadata';

/**
 * Chat message format compatible with OpenAI/Anthropic
 */
export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'function' | 'tool';
  content: string;
  name?: string;
  /** The provider tool-call ID this tool result answers. */
  toolCallId?: string;
  function_call?: {
    name: string;
    arguments: string;
  };
  tool_calls?: ToolCall[];
}

export interface ToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
  /**
   * Provider data attached to the call that must be sent back unchanged with the call in later
   * turns, e.g. Gemini's `{ google: { thought_signature } }` on its OpenAI-compatible endpoint.
   * Gemini 3+ rejects a follow-up turn whose function calls lack their thought signatures.
   */
  extra_content?: Record<string, unknown>;
}

/**
 * Options for generating a completion
 */
export interface GenerateOptions {
  /** Optional transport cancellation; consult capabilities before relying on it. */
  signal?: AbortSignal;
  /** Override retries per request when a host owns cumulative admission budgets. */
  maxRetries?: number;
  prompt: string | ChatMessage[];
  model?: string;
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  /**
   * Presence penalty (-2 to 2). Sent by the OpenAI-compatible adapter as `presence_penalty`;
   * adapters without such a request field ignore it.
   */
  presencePenalty?: number;
  seed?: number;
  stop?: string[];
  functions?: FunctionDefinition[];
  tools?: ToolDefinition[];
  responseFormat?: { type: 'text' | 'json_object' };
  metadata?: Record<string, unknown>;
  providerOptions?: { ling?: LingRequestOptions };
  /**
   * Opt-in: also return `GenerateResult.responseMetadata` (the provider's `model` and response
   * `id`, and allowlisted non-secret headers). Adapters that cannot read it ignore the flag.
   */
  responseMetadata?: boolean;
}

export interface LingRequestOptions {
  thinking?: { type: 'enabled' | 'disabled' };
  enableSearch?: boolean;
  searchOptions?: Record<string, unknown>;
}

/**
 * Function/Tool definitions for function calling
 */
export interface FunctionDefinition {
  name: string;
  description?: string;
  parameters: Record<string, unknown>;
}

export interface ToolDefinition {
  type: 'function';
  function: FunctionDefinition;
}

/**
 * Token usage information
 */
export interface TokenUsage {
  prompt: number;
  completion: number;
  total: number;
}

/**
 * Result from a generation request
 */
export interface GenerateResult {
  /** False when zero counts are placeholders rather than provider-reported usage. */
  usageAvailable?: boolean;
  id: string;
  model: string;
  text: string;
  tokens: TokenUsage;
  latencyMs: number;
  finishReason?: 'stop' | 'length' | 'function_call' | 'tool_calls' | 'content_filter';
  functionCall?: {
    name: string;
    arguments: string;
  };
  toolCalls?: ToolCall[];
  raw?: unknown;
  /** Present only when the request set `responseMetadata: true` and the adapter supports it. */
  responseMetadata?: ResponseMetadata;
}

/**
 * Model capabilities
 */
export interface ModelCapabilities {
  transportCancellation?: boolean;
  streaming: boolean;
  functionCalling: boolean;
  toolUse: boolean;
  maxContext: number;
  vision?: boolean;
  jsonMode?: boolean;
}

/**
 * ModelClient interface - All adapters must implement this
 */
export interface ModelClient {
  readonly provider: string;

  generate(options: GenerateOptions): Promise<GenerateResult>;

  stream?(options: GenerateOptions, onChunk: (chunk: string) => void): AsyncIterable<string>;

  embed?(text: string, model?: string): Promise<number[]>;

  capabilities(): Promise<ModelCapabilities>;

  close?(): Promise<void>;
}

/**
 * Provider types - all supported providers
 */
export type ProviderType =
  | 'openai'
  | 'azure-openai'
  | 'vercel-ai'
  | 'anthropic'
  | 'langchain'
  | 'deepagents'
  | 'ling'
  | 'google'
  | 'mistral'
  | 'cohere'
  | 'huggingface'
  | 'ollama'
  | 'langchain'
  | 'deepagents'
  | 'custom';

/**
 * Base adapter configuration
 */
export interface BaseAdapterConfig {
  provider: ProviderType;
  apiKey?: string;
  baseUrl?: string;
  defaultModel?: string;
  timeout?: number;
  maxRetries?: number;
}

/**
 * OpenAI-specific configuration
 */
export interface OpenAIAdapterConfig extends BaseAdapterConfig {
  provider: 'openai';
  organization?: string;
  /** Opt-in `reasoning_effort`; `none` turns thinking off on servers that support it. */
  reasoningEffort?: 'none' | 'minimal' | 'low' | 'medium' | 'high';
  /** Opt-in: `total_tokens` includes hidden reasoning tokens, counted as output when present. */
  totalIncludesHiddenReasoning?: boolean;
}

/**
 * Azure OpenAI-specific configuration
 */
export interface AzureOpenAIAdapterConfig extends BaseAdapterConfig {
  provider: 'azure-openai';
  resourceName: string;
  deploymentName: string;
  apiVersion: string;
  /** Optional separate deployment name for embedding models */
  embeddingDeploymentName?: string;
  /**
   * Model family for parameter detection (e.g., 'gpt-5-mini' when deployment is '5-mini')
   * Used to determine which API parameters to use (max_tokens vs max_completion_tokens)
   */
  modelFamily?: string;
}

/**
 * Vercel AI SDK configuration
 */
export interface VercelAIAdapterConfig extends BaseAdapterConfig {
  provider: 'vercel-ai';
  underlyingProvider: 'openai' | 'azure' | 'anthropic' | 'google' | 'mistral';
  providerConfig?: Record<string, unknown>;
}

/**
 * Anthropic-specific configuration (Post-MVP)
 */
export interface AnthropicAdapterConfig extends BaseAdapterConfig {
  provider: 'anthropic';
}

export interface LingAdapterConfig extends BaseAdapterConfig {
  provider: 'ling';
  thinking?: LingRequestOptions['thinking'];
  enableSearch?: boolean;
  searchOptions?: Record<string, unknown>;
}

/**
 * LangChain adapter configuration
 */
export interface LangChainAdapterConfig extends BaseAdapterConfig {
  provider: 'langchain';
  /** Type of LangChain runnable */
  runnableType?: 'chain' | 'agent' | 'llm' | 'runnable';
  /** Name identifier for the chain/agent */
  name?: string;
  /** Capture intermediate steps from agents */
  captureIntermediateSteps?: boolean;
  /** Custom input key */
  inputKey?: string;
  /** Custom output key */
  outputKey?: string;
}

/**
 * DeepAgents adapter configuration
 */
export interface DeepAgentsAdapterConfig extends BaseAdapterConfig {
  provider: 'deepagents';
  /** Name identifier for the agent system */
  name?: string;
  /** Capture agent execution traces */
  captureTraces?: boolean;
  /** Capture inter-agent messages */
  captureMessages?: boolean;
  /** Maximum execution time in milliseconds */
  executionTimeout?: number;
}

/**
 * Union type for all adapter configs
 */
export type AdapterConfig =
  | OpenAIAdapterConfig
  | AzureOpenAIAdapterConfig
  | VercelAIAdapterConfig
  | AnthropicAdapterConfig
  | LingAdapterConfig
  | LangChainAdapterConfig
  | DeepAgentsAdapterConfig
  | BaseAdapterConfig;
