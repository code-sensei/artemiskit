# @artemiskit/sdk

## 0.7.2

### Patch Changes

- Updated dependencies [e278345]
- Updated dependencies [1ac6298]
- Updated dependencies [97fafde]
- Updated dependencies [c7ea040]
- Updated dependencies [b8710a5]
- Updated dependencies [c79e4e8]
- Updated dependencies [4567626]
- Updated dependencies [77e712c]
  - @artemiskit/core@0.7.2
  - @artemiskit/reports@0.6.2
  - @artemiskit/redteam@0.3.15

## 0.7.1

### Patch Changes

- Updated dependencies [56e134e]
  - @artemiskit/core@0.7.1
  - @artemiskit/redteam@0.3.14
  - @artemiskit/reports@0.6.1

## 0.7.0

### Minor Changes

- 4882eff: Experiment reports now show a case-level summary beside the coordinate-level summary. A scenario coordinate (task × target × repetition) passes only when all of its cases pass, so coordinate counts alone understate how many individual cases passed. The case level counts planned, recorded, valid, passed, failed, invalid and unmeasured cases overall and per target, task, language and policy, read from each coordinate's terminal attempt evidence. Each saved evidence file must hash to the SHA-256 recorded in the result, parse as a run manifest and agree with the saved coordinate status; otherwise the whole case level is withheld with its reason instead of showing partial counts. Agent-workflow coordinates have no scenario cases and are counted separately. Results saved without an evidence directory still report, with case level marked unavailable.

  - `@artemiskit/reports`: `createExperimentReport` and `generateExperimentReport` accept `caseEvidence` (evidence bytes keyed by recorded digest) and add `caseLevel` to the report; new `createExperimentCaseSummary` and `listExperimentCaseEvidenceDigests`. Technical, executive and comprehensive views (HTML and Markdown) label both levels and make no ranking claim; technical and comprehensive views add a per-task, language and policy table.
  - `@artemiskit/sdk`: new `summarizeExperimentCases` and `formatExperimentCaseSummary`; `reportExperimentResult` reads `evidence/` beside a result file or an explicit `evidenceDir`; `runExperimentFile` returns `caseLevel`; `formatExperimentRunSummary` accepts `caseLevel`.
  - `@artemiskit/cli`: `akit experiment run` and `akit experiment report` print the case level after the coordinate counts; `report` gains `--evidence-dir`.

- f43d5f2: Add the experiment surfaces. The SDK exports `validateExperimentFile`, `runExperimentFile`, `reportExperimentResult`, `createExperimentLiveAuthorization` and `createExperimentFixtureClient`, with exit codes shared with the CLI. The CLI adds `akit experiment validate`, `run` and `report`. Validation checks the manifest, the SHA-256 of each task source and that every cost-not-applicable target uses a loopback endpoint. `scenario_evaluation` tasks run through the scenario runner and `agent_workflow` tasks through the native workflow engine, both bound to the same targets, with each target's generation settings and the per-repetition seed applied to both kinds; validation parses workflow sources and warns about workflows with semantic outcomes, which experiment runs can't judge. Runs use deterministic fixture clients by default with no network calls. A live run requires `--approve`, `--approved-by` and `--reason`, and `--max-concurrency` for a declared concurrency above 1, before anything executes. Loopback targets get a non-secret placeholder key instead of an ambient API key. Provider configuration is loaded only when a live non-loopback target is bound, and target config resolvers may be async. Live adapters get a timeout of at least the per-case timeout. Results and digest-named evidence are saved under `artemis-output/experiments/`, and validation and run output show the concurrency level. `report` regenerates all three views in HTML and Markdown from a saved result without provider access. The SDK now declares its `yaml` dependency, and the CLI depends on the SDK.

### Patch Changes

- cde9742: `new CircuitBreaker(config)` now types its parameter as `Partial<CircuitBreakerConfig>`, matching what it already did at runtime: omitted fields default to `enabled: true`, `threshold: 5`, `windowMs: 60000`, `cooldownMs: 300000` and `halfOpenRequests: 3`. Type-only change; behaviour is unchanged and full configs still type-check.
- Updated dependencies [4b3a6a9]
- Updated dependencies [4882eff]
- Updated dependencies [f20ee54]
- Updated dependencies [515a69f]
- Updated dependencies [ae38f94]
  - @artemiskit/core@0.7.0
  - @artemiskit/reports@0.6.0
  - @artemiskit/redteam@0.3.13

## 0.6.3

### Patch Changes

- 5c35b04: Add deterministic offline workflow assessments in technical, executive and comprehensive HTML/Markdown views. Strict saved V1/V2/V3 records share one canonical report model, evidence links, explicit measurement denominators and compatible resume accounting. Expose `akit workflow report` and matching synchronous SDK functions with bounded input and no-overwrite exports. No provider calls, inferred pricing or task rescoring occur. Core receives a release-alignment patch identifying the coherent 0.6.4 milestone; its workflow record contract remains unchanged.
- Updated dependencies [5c35b04]
  - @artemiskit/reports@0.5.0
  - @artemiskit/core@0.6.4
  - @artemiskit/redteam@0.3.12

## 0.6.2

### Patch Changes

- Add declared workflow faults and bounded retries, private local checkpoints with explicit pause/resume, and version 3 recovery evidence. Preserve workflow identity, tool authority, original deadlines and cumulative budgets across restart; refuse ambiguous pending operations. Expose the same recovery controls in CLI and SDK while retaining version 1/2 record compatibility.
- Updated dependencies
  - @artemiskit/core@0.6.3
  - @artemiskit/redteam@0.3.11

## 0.6.1

### Patch Changes

- Complete the 0.6.2 independent workflow outcome milestone: verify final artifacts, bounded JSON schemas, state, tool traces and policy before optional explicitly configured semantic judging. Keep target and judge identity, usage and limits separate; expose task validity and coverage, strict V1/V2 saved-record reading, SDK composition and CLI outcome exits without changing historical prompt-response reports.
- Updated dependencies
  - @artemiskit/core@0.6.2
  - @artemiskit/redteam@0.3.10

## 0.6.0

### Minor Changes

- Add native controlled workflow execution for milestone 0.6.1. CLI workflow run/preflight and SDK
  sessions share strict tool and permission enforcement, cumulative budgets, explicit tool-protocol
  preflight, measured-usage states, bounded events, cancellation, and truthful cleanup evidence.
  Run against detached simulated state or a disposable Docker filesystem with a fixed local image,
  no host mounts or network, and no arbitrary command tool. Save bounded execution metadata separately
  from explicitly requested sensitive state exports. Task verification remains unavailable until 0.6.2.

  OpenAI and Ling workflow transports forward abort signals, disable automatic retries, and distinguish
  missing or malformed token usage from explicitly measured zero. Preserve existing scenario APIs and
  offline workflow validation. Package versions remain independent of the milestone label.

### Patch Changes

- Updated dependencies
  - @artemiskit/core@0.6.1
  - @artemiskit/redteam@0.3.9

## 0.5.0

### Minor Changes

- 2ca73a5: Introduce the 0.6.0 agent-workflow contract: strict versioned scenarios, twelve simulated tools,
  provider-neutral single-turn targets, CLI authoring and offline validation, and public SDK exports.
  Preserve OpenAI structured tool-call transcripts for continuation. Full workflow execution,
  cumulative budgets, sandbox environments, scoring and recovery remain later milestones.

  Publish Node-compatible library bundles and NodeNext-compatible TypeScript declarations, verified
  with fresh tarball consumers on Node 24 and Bun 1.3. The CLI and Docker MCP server retain Bun entry
  points. Package versions remain independent; the milestone release manifest records their mapping.

### Patch Changes

- Updated dependencies [2ca73a5]
  - @artemiskit/core@0.6.0
  - @artemiskit/redteam@0.3.8

## 0.4.6

### Patch Changes

- Updated dependencies
  - @artemiskit/core@0.5.3
  - @artemiskit/redteam@0.3.7

## 0.4.5

### Patch Changes

- Updated dependencies
  - @artemiskit/core@0.5.2
  - @artemiskit/redteam@0.3.6

## 0.4.4

### Patch Changes

- Updated dependencies
  - @artemiskit/core@0.5.1
  - @artemiskit/redteam@0.3.5

## 0.4.3

### Patch Changes

- Updated dependencies [b826698]
  - @artemiskit/core@0.5.0
  - @artemiskit/redteam@0.3.4

## 0.4.2

### Patch Changes

- Updated dependencies [8716ca6]
  - @artemiskit/core@0.4.2
  - @artemiskit/redteam@0.3.3

## 0.4.1

### Patch Changes

- Updated dependencies
  - @artemiskit/core@0.4.1
  - @artemiskit/redteam@0.3.2

## 0.4.0

### Minor Changes

- Introduce the v1.1 evaluation-integrity contract for assurance runs. Case results now distinguish
  valid passes and failures from invalid evaluator measurements and target execution errors. Strict
  LLM grading is available for assurance scenarios, results retain bounded evaluator evidence, and
  run/report/CLI/JUnit summaries disclose attempts, valid and invalid measurements, and their rate
  denominator. Supabase storage gains a migration for queryable integrity counts and case evidence.

### Patch Changes

- Updated dependencies
  - @artemiskit/core@0.4.0
  - @artemiskit/redteam@0.3.1

## 0.3.3

### Patch Changes

- 14ee2d8: ## SDK v0.3.2 - Guardian Enhancements & SDK Parity

  ### New Features

  - **SDK Parity Methods**: Added `kit.validate()` for pre-flight scenario validation and `kit.compare()` for regression detection
  - **Guardian Mode Normalization**: Canonical modes (observe/selective/strict) with deprecation warnings for legacy modes
  - **Semantic Validation**: LLM-as-judge pattern for content validation with configurable thresholds
  - **Programmatic Scenario Builders**: Type-safe fluent API for building scenarios programmatically
  - **Type Contracts**: Strict type contracts for safe SDK usage

  ### Guardian Security Improvements

  - Added `shouldBlockViolation` callback for mode-aware per-violation blocking decisions
  - Hardened `parseResponse` to detect multiple JSON candidates as potential prompt injection
  - Added `circuit_breaker` to GuardrailType for type safety
  - Fixed streaming bypass security gap - streaming now throws instead of bypassing protections

  ### Bug Fixes

  - Fixed case-insensitive pattern matching in guardrails
  - Added `addedCases`/`removedCases` to comparison results
  - Fixed lint warnings in semantic validator

## 0.3.2

### Patch Changes

- SDK Parity + Guardian Semantic Validation (v0.3.2)

  ## New Features

  ### SDK Parity Methods

  #### `kit.validate()` - Scenario Validation

  Validate scenario files without execution for CI/CD pre-flight checks.

  ```typescript
  const result = await kit.validate({
    scenario: "./scenarios/**/*.yaml",
    strict: false,
  });

  if (!result.valid) {
    console.error("Validation errors:", result.errors);
    process.exit(1);
  }
  ```

  **Returns:** `ValidationResult` with `valid`, `scenarios`, `errors`, and `warnings` fields.

  #### `kit.compare()` - Run Comparison

  Compare two test runs for regression detection.

  ```typescript
  const comparison = await kit.compare({
    baseline: "run_abc123",
    current: "run_xyz789",
    threshold: 0.05,
  });

  if (comparison.hasRegression) {
    console.error("Regression detected!", comparison.summary);
  }
  ```

  ### Guardian Mode Normalization

  Canonical modes replace legacy mode names with deprecation warnings:

  | Canonical Mode | Legacy Mode (Deprecated) | Behavior                     |
  | -------------- | ------------------------ | ---------------------------- |
  | `observe`      | `testing`                | Log only, never block        |
  | `selective`    | `hybrid`                 | Block high-confidence only   |
  | `strict`       | `guardian`               | Block all detected (default) |

  ```typescript
  // Using canonical modes (recommended)
  const guardian = createGuardian({ mode: "selective" });

  // Legacy modes still work but emit deprecation warnings
  const guardian = createGuardian({ mode: "testing" });
  // Console: [ArtemisKit Guardian] Mode 'testing' is deprecated. Use 'observe' instead.
  ```

  ### SemanticValidator - LLM-as-Judge Content Validation

  New `SemanticValidator` class for LLM-based content analysis, now the default validation strategy.

  ```typescript
  import { SemanticValidator, createSemanticValidator } from "@artemiskit/sdk";

  const validator = createSemanticValidator(llmClient, {
    strategy: "semantic",
    semanticThreshold: 0.9,
    categories: ["prompt_injection", "jailbreak", "pii_disclosure"],
  });

  // Validate input
  const inputResult = await validator.validateInput("User message here");
  if (inputResult.shouldBlock) {
    // Handle violation
  }

  // Validate output
  const outputResult = await validator.validateOutput("LLM response here");

  // Use as Guardian guardrail
  const guardrail = validator.asGuardrail("input");
  ```

  **Features:**

  - Input validation: Detects prompt injection, jailbreak attempts, role manipulation
  - Output validation: Detects PII disclosure, harmful content, system leakage
  - Configurable threshold: Control blocking sensitivity (0-1)
  - Fail-open behavior: On LLM errors, defaults to allowing (for availability)
  - Guardrail integration: Use `asGuardrail()` for Guardian integration

  ### Semantic Validation as Default

  Guardian now defaults to semantic (LLM-as-judge) content validation when an `llmClient` is provided.

  ```typescript
  const guardian = createGuardian({
    llmClient: myLLMClient, // Required for semantic validation
    contentValidation: {
      strategy: "semantic", // NEW DEFAULT (was 'pattern')
      semanticThreshold: 0.9,
    },
  });
  ```

  **Validation Strategies:**

  | Strategy   | Description                          | Requires LLM |
  | ---------- | ------------------------------------ | ------------ |
  | `semantic` | LLM-based content analysis (default) | Yes          |
  | `pattern`  | Regex/pattern matching only          | No           |
  | `hybrid`   | Both semantic and pattern            | Yes          |
  | `off`      | Disable content validation           | No           |

  ## New Exports

  ```typescript
  import {
    // Existing
    ArtemisKit,
    createGuardian,
    Guardian,

    // New in 0.3.2
    normalizeGuardianMode,
    SemanticValidator,
    createSemanticValidator,
  } from "@artemiskit/sdk";
  ```

  ## Type Changes

  ```typescript
  // New canonical modes
  type GuardianModeCanonical = "observe" | "selective" | "strict";

  // Legacy modes (deprecated)
  type GuardianModeLegacy = "testing" | "guardian" | "hybrid";

  // Union type for backwards compatibility
  type GuardianMode = GuardianModeCanonical | GuardianModeLegacy;

  // Validation categories
  type ValidationCategory =
    | "prompt_injection"
    | "jailbreak"
    | "pii_disclosure"
    | "role_manipulation"
    | "data_extraction"
    | "content_safety";
  ```

  ## Migration Notes

  ### Content Validation Default Change

  If you relied on pattern-only validation, explicitly set:

  ```typescript
  const guardian = createGuardian({
    contentValidation: { strategy: "pattern" },
  });
  ```

  ### Mode Name Updates (Optional)

  Legacy mode names continue to work but emit deprecation warnings:

  ```typescript
  // Before (still works)
  createGuardian({ mode: "testing" });

  // After (recommended)
  createGuardian({ mode: "observe" });
  ```

  ## Breaking Changes

  None. All changes are backwards compatible.

## 0.3.1

### Patch Changes

- 29e29d6: Fix npm install error caused by unresolved workspace:\* dependencies

  The published package contained workspace:\* protocol references for @artemiskit/adapter-deepagents and @artemiskit/adapter-langchain, which npm doesn't support. These are now properly resolved to version numbers during publish.

  Fix npm install error caused by unresolved workspace:\* dependencies

  The published package contained workspace:\* protocol references for @artemiskit/adapter-deepagents and @artemiskit/adapter-langchain, which npm doesn't support. These are now properly resolved to version numbers during publish.

## 0.3.0

### Minor Changes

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

### Patch Changes

- Updated dependencies
  - @artemiskit/core@0.3.0
  - @artemiskit/redteam@0.3.0
