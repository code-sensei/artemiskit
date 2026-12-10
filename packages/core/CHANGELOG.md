# @artemiskit/core

## 0.7.2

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
- 97fafde: Add three opt-in prompt-case (`run`) settings. Defaults are unchanged: a test compares default
  requests and manifests byte for byte with a golden file generated before these settings existed,
  so no `reason`, `error`, code or status string changes.

  - Scenario `errorCauses: true` records the sanitised `errorCause` (`class`, `code`, `httpStatus`,
    `message`, `responseReceived`, `elapsedMs`) for every failed target request: on a case whose
    first request fails (`Failed after N attempts: …`, including plain non-tool cases and the case
    timeout), on each failed retry attempt as `attempt_evidence[].error_cause`, and on
    `TOOL_GENERATION_FAILED`. Local failures (for example a crashing tool executor) record none.
    `setup.toolLoop.errorCauses` keeps its existing scope.
  - `setup.toolLoop.toolErrors: return` (with optional `maxToolErrors: <n>`, 0-100) returns an
    unknown-tool, invalid-argument, unmatched-fixture or oversized-result error to the model as
    `{"status":"failed","code":"<code>"}` and continues within the loop's existing budgets, as agent
    workflows do with `tool_errors: return`. Grading is unchanged. `toolLoop.toolErrorsReturned`
    counts returned errors; going over the cap ends the case as `TOOL_LOOP_MAX_TOOL_ERRORS`
    (`terminationReason: max_tool_errors`). Fixture `error:` results and duplicate calls behave as
    before.
  - Scenario `recordResponseModel: true` records `providerResponses`, the returned `model` and
    response `id` of every target response in the case, in order.

- c7ea040: Allow `setup.toolLoop.timeoutMs` up to one hour (was five minutes). Reasoning models can take
  minutes per call, so multi-step tool loops against them hit the old cap. The default stays 60 s.
- b8710a5: Add the opt-in `target.generation.temperature: provider_default` agent-workflow setting. Requests
  then carry no temperature at all, so the provider's own default applies (Google, for example,
  advises against values below 1.0 for Gemini 3). Saved records show this as
  `configuration.generation.temperature: null`, distinct from a sent `0`, and workflow reports print
  "temperature not sent (provider default)". Workflows that omit `temperature` still send and record
  `0`, byte for byte as before, and existing records still validate. An explicit `null` or empty
  YAML value is rejected rather than read as an opt-out. In experiments a target's own `temperature`
  setting still replaces the workflow's value.
- c79e4e8: Add the opt-in `environment.tool_errors: stop | return` agent-workflow setting. The default, `stop`,
  still ends a run as `tool_failed` when a tool returns `failed` or `invalid`. With `return`, the
  error goes back to the model as the tool message (for example
  `{"status":"failed","code":"not_found"}`) and the loop continues, so the model can correct a wrong
  argument. Policy denials still stop, every budget still applies, and fault-injection retries keep
  their existing behaviour. Recoverable runs record `configuration.toolErrors: "return"`, the setting
  is part of the configuration hash and checkpoint identity, and `akit workflow run` prints the mode.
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

- 77e712c: Add opt-in diagnostic evidence for agent workflows and tool loops. Defaults are unchanged: records
  and case results without the new settings are byte-identical to before, and no existing error
  string, code or `reason` value changes.

  - `evidence.trace: transcript` keeps the workflow conversation in the record as `transcript`:
    system and user messages, assistant text, tool call names and arguments, and tool results, in
    order. Call IDs are hashed the same way as in events. The size is capped by
    `evidence.transcript_max_bytes` (1024–524288, default 65536); text that doesn't fit ends with
    `…[truncated]` and later messages are counted. Credential-shaped text (bearer and basic auth,
    API-key headers, `sk-`/`AIza`/GitHub keys, JWTs, AWS keys, `secret=` assignments) is redacted.
    Provider round-trip data such as Gemini thought signatures is never kept.
  - `evidence.error_causes: true` adds `errorCause` to `target_error` records: error class, short
    code, HTTP status, a short redacted first line of the message, whether a response arrived, and
    the failed request's elapsed time. A request timeout (`responseReceived: false`, no status) can
    now be told apart from a 429 or a 5xx.
  - `setup.toolLoop.errorCauses: true` in scenarios adds the same `errorCause` to
    `TOOL_GENERATION_FAILED` cases, including the failed request's elapsed time that `latencyMs`
    leaves out. Run redaction also applies to the message when enabled.

  Opted-in records carry `configuration.evidence`, and `readWorkflowRecord` checks that the new fields
  match it. `AgentTargetFailure` gains an optional sanitised `cause`; `createModelClientTarget` fills it
  in.

## 0.7.1

### Patch Changes

- 56e134e: Pass configured reasoning settings through `akit run`. The config loader previously stripped
  `providers.openai.reasoningEffort` and `providers.ling.thinking`, so configured reasoning never
  reached the provider. Both are now accepted in the config file and scenario `providerConfig`, sent
  with every request, and recorded with their source in the run manifest. `reasoningEffort` also
  accepts `xhigh`.

## 0.7.0

### Minor Changes

- 4b3a6a9: Add the comparative experiment contract for the 0.7.0 milestone. `parseExperimentManifest` accepts a strict V1 manifest; `runExperiment` expands a deterministic task × target × repetition matrix and runs it through a caller-supplied attempt executor, keeping retries inside the original coordinate. Capability gaps, exclusions, invalid measurements, infrastructure failures and incomplete work stay visible and outside valid-outcome rates. Live runs require an explicit authorization with request, token and cost budgets; results record the authorization, budget consumption, stop reason and runtime exclusions, and summaries carry `uncertainty.method: none`. `assessExperimentCompatibility()` is exported but no comparison calls it yet.

  A manifest may declare concurrency from 1 to 8 (1 is serial and unchanged). A live run above 1 needs an approval naming that level (`approved_concurrency`). Attempts are admitted against declared per-attempt reservations; with a budget sufficient for a serial run, concurrency never loses work. Cost is accounted in micro-units, and any positive cost is charged at least one. An under-declared demand can let a concurrent run overrun a budget by about one attempt's use per slot; every overrun halts as `budget_exceeded`, and attempts that settle afterwards are labelled `halted_in_flight`. Results record the declared level, per-pair reservations and the peak in flight.

  Targets may declare publisher, weights availability and deployment (`locality`, `runtime`, `cost_basis`). A `cost_basis: not_applicable` local target needs token usage but no cost, and any cost it reports is rejected. `isLoopbackEndpoint()` accepts only http(s) endpoints on localhost, 127.0.0.0/8 or [::1].

- 515a69f: Add `createScenarioExperimentExecutor`, the built-in executor that runs `scenario_evaluation` tasks through the existing scenario runner with a host-supplied client per target. Each attempt resolves its source under an absolute root, verifies the SHA-256 of the exact file bytes before parsing, parses without `${VAR}` expansion, meters every model request against the remaining budget and hashes the run manifest as evidence (`runManifestIdentity`). Provider errors map to `infrastructure_failed`, invalid measurements to `invalid` and failed cases to `task_failed`. A response stopped at its token limit is recorded as invalid (`response_truncated`), not as a task failure. For scenarios it can bound, the executor declares a per-attempt demand so concurrent runs can admit it.

  `runScenario` accepts `generation` overrides (`GenerationOverrides`, with exported keys, ranges and readers) that replace the scenario's generation settings for target requests only; evaluator and embedding requests keep their own. `GenerateOptions` gains `presencePenalty`, the OpenAI adapter config type gains `reasoningEffort`, and run manifests may record `top_p`, `presence_penalty`, `seed` and the declared `reasoning_effort` in `resolved_config`. The per-case timeout timer is cleared when a request settles and aborts the request when it expires, so a finished run no longer stays alive until the timeout.

  Git provenance is now read once per working directory per process instead of spawning four `git` processes for every run manifest, which removes thousands of subprocesses from an experiment run. Manifest values and shape are unchanged, but within one process every manifest records the git state captured at the first run in that directory: a commit or edit made later in the same process isn't seen. Long-lived hosts that need a fresh read call the new `clearGitInfoCache()` export first.

- ae38f94: Add `createWorkflowExperimentExecutor`, the built-in executor that runs `agent_workflow` tasks through the native workflow engine with a host-supplied client per target. Each attempt verifies the SHA-256 of the exact workflow bytes before parsing, parses without `${VAR}` expansion, inlines a file `initial_state` fixture resolved under the workflow's directory, and runs only in the workflow's declared `simulated` or `sandbox` environment with network denied. The coordinate's target replaces the workflow's provider and model. The metadata-only workflow record is the evidence (`workflowRecordIdentity`), and it never contains model text or fixture content. Policy denials and exhausting the workflow's own budgets are `policy_failed`; transport, deadline, environment and cleanup failures are `infrastructure_failed`; a truncated response is `invalid` (`response_truncated`). Workflows with semantic outcomes are refused, because experiment runs configure no independent judge. The executor declares the workflow's request limit as its per-attempt demand, so concurrent runs can admit it.

  Workflow tasks honour the same per-target generation settings and per-repetition seed as scenario tasks: `temperature`, `top_p`, `presence_penalty`, `max_output_tokens` and the coordinate's seed are sent with every workflow model request, and `reasoning_effort` is recorded (the target's client sends it). `top_k` and `min_p` are still refused (`generation_setting_unsupported`), because no request transport sends them. To support this, workflow sessions accept host-bound `generation` options (`topP`, `presencePenalty`, `seed`, `reasoningEffort`), and workflow records list every value sent in `configuration.generation`. Workflows run without these options send and record exactly what they did before.

## 0.6.4

### Patch Changes

- 5c35b04: Add deterministic offline workflow assessments in technical, executive and comprehensive HTML/Markdown views. Strict saved V1/V2/V3 records share one canonical report model, evidence links, explicit measurement denominators and compatible resume accounting. Expose `akit workflow report` and matching synchronous SDK functions with bounded input and no-overwrite exports. No provider calls, inferred pricing or task rescoring occur. Core receives a release-alignment patch identifying the coherent 0.6.4 milestone; its workflow record contract remains unchanged.

## 0.6.3

### Patch Changes

- Add declared workflow faults and bounded retries, private local checkpoints with explicit pause/resume, and version 3 recovery evidence. Preserve workflow identity, tool authority, original deadlines and cumulative budgets across restart; refuse ambiguous pending operations. Expose the same recovery controls in CLI and SDK while retaining version 1/2 record compatibility.

## 0.6.2

### Patch Changes

- Complete the 0.6.2 independent workflow outcome milestone: verify final artifacts, bounded JSON schemas, state, tool traces and policy before optional explicitly configured semantic judging. Keep target and judge identity, usage and limits separate; expose task validity and coverage, strict V1/V2 saved-record reading, SDK composition and CLI outcome exits without changing historical prompt-response reports.

## 0.6.1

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

## 0.6.0

### Minor Changes

- 2ca73a5: Introduce the 0.6.0 agent-workflow contract: strict versioned scenarios, twelve simulated tools,
  provider-neutral single-turn targets, CLI authoring and offline validation, and public SDK exports.
  Preserve OpenAI structured tool-call transcripts for continuation. Full workflow execution,
  cumulative budgets, sandbox environments, scoring and recovery remain later milestones.

  Publish Node-compatible library bundles and NodeNext-compatible TypeScript declarations, verified
  with fresh tarball consumers on Node 24 and Bun 1.3. The CLI and Docker MCP server retain Bun entry
  points. Package versions remain independent; the milestone release manifest records their mapping.

## 0.5.3

### Patch Changes

- Qualify standard-run comparisons from bounded workload, rubric, and execution evidence. Changed
  workloads or rubrics withhold deltas, while incomplete historical evidence and changed target
  configuration remain explicitly qualified across storage, CLI, SDK, and reports.

## 0.5.2

### Patch Changes

- Record bounded attempt, retry, repetition, and cost-provenance evidence in run artifacts. Outcome
  rates now retain their terminal-attempt denominator, and costs are explicitly known,
  user-supplied, or unavailable rather than inferred from generic token pricing.

## 0.5.1

### Patch Changes

- Preserve bounded requested and observed target-model evidence per case and per run, separately from
  evaluator identities. Normal manifests now use v1.3 execution provenance while retaining readable
  historical artifacts. CI JSON output is machine-readable without progress text.

## 0.5.0

### Minor Changes

- b826698: Add versioned, redacted SHA-256 workload and rubric identities to normal scenario-run manifests.
  The new manifest v1.2 field distinguishes changed declared inputs from changed evaluation criteria
  without inferring identity for historical artifacts.

## 0.4.2

### Patch Changes

- 8716ca6: Harden assessment evidence handling with a disposable database migration proof,
  explicit invalid-measurement and execution-error presentation, and consistent
  integrity counts across supported report formats.

## 0.4.1

### Patch Changes

- Harden evaluation-integrity artifacts: redact bounded evaluator evidence, validate status and
  evidence at storage and JSON-report boundaries, and make non-interactive publishes exit cleanly.

## 0.4.0

### Minor Changes

- Introduce the v1.1 evaluation-integrity contract for assurance runs. Case results now distinguish
  valid passes and failures from invalid evaluator measurements and target execution errors. Strict
  LLM grading is available for assurance scenarios, results retain bounded evaluator evidence, and
  run/report/CLI/JUnit summaries disclose attempts, valid and invalid measurements, and their rate
  denominator. Supabase storage gains a migration for queryable integrity counts and case evidence.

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

## 0.2.4

### Patch Changes

- 16604a6: ## New Features

  ### Validate Command

  New `artemiskit validate` command for validating scenario files without running them:

  - **YAML syntax validation** - Catches formatting errors
  - **Schema validation** - Validates against ArtemisKit schema using Zod
  - **Semantic validation** - Detects duplicate case IDs, undefined variables
  - **Warnings** - Identifies deprecated fields, missing descriptions, performance hints

  Options:

  - `--json` - Output results as JSON
  - `--strict` - Treat warnings as errors
  - `--quiet` - Only show errors
  - `--export junit` - Export to JUnit XML for CI integration

  ### JUnit XML Export

  Added JUnit XML export support for CI/CD integration with Jenkins, GitHub Actions, GitLab CI, and other systems:

  - `akit run scenarios/ --export junit` - Export run results
  - `akit redteam scenarios/chatbot.yaml --export junit` - Export security test results
  - `akit validate scenarios/ --export junit` - Export validation results

  JUnit reports include:

  - Test suite metadata (run ID, provider, model, success rate)
  - Individual test cases with pass/fail status
  - Failure details with matcher type and expected values
  - Timing information for each test

## 0.2.3

### Patch Changes

- 37403aa: ## v0.2.3 - Cost Tracking & Compliance Features

  ### Cost Tracking

  - **Automatic cost estimation**: Run results now include estimated API costs based on token usage and model pricing data
  - **Cost display in output**: Summary output shows total tokens and estimated cost for each run
  - **`--budget` flag**: Set a maximum budget in USD for `run`, `redteam`, and `stress` commands - the command fails (exit code 1) if the estimated cost exceeds the budget

  ### History Enhancements

  - **`--show-cost` flag**: Display cost column and total in `history` command output
  - Cost data is stored with each run for historical tracking

  ### Markdown Export

  - **`--export markdown` flag**: Export run and redteam results to compliance-ready markdown format
  - **`--export-output` flag**: Specify custom output directory for exports (default: `./artemis-exports`)
  - Markdown reports include:
    - Summary table with pass/fail rates, latency, token usage, and cost metrics
    - Detailed results for failed test cases (run) or vulnerabilities found (redteam)
    - Configuration used for the run
    - Redaction summary (if enabled)
    - Recommendations for remediation (redteam)

  ### CI/CD Integration

  - Budget enforcement in pipelines: `akit run scenarios/ --ci --budget 5.00`
  - Cost tracking in CI summary output with `ARTEMISKIT_COST_USD` variable
  - Automatic markdown report generation for compliance documentation

## 0.2.2

### Patch Changes

- d5ca7c6: Add baseline command and CI mode for regression detection

  ### New Features

  - **Baseline Command**: New `akit baseline` command with `set`, `list`, `get`, `remove` subcommands

    - Lookup by run ID (default) or scenario name (`--scenario` flag)
    - Store and manage baseline metrics for regression comparison

  - **CI Mode**: New `--ci` flag for machine-readable output

    - Outputs environment variable format for easy parsing
    - Auto-detects CI environments (GitHub Actions, GitLab CI, etc.)
    - Suppresses colors and spinners

  - **Summary Formats**: New `--summary` flag with `json`, `text`, `security` formats

    - JSON summary for pipeline parsing
    - Security summary for compliance reporting

  - **Regression Detection**: New `--baseline` and `--threshold` flags
    - Compare runs against saved baselines
    - Configurable regression threshold (default 5%)
    - Exit code 1 on regression detection

## 0.2.1

### Patch Changes

- fix: improve LLM grader compatibility with reasoning models

  - Remove temperature parameter from LLM grader (reasoning models like o1, o3, gpt-5-mini only support temperature=1)
  - Increase maxTokens from 200 to 1000 to accommodate reasoning models that use tokens for internal thinking
  - Improve grader prompt for stricter JSON-only output format
  - Add fallback parsing for malformed JSON responses
  - Add markdown code block stripping from grader responses
  - Add `modelFamily` configuration option to Azure OpenAI provider for correct parameter detection when deployment names differ from model names

## 0.2.0

### Minor Changes

- d2c3835: ## v0.2.0 - Enhanced Evaluation Features

  ### CLI (`@artemiskit/cli`)

  #### New Features

  - **Multi-turn mutations**: Added `--mutations multi_turn` flag for red team testing with 4 built-in strategies:
    - `gradual_escalation`: Gradually intensifies requests over conversation turns
    - `context_switching`: Shifts topics to lower defenses before attack
    - `persona_building`: Establishes trust through roleplay
    - `distraction`: Uses side discussions to slip in harmful requests
  - **Custom multi-turn conversations**: Support for array prompts in red team scenarios (consistent with `run` command format). The last user message becomes the attack target, preceding messages form conversation context.
  - **Custom attacks**: Added `--custom-attacks` flag to load custom attack patterns from YAML files with template variables and variations.
  - **Encoding mutations**: Added `--mutations encoding` for obfuscation attacks (base64, ROT13, hex, unicode).
  - **Directory scanning**: Run all scenarios in a directory with `akit run scenarios/`
  - **Glob pattern matching**: Use patterns like `akit run scenarios/**/*.yaml`
  - **Parallel execution**: Added `--parallel` flag for concurrent scenario execution
  - **Scenario tags**: Filter scenarios with `--tags` flag

  ### Core (`@artemiskit/core`)

  #### New Features

  - **Combined matchers**: New `type: combined` expectation with `operator: and|or` for complex assertion logic
  - **`not_contains` expectation**: Negative containment check to ensure responses don't include specific text
  - **`similarity` expectation**: Semantic similarity matching with two modes:
    - Embedding-based: Uses vector embeddings for fast semantic comparison
    - LLM-based fallback: Uses LLM to evaluate semantic similarity when embeddings unavailable
    - Configurable threshold (default 0.75)
  - **`inline` expectation**: Safe expression-based custom matchers in YAML using JavaScript-like expressions (e.g., `response.length > 100`, `response.includes('hello')`)
  - **p90 latency metric**: Added p90 percentile to stress test latency metrics
  - **Token usage tracking**: Monitor token consumption per request in stress tests
  - **Cost estimation**: Estimate API costs with model pricing data

  ### Red Team (`@artemiskit/redteam`)

  #### New Features

  - **MultiTurnMutation class**: Full implementation with strategy support and custom conversation prefixes
  - **Custom attack loader**: Parse and load custom attack patterns from YAML
  - **Encoding mutation**: Obfuscate attack payloads using various encoding schemes
  - **CVSS-like severity scoring**: Detailed attack severity scoring with:
    - `CvssScore` interface with attack vector, complexity, impact metrics
    - `CvssCalculator` class for score calculation and aggregation
    - Predefined scores for all mutations and detection categories
    - Human-readable score descriptions and vector strings

  ### Reports (`@artemiskit/reports`)

  #### New Features

  - **Run comparison HTML report**: Visual diff between two runs showing:
    - Metrics overview with baseline vs current comparison
    - Change summary (regressions, improvements, unchanged)
    - Case-by-case comparison table with filtering
    - Side-by-side response comparison for each case
  - **Comparison JSON export**: Structured comparison data for programmatic use

  ### CLI Enhancements

  - **Compare command `--html` flag**: Generate HTML comparison report
  - **Compare command `--json` flag**: Generate JSON comparison data

  ### Documentation

  - Updated all CLI command documentation
  - Added comprehensive examples for custom multi-turn scenarios
  - Documented combined matchers and `not_contains` expectations
  - Added mutation strategy reference tables

## 0.1.6

### Patch Changes

- 27d7645: ### Fixed

  - Replaced `pino` logger with `consola` to fix Bun bundler compatibility issues. Some users experienced `ModuleNotFound: thread-stream/lib/worker.js` errors during installation due to pino's dynamic worker thread resolution that Bun's bundler cannot statically analyze.

  ### Changed

  - Logger implementation now uses `consola` internally. The public `Logger` class API remains unchanged - no code changes required for consumers.

  ### Removed

  - Removed `pino` and `pino-pretty` dependencies from `@artemiskit/core`.

## 0.1.5

### Patch Changes

- 8e10aaa: fix: move pino-pretty from devDependencies to dependencies

  Fixes runtime error "unable to determine transport target for pino-pretty"
  when running the CLI after global npm install.

## 0.1.4

### Patch Changes

- 367eb3b: fix: resolve npm install error caused by workspace:\* protocol

  Fixed an issue where `npm i -g @artemiskit/cli` would fail with
  "Unsupported URL Type workspace:_" error. The publish workflow now
  automatically replaces workspace:_ dependencies with actual version
  numbers before publishing to npm.

## 0.1.3

### Patch Changes

- 11ac4a7: Updated Package Documentations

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
