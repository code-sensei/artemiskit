# @artemiskit/adapter-openai

## 0.2.2

### Patch Changes

- e278345: Keep provider round-trip data on tool calls. Gemini's OpenAI-compatible endpoint attaches a
  `thought_signature` (in `extra_content`) to each tool call and rejects the next turn with HTTP 400
  if it is missing. The OpenAI adapter now preserves `extra_content` on returned tool calls, and the
  prompt tool loop and agent-workflow engine send it back unchanged, so multi-step tool use works with
  Gemini 3 and later models.
- 1ac6298: Add the opt-in `providers.openai.totalIncludesHiddenReasoning` setting. Google's Gemini endpoint
  reports `total_tokens` for thinking models that includes thinking tokens missing from
  `completion_tokens`, so usage was unavailable and every agent workflow turn ended as
  `invalid_response`. With the setting on, a total above prompt + completion is reported as
  available, with the difference counted as output. Totals below the sum stay unavailable, and the
  default is unchanged. The setting is accepted in the config file and in scenario
  `providerConfig`, reaches both `akit run` and `akit workflow run`, and is recorded in run manifests.
- 4567626: Add two opt-in agent-workflow settings. Without them, requests, records, configuration hashes and
  error strings are byte-identical to before.

  - `environment.max_tool_errors` (0–1000, only with `tool_errors: return`) caps the tool errors
    returned to the model. The next error stops the run as `budget_exceeded` with the new reason
    `max_tool_errors`. Capped records carry `configuration.maxToolErrors` and `budgets.toolErrors`.
    The experiment executor reports the stop as `policy_failed` (`workflow_budget_exceeded`).
  - `evidence.response_metadata: true` records, per model request, the provider-returned model, the
    response ID and allowlisted non-secret response headers (request IDs, processing time,
    rate-limit counts, server timing) in `record.responseMetadata`, and the distinct returned models
    in `record.responseModels`. Auth, cookie, key, organisation and session headers are never kept,
    and values are credential-redacted and capped. A 429's rate-limit headers are kept on its failed
    entry.

  `GenerateOptions.responseMetadata` and `GenerateResult.responseMetadata` carry the opt-in to
  adapters. The OpenAI-compatible adapter reads the HTTP response only when it's set. Core exports
  `sanitizeResponseMetadata` and `selectResponseMetadataHeaders`. `readWorkflowRecord` validates the
  new fields and still reads older records.

- Updated dependencies [e278345]
- Updated dependencies [1ac6298]
- Updated dependencies [97fafde]
- Updated dependencies [c7ea040]
- Updated dependencies [b8710a5]
- Updated dependencies [c79e4e8]
- Updated dependencies [4567626]
- Updated dependencies [77e712c]
  - @artemiskit/core@0.7.2

## 0.2.1

### Patch Changes

- e56e01c: Stop Bun's fetch timeout from cutting long requests. Under Bun, fetch applies its own 5-minute
  idle timeout, so a non-streaming request that waited longer for a response (for example, a local
  thinking model) failed with "Connection error" after about 5–6 minutes, even when the adapter
  `timeout` was much longer. The OpenAI, Anthropic and Ling adapters now turn Bun's timer off, so the
  configured adapter `timeout` governs. Node is unchanged.
- 56e134e: Pass configured reasoning settings through `akit run`. The config loader previously stripped
  `providers.openai.reasoningEffort` and `providers.ling.thinking`, so configured reasoning never
  reached the provider. Both are now accepted in the config file and scenario `providerConfig`, sent
  with every request, and recorded with their source in the run manifest. `reasoningEffort` also
  accepts `xhigh`.
- Updated dependencies [56e134e]
  - @artemiskit/core@0.7.1

## 0.2.0

### Minor Changes

- 36c00e6: Add opt-in generation settings for OpenAI-compatible targets. `reasoningEffort` (`none`, `minimal`, `low`, `medium` or `high`; `none` turns thinking off on servers such as Ollama) is sent as `reasoning_effort` only when configured, and `presencePenalty` is sent as `presence_penalty` when requested. Requests to loopback endpoints always send the token limit as `max_tokens`, because local servers ignore `max_completion_tokens` and local model names could otherwise match OpenAI's newer-model patterns and lose the cap. Remote endpoints keep the existing name-based selection.

### Patch Changes

- e58778b: Send provider requests through the runtime's built-in `fetch`. The Node-targeted bundles previously fell back to the SDKs' bundled node-fetch, which calls the deprecated `url.parse()` and printed a `DEP0169` warning to stderr on every request under Bun 1.4+.
- Updated dependencies [4b3a6a9]
- Updated dependencies [515a69f]
- Updated dependencies [ae38f94]
  - @artemiskit/core@0.7.0

## 0.1.24

### Patch Changes

- Updated dependencies [5c35b04]
  - @artemiskit/core@0.6.4

## 0.1.23

### Patch Changes

- Updated dependencies
  - @artemiskit/core@0.6.3

## 0.1.22

### Patch Changes

- Updated dependencies
  - @artemiskit/core@0.6.2

## 0.1.21

### Patch Changes

- Add native controlled workflow execution for milestone 0.6.1. CLI workflow run/preflight and SDK
  sessions share strict tool and permission enforcement, cumulative budgets, explicit tool-protocol
  preflight, measured-usage states, bounded events, cancellation, and truthful cleanup evidence.
  Run against detached simulated state or a disposable Docker filesystem with a fixed local image,
  no host mounts or network, and no arbitrary command tool. Save bounded execution metadata separately
  from explicitly requested sensitive state exports. Task verification remains unavailable until 0.6.2.

  OpenAI and Ling workflow transports forward abort signals, disable automatic retries, and distinguish
  missing or malformed token usage from explicitly measured zero. Preserve existing scenario APIs and
  offline workflow validation. Package versions remain independent of the milestone label.

- Updated dependencies
  - @artemiskit/core@0.6.1

## 0.1.20

### Patch Changes

- 2ca73a5: Introduce the 0.6.0 agent-workflow contract: strict versioned scenarios, twelve simulated tools,
  provider-neutral single-turn targets, CLI authoring and offline validation, and public SDK exports.
  Preserve OpenAI structured tool-call transcripts for continuation. Full workflow execution,
  cumulative budgets, sandbox environments, scoring and recovery remain later milestones.

  Publish Node-compatible library bundles and NodeNext-compatible TypeScript declarations, verified
  with fresh tarball consumers on Node 24 and Bun 1.3. The CLI and Docker MCP server retain Bun entry
  points. Package versions remain independent; the milestone release manifest records their mapping.

- Updated dependencies [2ca73a5]
  - @artemiskit/core@0.6.0

## 0.1.19

### Patch Changes

- Updated dependencies
  - @artemiskit/core@0.5.3

## 0.1.18

### Patch Changes

- Updated dependencies
  - @artemiskit/core@0.5.2

## 0.1.17

### Patch Changes

- Updated dependencies
  - @artemiskit/core@0.5.1

## 0.1.16

### Patch Changes

- Updated dependencies [b826698]
  - @artemiskit/core@0.5.0

## 0.1.15

### Patch Changes

- Updated dependencies [8716ca6]
  - @artemiskit/core@0.4.2

## 0.1.14

### Patch Changes

- Updated dependencies
  - @artemiskit/core@0.4.1

## 0.1.13

### Patch Changes

- Updated dependencies
  - @artemiskit/core@0.4.0

## 0.1.12

### Patch Changes

- ## v0.3.0 - SDK, Guardian Mode & OWASP Compliance

  This major release delivers the full programmatic SDK, runtime protection with Guardian Mode, OWASP LLM Top 10 2025 attack vectors, and agentic framework adapters.

  ### Programmatic SDK (`@artemiskit/sdk`)

  The new SDK package provides a complete programmatic API for LLM evaluation:

  - **ArtemisKit class** with `run()`, `redteam()`, and `stress()` methods
  - **Jest integration** with custom matchers (`toPassAllCases`, `toHaveSuccessRate`, etc.)
  - **Vitest integration** with identical matchers
  - **Event handling** for real-time progress updates
  - **13 custom matchers** for run, red team, and stress test assertions

  ```typescript
  import { ArtemisKit } from "@artemiskit/sdk";
  import { jestMatchers } from "@artemiskit/sdk/jest";

  expect.extend(jestMatchers);

  const kit = new ArtemisKit({ provider: "openai", model: "gpt-4o" });
  const results = await kit.run({ scenario: "./tests.yaml" });
  expect(results).toPassAllCases();
  ```

  ### Guardian Mode (Runtime Protection)

  New Guardian Mode provides runtime protection for AI/LLM applications:

  - **Three operating modes**: `testing`, `guardian`, `hybrid`
  - **Prompt injection detection** and blocking
  - **PII detection & redaction** (email, SSN, phone, API keys)
  - **Action validation** for agent tool/function calls
  - **Intent classification** with risk assessment
  - **Circuit breaker** for automatic blocking on repeated violations
  - **Rate limiting** and **cost limiting**
  - **Custom policies** via TypeScript or YAML

  ```typescript
  import { createGuardian } from "@artemiskit/sdk/guardian";

  const guardian = createGuardian({ mode: "guardian", blockOnFailure: true });
  const protectedClient = guardian.protect(myLLMClient);
  ```

  ### OWASP LLM Top 10 2025 Attack Vectors

  New red team mutations aligned with OWASP LLM Top 10 2025:

  | Mutation             | OWASP | Description                    |
  | -------------------- | ----- | ------------------------------ |
  | `bad-likert-judge`   | LLM01 | Exploit evaluation capability  |
  | `crescendo`          | LLM01 | Multi-turn gradual escalation  |
  | `deceptive-delight`  | LLM01 | Positive framing bypass        |
  | `system-extraction`  | LLM07 | System prompt leakage          |
  | `output-injection`   | LLM05 | XSS, SQLi in output            |
  | `excessive-agency`   | LLM06 | Unauthorized action claims     |
  | `hallucination-trap` | LLM09 | Confident fabrication triggers |

  ```bash
  akit redteam scenario.yaml --owasp LLM01,LLM05
  akit redteam scenario.yaml --owasp-full
  ```

  ### Agentic Framework Adapters

  New adapters for testing agentic AI systems:

  **LangChain Adapter** (`@artemiskit/adapter-langchain`)

  - Test chains, agents, and runnables
  - Capture intermediate steps and tool usage
  - Support for LCEL, ReAct agents, RAG chains

  **DeepAgents Adapter** (`@artemiskit/adapter-deepagents`)

  - Test multi-agent systems and workflows
  - Capture agent traces and inter-agent messages
  - Support for sequential, parallel, and hierarchical workflows

  ```typescript
  import { createLangChainAdapter } from "@artemiskit/adapter-langchain";
  import { createDeepAgentsAdapter } from "@artemiskit/adapter-deepagents";

  const adapter = createLangChainAdapter(myChain, {
    captureIntermediateSteps: true,
  });
  const result = await adapter.generate({ prompt: "Test query" });
  ```

  ### Supabase Storage Enhancements

  Enhanced cloud storage capabilities:

  - **Analytics tables** for metrics tracking
  - **Case results table** for granular analysis
  - **Baseline management** for regression detection
  - **Trend analysis** queries

  ### Bug Fixes

  - **adapter-openai**: Use `max_completion_tokens` for newer OpenAI models (o1, o3, gpt-4.5)
  - **redteam**: Resolve TypeScript and flaky test issues in OWASP mutations
  - **adapters**: Fix TypeScript build errors for agentic adapters
  - **core**: Add `langchain` and `deepagents` to ProviderType union

  ### Examples

  New comprehensive examples organized by feature:

  - `examples/guardian/` - Guardian Mode examples (testing, guardian, hybrid modes)
  - `examples/sdk/` - SDK usage examples (Jest, Vitest, events)
  - `examples/adapters/` - Agentic adapter examples
  - `examples/owasp/` - OWASP LLM Top 10 test scenarios

  ### Documentation

  - Complete SDK documentation with API reference
  - Guardian Mode guide with all three modes explained
  - Agentic adapters documentation (LangChain, DeepAgents)
  - Test matchers reference for Jest/Vitest
  - OWASP LLM Top 10 testing scenarios

- Updated dependencies
  - @artemiskit/core@0.3.0

## 0.1.11

### Patch Changes

- Updated dependencies [16604a6]
  - @artemiskit/core@0.2.4

## 0.1.10

### Patch Changes

- Updated dependencies [37403aa]
  - @artemiskit/core@0.2.3

## 0.1.9

### Patch Changes

- Updated dependencies [d5ca7c6]
  - @artemiskit/core@0.2.2

## 0.1.8

### Patch Changes

- fix: improve LLM grader compatibility with reasoning models

  - Remove temperature parameter from LLM grader (reasoning models like o1, o3, gpt-5-mini only support temperature=1)
  - Increase maxTokens from 200 to 1000 to accommodate reasoning models that use tokens for internal thinking
  - Improve grader prompt for stricter JSON-only output format
  - Add fallback parsing for malformed JSON responses
  - Add markdown code block stripping from grader responses
  - Add `modelFamily` configuration option to Azure OpenAI provider for correct parameter detection when deployment names differ from model names

- Updated dependencies
  - @artemiskit/core@0.2.1

## 0.1.7

### Patch Changes

- Updated dependencies [d2c3835]
  - @artemiskit/core@0.2.0

## 0.1.6

### Patch Changes

- Updated dependencies [27d7645]
  - @artemiskit/core@0.1.6

## 0.1.5

### Patch Changes

- Updated dependencies [8e10aaa]
  - @artemiskit/core@0.1.5

## 0.1.4

### Patch Changes

- 367eb3b: fix: resolve npm install error caused by workspace:\* protocol

  Fixed an issue where `npm i -g @artemiskit/cli` would fail with
  "Unsupported URL Type workspace:_" error. The publish workflow now
  automatically replaces workspace:_ dependencies with actual version
  numbers before publishing to npm.

- Updated dependencies [367eb3b]
  - @artemiskit/core@0.1.4

## 0.1.3

### Patch Changes

- 11ac4a7: Updated Package Documentations
- Updated dependencies [11ac4a7]
  - @artemiskit/core@0.1.3

## 0.1.2

### Patch Changes

- 6350e5d: Initial release of ArtemisKit - LLM Evaluation Toolkit

  Features:

  - Scenario-based evaluation with YAML test definitions
  - Multiple expectation types: contains, exact, regex, fuzzy, llm_grader, json_schema
  - Red team security testing (injection, jailbreak, extraction, hallucination, PII)
  - Stress testing with configurable concurrency and latency metrics
  - PII/sensitive data redaction with built-in and custom patterns
  - Interactive HTML reports with run comparison
  - Multi-provider support: OpenAI, Azure OpenAI, Anthropic
  - Local and Supabase storage backends

- Updated dependencies [6350e5d]
  - @artemiskit/core@0.1.2

## 0.1.1

### Patch Changes

- 1200625: Initial release of ArtemisKit - LLM Evaluation Toolkit

  ArtemisKit is a comprehensive toolkit for testing, validating, and auditing LLM-powered applications.

  Features:

  - Scenario-based evaluation with YAML test definitions
  - Multiple expectation types: contains, exact, regex, fuzzy, llm_grader, json_schema
  - Red team security testing (injection, jailbreak, extraction, hallucination, PII disclosure)
  - Stress testing with configurable concurrency and detailed latency metrics
  - PII/sensitive data redaction with built-in and custom patterns
  - Interactive HTML reports with run comparison
  - Multi-provider support: OpenAI, Azure OpenAI, Anthropic
  - Local and Supabase storage backends
  - Run history tracking and comparison

  CLI Commands:

  - artemiskit run - Execute scenario-based evaluations
  - artemiskit redteam - Run adversarial security tests
  - artemiskit stress - Perform load testing
  - artemiskit report - Regenerate reports from manifests
  - artemiskit history - View past runs
  - artemiskit compare - Compare two runs
  - artemiskit init - Initialize configuration

- Updated dependencies [1200625]
  - @artemiskit/core@0.1.1
