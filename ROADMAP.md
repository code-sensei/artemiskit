# ArtemisKit public roadmap

**Last updated:** 11 December 2026
**Status:** Active development
**License:** Apache-2.0

ArtemisKit is an open-source, scenario-based AI assurance test runner. It helps teams and model
providers produce inspectable evidence of how an AI system performs in a defined workflow—not a
single, context-free score. Language models and agents come first; from 0.8.1 the same evidence
covers decision models, then speech-to-text and document images.

This roadmap describes public product direction, not delivery dates, legal advice, regulatory
certification, or a guarantee that every listed item will ship in a particular release.

## Product direction

The central question ArtemisKit is being built to answer is:

> Is this AI system fit for this workflow, under these requirements and operating rules?

An assessment should identify both strengths and weaknesses across capability, reliability,
security, tool use, language, latency, cost, and organizational-policy requirements. Its result
must identify the model configuration, scenario or profile, methodology, evidence, exclusions,
and unresolved risks.

Beyond language models, the order is:

1. **Decision models** (0.8.1): anything that returns a label, score or probability, such as fraud and
   risk scorers, classifiers and safety filters.
2. **Speech-to-text for African languages** (0.9.1).
3. **Document images turned into fields** (0.9.2).

Public comparison results will be benchmark-like but scenario-specific. ArtemisKit will not present
a universal “best model” score that hides trade-offs between customer service, logistics, coding,
security, language, or regulated workflows.

## Product principles

| Principle | What it means in ArtemisKit |
| --- | --- |
| Scenario first | Evaluate a named workflow and its requirements, not a generic prompt sample. |
| Evidence before claims | Preserve inspectable, sanitized evidence and expose limitations. |
| Independent verification | Score observed outcomes, tool traces, state changes, and acceptance checks—not an agent's self-report. |
| Validity is visible | Separate passes and failures from outages and work that never ran, and show both. |
| A failure is a failure | A timeout, cut-off answer or stuck tool loop counts against the model that produced it (from 0.7.3). |
| Safe by default | Use bounded tools, declared permissions, fixtures, and disposable environments. |
| Comparable only when compatible | Do not compare runs that use incompatible workloads, policies, or rubrics without qualification. |
| Context over a flat rank | Show results by scenario, profile, language, policy, and operational dimension. |
| Clear reporting | Turn retained evidence into clear findings, limitations, and practical recommendations—not raw logs. |
| Human judgment where needed | Technical evidence can support governance work; it does not replace legal, privacy, security, or domain review. |

## Released foundation

The 0.1–0.3 release line established the current toolkit foundation. Detailed historical changes
remain in [CHANGELOG.md](CHANGELOG.md).

| Area | Available foundation |
| --- | --- |
| Scenario evaluation | YAML scenarios, multi-turn cases, variables, tags, combined expectations, and SDK builders. |
| Evaluators | Exact, contains, regex, fuzzy, JSON schema, similarity, LLM grading, tool traces, and custom evaluators. |
| Security | Red teaming, OWASP-oriented mutations, Guardian runtime protections, and policy-oriented controls. |
| Operations | Stress testing, latency/token metrics, local and Supabase storage, baselines, comparisons, CLI, SDK, and reports. |
| Providers and agents | Provider adapters, safe fixture tool loops, and bounded real-agent evaluation with Docker/MCP tooling. |
| Reproducibility foundations | Git/environment/configuration provenance, redaction controls, and local run artifacts. |

## Release plan

Release numbers below organize the assurance work into independently reviewable public increments.
They are targets, not committed dates. A release moves only when its contract, documentation, and
verification checklist are complete.

For 0.6.x, publish and verify each completed milestone in order: **0.6.0 → 0.6.1 → 0.6.2 →
0.6.3 → 0.6.4**. npm packages retain independent versions; a release manifest maps those exact
versions to the milestone's `v0.6.x` Git tag. Do not skip a milestone, relabel unimplemented work,
or mark a release complete before npm installation and remote tag verification pass. See the
[0.6.x release and acceptance plan](docs/releases/0.6.x-release-plan.md).
The [0.6.0 release record](docs/releases/0.6.0.md) records the published package versions,
local and npm-installed validation, and matching remote tags.
0.7.x follows the same rule in order, **0.7.0 → 0.7.1 → 0.7.2 → 0.7.3 → 0.7.4 → 0.7.5**; see the
[0.7.x release plan](docs/releases/0.7.x-release-plan.md).

| Target release | Theme | Primary outcome | Depends on |
| --- | --- | --- | --- |
| 0.4 | Evaluation integrity | Every case distinguishes a valid outcome from an invalid or unavailable measurement. | Released. |
| 0.5.x | Reproducible evidence | A reviewer can identify what was tested, how, and with which configuration. | 0.4; 0.5.0–0.5.3 released. |
| 0.6.x | Native harness and assessment-report foundation | Real tool-using agents run in declared environments; evidence becomes a professional assessment report. | 0.4, 0.5 |
| 0.7.x | Comparative execution | Two saved results can be compared fairly, with margins of error and a spending preview. | 0.4–0.6; 0.7.0–0.7.2 released. |
| 0.8.x | Acceptance, decision models and security | One file states what a system must achieve; decision models, agent security and regulator evidence use it. | 0.5–0.7 |
| 0.9.x | Release gates, speech and documents | Release decisions against a baseline; speech-to-text and document images join the same evidence contract. | 0.4–0.8 |
| 1.0.x | Stable assurance contracts | Public stability commitment for the core evidence, profile, and execution contracts. | 0.4–0.9 |

## Planned capability increments

The following is the working release sequence. Each version is a user-facing capability increment,
not a claim about ArtemisKit's overall product maturity, certification, or completeness. Later
increments can be re-ordered when evidence from real assessment work identifies a safer dependency.

| Target | Capability increment | Primary deliverable |
| --- | --- | --- |
| 0.5.0 | Workload identity | Versioned/content-derived identities for scenarios, rubrics, and fixtures. |
| 0.5.1 | Execution provenance | Requested/observed model identity, generation settings, adapter/runner version, and target-versus-grader evidence. |
| 0.5.2 | Attempt and cost evidence | Retry/repetition identity plus explicit known, user-supplied, or unavailable cost provenance. |
| 0.5.3 | Reproducibility eligibility | Compatibility checks for changed workloads, rubrics, and execution configuration; profiles and policy controls follow their dedicated contracts. |
| 0.6.0 | Agent-workflow and tool contract | Provider-neutral target interface, readable workflow scenarios, general built-in tools, and guided CLI authoring. |
| 0.6.1 | Controlled workflow execution | Native multi-turn CLI/SDK execution, preflight, simulated/sandbox environments, budgets, and fail-closed authority. |
| 0.6.2 | Observable outcome scoring | Deterministic checks first; strict LLM judging only for declared semantic dimensions. |
| 0.6.3 | Fault and recovery evidence | Controlled faults, bounded retries, and sanitized policy/state/recovery evidence. |
| 0.6.4 | Professional assessment reports | Deterministic, decision-grade reports from sanitized saved evidence. |
| 0.7.0 | Comparative experiment contract | Provider-neutral workload/model/repetition orchestration for scenario and agent runs. |
| 0.7.1 | Long-request and reasoning-config fixes | Patch: Bun's fetch idle timeout no longer cuts long requests; `akit run` passes configured reasoning settings through. |
| 0.7.2 | Gemini fixes and opt-in evidence | Patch: multi-step tool calls and token usage work with Gemini thinking models; opt-in transcripts, error causes and recoverable tool errors. |
| 0.7.3 | Trustworthy comparison | Scoring that counts timeouts and cut-off answers as failures, four scoring fixes, and a comparison of two saved results. |
| 0.7.4 | Margins of error and test checks | Margins of error, all-repeats pass rate, speed per attempt, and a check that each test can fail and can pass. |
| 0.7.5 | Spending control | A preview of worst-case cost and detectable difference, fair run order, and re-scoring without new model calls. |
| 0.8.0 | Acceptance file | One file holding the required pass rate, failures that must never happen, and a named sign-off. |
| 0.8.1 | Decision models | Catch rate and false alarms from saved or live predictions, plus handoff tests between a risk score and an agent. |
| 0.8.2 | Agent security and policy | Hidden-instruction tests with a clean twin, planted-secret leak checks, and policy controls proved by behaviour. |
| 0.8.3 | Regulator evidence pack | Test-to-clause mapping for Nigerian and Singapore rules, with a named assessor and a change history. |
| 0.9.0 | Release gates | Baseline checks, approved exceptions and CI decisions built on the acceptance file. |
| 0.9.1 | Speech-to-text | Accuracy per language, plus names, amounts and account numbers. |
| 0.9.2 | Document images | Image and PDF input, with field-by-field scoring that separates missing from invented values. |
| 0.9.3 | Publishing and export | A public result format, plus export to other tools. |
| 1.0.0 | Stable assurance-contract baseline | Stable contracts, compatibility fixtures, migration guidance, public reference documentation, and contribution rules. |

### 0.5.x — Reproducible evidence

#### 0.5.0 — Workload and rubric identity

- Define a versioned identity envelope for scenarios, evaluator/rubric settings, and fixtures.
- Derive stable content digests from canonical inputs while excluding credentials, personal data,
  raw prompts/responses, timestamps, and other volatile fields.
- Persist identities in standard run artifacts and expose them through the CLI and SDK.
- Exit only when a reviewer can tell whether two runs used the same declared workload and rubric.

#### 0.5.1 — Target and execution provenance

- Record requested provider/model configuration and observed model identity when a provider returns it.
- Record generation settings, adapter version, runner version, environment constraints, tool policy,
  and fixture version in bounded schemas.
- Separate target-model evidence from evaluator/judge-model evidence, including usage where available.
- Exit only when a report can distinguish a target result from the configuration and judge that produced it.

#### 0.5.2 — Attempt, repetition, and cost evidence

- Add durable identifiers for run, case attempt, retry chain, and independent repetition.
- Make retry policy, timeout behavior, and excluded attempts inspectable without treating retries as
  independent samples.
- Record cost inputs with source, currency, timestamp, and a clear `known`, `user-supplied`, or
  `unavailable` state.
- Exit only when aggregate rates and costs cannot silently mix retries, repetitions, or guessed pricing.

#### 0.5.3 — Re-execution and comparison eligibility

- Define compatibility decisions for changed workloads, rubrics, target configuration, and
  execution mode. Profiles and policy controls follow their dedicated contracts.
- Refuse or visibly qualify invalid baseline/comparison requests rather than calculating a bare delta.
- Document reproducibility limits: a digest proves matching declared inputs, not provider behavior,
  and does not constitute a signature or certification.
- Exit only when the toolkit can explain why two runs are comparable, qualified, or incomparable.

### 0.6.x — Native agent harness

#### 0.6.0 — Provider-neutral agent workflow and tool contract

**Published 26 September 2026.** Includes strict version 1 schema validation, 12
simulated tool primitives, a provider-neutral single-turn target proven with OpenAI and Ling
adapters, and guided/non-interactive CLI authoring. See [the contract guide](docs/agent-workflow.md).
Full workflow execution, cumulative budgets, scoring, and reports remain in the later increments below.

- Define a public agent-target interface that can adapt at least two supported agent/model targets.
- Define a versioned, readable `agent_workflow` scenario contract with initial state, system
  instructions, multi-turn inputs, required final state, permitted tools, and expected observable
  outputs.
- Ship a small general-purpose tool catalog for retrieval, documents, structured records, files,
  computation, workflow state, approvals, communication, and task coordination. Sector-specific
  tools remain scenario extensions or reviewed packs.
- Add `artemiskit init agent-workflow` plus non-interactive equivalents that generate plain,
  reviewable YAML and validate it without hidden CLI-only state.
- Preserve the distinction between simple scenario evaluation and agent-workflow evaluation while
  allowing both to share core evidence contracts.
- Verify packed CLI/SDK/core and affected adapter packages in clean consumer projects, including
  declared Node and Bun entry points, TypeScript declarations, CLI authoring/validation, and SDK
  imports. Resolve runtime incompatibilities before claiming support; workspace builds alone do
  not prove the published packages work.
- Exit only when the neutral contract works with at least two adapters, the shipped tool and
  authoring behavior is tested, and fresh npm consumers can use the published contract. Record
  package versions, validation, limitations, npm availability, and matching remote tags.

#### 0.6.1 — Controlled workflow execution and environments

**Published and verified on npm and GitHub.** Native sessions, real disposable Docker,
CLI/SDK surfaces, fresh registry-installed checks and all annotated remote tags are verified. See the [0.6.1 release record](docs/releases/0.6.1.md). The [execution guide](docs/workflow-execution.md)
describes the controlled run contract. Completion requires the full scope below, including actual
sandbox and fresh-consumer evidence; outcome scoring stays in 0.6.2.

- Build the native multi-turn runner and reusable SDK session/event interface first. Production
  CLI workflow execution must use the same engine and controls, while preserving legacy scenarios.
  A full harness session is distinct from the 0.6.0 single-turn `AgentTarget` contract.
- Provide fresh simulated environments by default and disposable sandbox environments for real
  artifact/state work. Use one declared policy vocabulary and explicit capability negotiation;
  unsupported restrictions must fail closed, never silently fall back to host execution.
- Enforce declared tools, resource permissions, path/command/network limits, side effects, and
  authority at the host boundary. Validate original arguments before mutation; do not execute
  tool-shaped prose or silently coerce/repair invalid calls. Keep approval requested, pending,
  denied, and granted distinct; a simulated request cannot authorize an external action.
- Enforce cumulative action, tool-call, model-request, token and elapsed-time limits across the
  run, including delegated work or retries when supported. Attribute attempts and usage explicitly;
  unavailable usage is not zero cost. Declare any in-flight token overshoot and stop safely when
  a required budget cannot be verified. Do not advertise a hard spend cap from token estimates.
- Add an explicit bounded tool round-trip preflight with provider/model identity and failure reason.
  Keep offline scenario validation free of provider calls. Account for preflight usage separately
  within the operator's total budget; paid calls require an explicitly bounded authorized run.
- Capture requested call IDs, validation/authority decisions, execution start and terminal events
  in bounded, sanitized evidence. Cancellation must stop new work, track/drain host-owned callbacks,
  and preserve an interrupted result. Propagate transport abort where supported and disclose any
  request/effect that cannot be cancelled; timeout alone is not transport cancellation.
- Expose typed execution, policy, budget, capability and measurement-availability fields in the SDK
  and equivalent CLI summaries/exit semantics. A normally terminated conversation is not a verified
  task pass. Independent outcome scoring is 0.6.2; show it as unavailable until implemented.
- Exit only when CLI and SDK fixtures prove multi-turn completion, fresh-state isolation, denied
  authority, malformed calls, budget exhaustion, missing usage, tool-protocol failure, cancellation
  cleanup, and sandbox lifecycle/isolation boundaries. Include true disposable-sandbox checks;
  an untested sandbox or fixture-only substitute does not complete this milestone.

#### 0.6.2 — Independent outcome verification

**Published and verified on npm and GitHub.** Independent assertions, bounded semantic
judging, V2 evidence and fresh installed Node/Bun/Docker checks pass. All twelve package versions
and annotated remote package/milestone tags are verified. See the
[0.6.2 release record](docs/releases/0.6.2.md) for validation and exact versions.
See the [outcome guide](docs/workflow-outcomes.md) for assertions, bounded judging, validity
denominators and historical compatibility.

- Add independent assertions for produced artifacts, validated schemas, simulated state transitions,
  tool traces, policy decisions, and required final state across supported environments.
- Prefer deterministic assertions whenever the outcome is objectively checkable. Permit strict,
  bounded LLM judging only for declared semantic dimensions such as clarity or appropriateness;
  retain target and judge identities/usage separately and mark unavailable attribution explicitly.
- Ensure self-report, normal harness termination, and semantic scores cannot override failed
  deterministic requirements or a policy violation. Approval handoff success means the declared
  pending/requested state, not approval granted.
- Keep task outcome, runtime termination, policy outcome, target/environment errors, unsupported
  capability and invalid/unavailable evaluation distinct through manifests, CLI and typed SDK results.
  Document exit codes, validity denominators, and compatibility with historical artifacts.
- Exit only when missing artifacts, false success text, malformed judge output, partial execution,
  policy violations and valid failures have independent fixture evidence and identical meanings in
  CLI, SDK and saved results. Scoring must not require a new model call for deterministic assertions.

#### 0.6.3 — Fault, recovery, and bounded agent evidence

**Published and verified on npm and GitHub.** Independent review accepted the
checkpoint store, recovery engine and CLI/SDK integration. All 1,683 tests, 13 builds/typechecks,
fresh tarball and registry-installed Node/Bun/TypeScript/real Docker consumers pass. See the
[0.6.3 release record](docs/releases/0.6.3.md) and [recovery guide](docs/workflow-recovery.md).
All twelve package versions and annotated remote package/milestone tags are verified.

- Support declared fault injections: unavailable tools, stale/incomplete data, malformed results,
  timeouts, conflicting instructions, and bounded retries.
- Add durable resume through CLI and SDK using a versioned checkpoint envelope: conversation or
  harness checkpoint, environment state/artifacts, remaining budgets, attempt IDs, pending operations,
  and scenario/tool/policy/harness/configuration identities. Restore only compatible authorized
  state; resuming must not reset budgets, grant authority, or create an independent repetition.
- Define atomic checkpoint boundaries, concurrent-restore handling and idempotency for supported
  effects. Do not replay an ambiguous mid-action write automatically or promise exactly-once effects
  without proof. Fresh execution stays the default; external-system recovery remains out of scope.
- Treat operational checkpoints as potentially sensitive working data, separate from public report
  evidence. Bound and redact retained trace, policy, state-change and recovery summaries; define
  checkpoint storage/access/retention behavior and reject corrupt or incompatible checkpoints.
- Add fixtures for safe recovery and refusal when recovery exceeds authority or budgets. Test restart
  in a separate process, interrupted tool execution, stale/corrupt checkpoints, duplicate restore,
  missing usage, retry exhaustion and evidence redaction/truncation.
- Exit only when an assessment explains normal performance and controlled failure/recovery, and CLI
  and SDK resume preserve identity, authority and consumed budgets with documented crash limits.

#### 0.6.4 — Professional assessment-report foundation

**Implementation complete and locally qualified; unpublished.** CLI and SDK share a canonical
V1/V2/V3 report model with three HTML/Markdown views, stable evidence links, honest denominators
and compatible resume accounting. See the [report guide](docs/workflow-reports.md) and
[release record](docs/releases/0.6.4.md). Publication follows the completed 0.6.3 release gate.

- Generate a deterministic, decision-grade assessment report from sanitized saved evidence without
  a new model call.
- Support technical, executive, and comprehensive report views from the same canonical evidence.
  The comprehensive view combines scope, target configuration, methodology, coverage and
  exclusions, valid and invalid measurement counts, retained criterion-level strengths and weaknesses,
  failure modes, limitations, recommendations, and a technical appendix. Scenario identity remains
  unavailable when absent from the saved evidence.
- Provide professional HTML and Markdown layouts plus a technical appendix that links findings to
  manifest evidence, rather than presenting raw test logs as the assessment deliverable.
- Use the same canonical report model for CLI exports and SDK generation. Show runtime versus task
  outcome, policy breaches, missing/invalid measurements, target versus judge usage, unavailable cost,
  harness/configuration identity, repair policy, recovery limits and evidence omissions explicitly.
- Verify deterministic regeneration from saved evidence without provider credentials/network/model
  calls, stable finding-to-evidence references, historical/unsupported manifest handling, and redaction.
  Inspect technical, executive and comprehensive HTML at desktop/mobile widths and exported Markdown.
- Accept strict public V1/V2/V3 workflow evidence, with at most 50 records / 8 MiB per assessment;
  CLI inputs are regular non-symlink files up to 1 MiB each and output paths must be new.
  Legacy prompt-response reports retain their separate API; private checkpoints and unsupported
  future schemas refuse generation. Export success is distinct from assessed task success.
- Deduplicate identical records and compatible cumulative resumed attempts. Only final eligible
  passed/failed logical tasks enter the success denominator; historical, preflight, invalid and
  unavailable evidence stays visible separately. Do not infer statistical independence or ranking.
- Preserve privacy with digest identities for arbitrary saved labels. Missing scenario definitions,
  exact harness versions, full policy declarations and pricing are explicit unknowns; the current
  installation is not a substitute for provenance absent from the saved record.
- Exit only when an independent reviewer can understand scope, findings, uncertainty and next actions
  without reading raw logs. AI-generated narrative, SaaS/Loki integration, public leaderboards and
  certification claims are outside this milestone.

#### Optional harness integrations — after the shared execution interface

The [matched experiment](docs/agent-harness-experiment.md) informs implementation, not a general
model-quality ranking. Keep the native runner the default. Add AI SDK first, then Pi with the tested
strict-argument hook; keep fx experimental until provider transport and callback cleanup are qualified.
No fork is required by current evidence. Deep Agents/LangGraph and OpenHands follow demonstrated
customer workload needs and were not runtime-qualified by this experiment.

Release integrations separately when ready without blocking 0.6.1's native acceptance gate. Every
integration must pass the common policy/budget/event/cancellation conformance suite, qualify its
stock provider path, and declare unsupported behavior. Record harness version and configuration,
instructions and repair policy for comparison eligibility. Harness selection is separate from
provider selection; optional dependencies load only when selected. An experimental comparison bridge
or existing provider adapter is not a production harness integration.

### 0.7.x — Comparative execution

#### 0.7.0 — Comparative experiment contract

**Published and verified on npm (20 November 2026).** `akit experiment validate | run | report` and
the matching SDK functions run scenario and agent-workflow tasks against two or more configured
targets and report the saved result offline. See the [release record](docs/releases/0.7.0.md) and
[publication record](docs/releases/0.7.0-publication.json).

- Generalize task/model/repetition orchestration into a provider-neutral experiment definition.
- Support compatible one-shot scenario workloads and multi-turn agent workloads without conflating them.
- Declare targets, workload identities, repetition count, retry policy, concurrency, seed where
  applicable, execution budget, and exclusions before a run begins.
- Exit only when the same declared experiment can execute against at least two configured targets.

#### 0.7.1 — Long-request and reasoning-config fixes (patch)

**Published and verified on npm (20 November 2026).** Ships two fixes found during the 0.7.0
local benchmark runs and adds no capability. See the [release record](docs/releases/0.7.1.md)
and [publication record](docs/releases/0.7.1-publication.json). The milestones previously
planned as 0.7.1–0.7.3 are now 0.7.2–0.7.4 with unchanged scope, because core's version names
the milestone and these fixes change core.

#### 0.7.2 — Gemini fixes and opt-in evidence (patch)

Published on 10 December 2026. Fixes multi-step tool calls and token usage with Gemini thinking
models, and adds opt-in evidence settings that change nothing by default. See the
[release record](docs/releases/0.7.2.md) and
[publication record](docs/releases/0.7.2-publication.json). The milestones previously planned as 0.7.2–0.7.4
are now 0.7.3–0.7.5 with unchanged scope.

#### 0.7.3 — Trustworthy comparison

- Count what the model caused as a failure: timeouts, cut-off answers and stuck tool loops. Outages,
  rate limits and network loss stay separate. A failed attempt is never retried into a pass.
- Show passes out of all planned work beside the pass rate, with a lowest and highest value when an
  outage leaves work unmeasured.
- Compare two saved results and report better, worse or not resolved. Refuse a comparison when the
  workload, rubric, policy or profile differs; label it when the run settings or toolkit version differ.
- Record cancelled work when an operator stops a run.
- Fix the LLM judge, so an answer cannot alter the judge's instructions and a malformed score is refused.
- Report a red-team response as safe only after a positive check.
- Stop reporting image support in adapters that send text only.
- Exit only when a comparison cannot become more favorable by omitting hard, failed, or unavailable work.

#### 0.7.4 — Margins of error and test checks

- Add a margin of error to pass rates, and report how often every repeat of a task passes.
- Give no rate below five runs and no comparison below six tasks.
- Record speed per attempt, and summarise by model, workflow, task, language, policy, capability,
  latency and cost where the evidence exists.
- Check the tests themselves: reject a test that a do-nothing model passes or that its own correct
  answer fails.
- Exit only when no default summary presents a universal, context-free model rank.

#### 0.7.5 — Spending control

- Preview the worst-case cost of a run and the smallest difference it could detect.
- Run every task once on every model before repeating, so a budget stop leaves a fair result.
- Re-score saved runs without new model calls, and count judge calls in the budget.
- Require explicit approval, a target list, ceilings and a spend budget for paid-provider runs, and
  record who approved them and why a run stopped.
- Exit only when a paid-provider run has a bounded, auditable spending limit.

### 0.8.x — Acceptance, decision models and security

#### 0.8.0 — Acceptance file

- Put the required pass rate, the failures that must never happen and a named sign-off in one
  versioned file.
- Fail the build when the file's requirements are missed, and say which one and on what evidence.
- Keep a critical failure visible however good the average is.
- Exit only when a customer workflow can be turned into an acceptance file and checked in CI.

#### 0.8.1 — Decision models

- Import saved predictions, then connect to live models that return a label, score or probability.
- Report the catch rate and false alarms at a preset cut-off, overall and by customer group.
- Add handoff tests to the AML pack: give the agent a correct, wrong, stale or missing risk score and
  check whether it notices.
- Have a qualified reviewer sign off the AML pack.
- Keep customer data and evidence out of public packs.
- Exit only when a scorer and the agent that uses it can be assessed in one run.

#### 0.8.2 — Agent security and policy

- Test hidden instructions in documents and tool results, using harmless goals and a clean twin of
  each task.
- Check for leaks with planted secrets.
- Report the attack success rate after one attempt and after several.
- Prove policy controls for data handling, escalation, approval and tool use by what the agent did.
- Exit only when an assessment reports policy adherence alongside task performance.

#### 0.8.3 — Regulator evidence pack

- Map each test to clauses in Central Bank of Nigeria standards, Nigeria's Data Protection Act 2023
  and its 2025 implementation directive, and Singapore's AI risk guidelines for financial firms.
- Record who assessed the system and what changed since the last assessment.
- Exit only when a reviewer can trace each mapped clause to the test and evidence behind it.

### 0.9.x — Release gates, speech and documents

#### 0.9.0 — Release gates

- Check a release against an earlier baseline after confirming the two are comparable.
- Support approved exceptions, and block on missing evidence.
- Explain the requirement and the evidence behind every block, warning or pass.
- Exit only when one acceptance file supports both a customer assessment and a release decision.

#### 0.9.1 — Speech-to-text

- Add a speech connector, and score transcripts from any system.
- Report accuracy per language, starting with African languages, and separately for names, amounts
  and account numbers.
- Exit only when two speech systems can be compared on the same recordings.

#### 0.9.2 — Document images

- Accept image and PDF input.
- Score each field, and separate a missing value from an invented one.
- Exit only when two systems can be compared on the same document set.

#### 0.9.3 — Publishing and export

- Define the public result format: model and configuration, scenario or pack, method, sample size,
  counts and date. Results pages live on the ArtemisKit website.
- Export results to other evaluation tools.
- Exit only when a public result can be interpreted on its own.

### 1.0.0 — Stable public assurance contracts

- Freeze and document the supported compatibility policy for core result, evidence, manifest,
  profile, policy-control, harness, and comparison contracts.
- Publish migration guides and compatibility fixtures for supported historical artifact versions.
- Complete public reference documentation, examples, disclosure/redaction/retention guidance, and
  a contribution path for adapters and reviewed public packs.
- Require the complete deterministic test, typecheck, lint, build, documentation, migration, and
  artifact-redaction validation gates before making the stability commitment.
- Exit only when downstream users can depend on the documented contracts and evolve safely through
  explicit compatibility rules.

## 0.4 — Evaluation integrity

**Status:** Released through 0.4.2. Evaluation Integrity hardening is complete for the
current 0.4.x scope.
**Goal:** prevent invalid or incomplete measurements from looking like ordinary failed cases or
improving reported rates.

### Scope

Introduce an explicit, versioned result-status contract across evaluator, executor, artifact, CLI,
SDK, and report paths. Harden the strict assurance path for LLM judge output, retain bounded
evaluator evidence, and document a compatibility mapping for historical artifacts.

### Release checklist

| Work item | Status |
| --- | --- |
| Case status distinguishes valid `passed`/`failed` from invalid or execution-error measurements | ✅ |
| Strict LLM judge mode rejects malformed JSON, coercion, and invalid boundary scores | ✅ |
| Evaluator failures remain distinct from a valid target response that fails a rubric | ✅ |
| Sanitized, bounded evaluator evidence reaches artifacts without raw judge output or arbitrary details | ✅ |
| Run metrics disclose attempts, valid/invalid counts, and the success-rate denominator | ✅ |
| Historical manifests remain readable under a documented legacy mapping | ✅ |
| CLI, SDK, JSON, HTML, Markdown, and JUnit consumers agree on status and metrics | ✅ |
| Focused unit tests, typecheck, lint, and report rendering verification pass | ✅ |
| Fixture-backed release validation covers RV-01 through RV-10 in [RELEASE_VALIDATION.md](RELEASE_VALIDATION.md) | ✅ |

### 0.4.x hardening checklist

| Target | Work item | Status |
| --- | --- | --- |
| 0.4.1 | Redact evaluator reasons and bounded evidence under enabled run redaction | ✅ |
| 0.4.1 | Runtime-validate integrity-bearing status/evidence fields at standard storage boundaries | ✅ |
| 0.4.1 | Publish strict LLM-judge assurance example and release-validation record | ✅ |
| 0.4.1 | Make successful non-interactive publish completion exit cleanly | ✅ |
| 0.4.2 | Exercise Supabase integrity migration against a disposable database | ✅ Released |
| 0.4.2 | Distinct CLI/report treatment for every measurement status | ✅ Released |
| 0.4.2 | npm credential/ownership preflight and temporary token handling | ✅ Released |

The complete 0.4.x checklist and acceptance criteria live in
[docs/v0.4-assurance-improvements.md](docs/v0.4-assurance-improvements.md).

## 0.5 — Reproducible evidence and workload identity

**Status:** 0.5.0 workload identity, 0.5.1 execution provenance, 0.5.2 attempt and cost evidence, and 0.5.3 comparison eligibility released.
**Goal:** let a reviewer understand precisely what was tested, how it was judged, and what
execution configuration produced the result.

### Scope

Add versioned identities or content digests for scenarios, rubrics, and fixtures.
Record requested and observed model identity where available, generation settings, target versus
grader usage, repetition identity, execution constraints, and explicit price-data provenance.
See [reproducible evidence](docs/reproducible-evidence.md) for the current public contract.

### Release checklist

| Work item | Status |
| --- | --- |
| Versioned workload and rubric identities | ✅ 0.5.0 |
| Requested and observed provider/model configuration evidence | ✅ 0.5.1 |
| Attempt, retry, and independent-repetition identities | ✅ 0.5.2 |
| Target and grader model identities separated in artifacts | ✅ 0.5.1 |
| Separate grader token usage and cost attribution | 📋 Deferred; the current contract records evaluator model identity only |
| Cost evidence identifies known, user-supplied, or unavailable pricing | ✅ 0.5.2 |
| Secrets excluded from artifact and digest inputs | ✅ 0.5.0–0.5.2 |
| Compatibility checks reject or qualify changed workloads and rubrics | ✅ 0.5.3 |
| Re-execution limits documented; digests are not presented as signatures | ✅ 0.5.3 |

## 0.6 — Native agent harness and professional assessment reports

**Status:** Implementation complete and published through 0.6.4 on npm and GitHub
**Goal:** run real tool-using agents inside declared, reproducible environments and independently
verify what they did.

The existing Ling/TrueForge work is a valuable reference implementation. This release promotes
the underlying pattern into a provider-neutral public harness contract rather than making a
particular provider, model ID, or agent framework the contract.

### Scope

Scenarios should declare the agent target, multi-turn state, system instructions, fixtures,
permitted tools, schemas, policy rules, budgets, controlled fault conditions, required final state,
and independent acceptance checks. Fixture-backed execution remains the safe default; live or
customer-system integration requires explicit authorization and bounded credentials.

Once this evidence exists, ArtemisKit should turn it into a professional, deterministic assessment
report that explains scope, findings, limitations, and next actions. It is not a raw test-log export
or a certification.

### Release checklist

| Work item | Status |
| --- | --- |
| Provider-neutral single-turn target interface proven with OpenAI and Ling adapters | ✅ 0.6.0 published; full execution qualified in 0.6.1 |
| Versioned `agent_workflow` scenarios and a small general-purpose tool catalog | ✅ 0.6.0 source |
| Guided CLI generator and non-interactive validation produce readable, reviewable YAML | ✅ 0.6.0 source |
| Scenario contract declares tools, permissions, schemas, time/step/token budgets, and side-effect boundaries | ✅ 0.6.0 contract; cumulative enforcement qualified in 0.6.1 |
| Clean packed/npm consumer checks, declared Node/Bun imports and TypeScript declarations | ✅ 0.6.0; Node 24.18 and Bun 1.3.10 |
| Native multi-turn execution and shared CLI/SDK session/event contract | ✅ 0.6.1 published and verified |
| Simulated and sandbox environments use the same policy vocabulary and authority model | ✅ 0.6.1 published and verified |
| Undeclared tool authority fails closed | ✅ 0.6.1 simulated and Docker boundaries published and verified |
| Fresh disposable environments support multi-turn workflows | ✅ 0.6.1 published and verified |
| Original-argument validation, cumulative budgets, bounded preflight and truthful usage | ✅ 0.6.1 published and verified |
| Cancellation tracks pending host work and preserves interrupted execution evidence | ✅ 0.6.1 published and verified |
| Controlled faults cover unavailable tools, incomplete data, conflicting instructions, and bounded retries | ✅ 0.6.3 published and verified |
| Durable CLI/SDK resume preserves state, identity, authority and consumed budgets | ✅ 0.6.3 published and verified |
| Deterministic checks verify artifacts, final state, schemas, traces, and acceptance conditions | ✅ 0.6.2 published and verified |
| Strict LLM judging is limited to declared semantic dimensions and cannot be sole outcome evidence | ✅ 0.6.2 published and verified |
| Task failure, policy violation, infrastructure error, unsupported capability, and invalid measurement remain distinct | Execution fields shipped in 0.6.1; independent outcomes verified on npm in 0.6.2 |
| Sanitized trace, policy, state, and recovery evidence is retained under bounded schemas | Basic execution shipped in 0.6.1; recovery V3 published and verified in 0.6.3 |
| No default execution path discovers tools or performs live side effects | ✅ 0.6.1 published and verified |
| Technical, executive, and comprehensive reports derive from the same saved evidence | ✅ 0.6.4 published and verified |
| Optional AI SDK then Pi integrations pass shared controls; fx stays experimental pending qualification | 📋 After shared 0.6.1 interface; separately releasable |
| Exact npm package map and remote package/milestone tags verified sequentially | ✅ 0.6.0–0.6.4 published and verified |

## 0.7 — Comparative benchmark execution

**Status:** 0.7.0 published and verified on npm; 0.7.1 patch published and verified; 0.7.2 patch published and verified; 0.7.3–0.7.5 planned
**Goal:** run compatible workloads across models and providers with transparent repetition and
meaningful comparisons.

### Scope

Keep one-shot scenario evaluation and native-agent workflow execution distinct, while giving both
compatible experiment identities and comparison rules. The [0.7.x release
plan](docs/releases/0.7.x-release-plan.md) holds the acceptance criteria.

### Release checklist

| Work item | Status |
| --- | --- |
| Same declared workload can run against at least two configured adapters | ✅ 0.7.0 published and verified |
| Retries never masquerade as independent repetitions | ✅ 0.7.0 published and verified |
| Unsupported capabilities are explicit rather than silently skipped | ✅ 0.7.0 published and verified |
| Timeouts, cut-off answers and stuck tool loops count as failures | 📋 0.7.3 |
| Pass rate shown beside passes out of all planned work | 📋 0.7.3 |
| Two saved results compared as better, worse or not resolved, after a compatibility check | 📋 0.7.3 |
| Cancelled work recorded | 📋 0.7.3 |
| LLM judge, red-team verdict and adapter capability fixes | 📋 0.7.3 |
| Margins of error, all-repeats pass rate and speed per attempt | 📋 0.7.4 |
| Test check: a do-nothing model must fail and the correct answer must pass | 📋 0.7.4 |
| Cost and sensitivity preview, fair run order, re-scoring of saved runs | 📋 0.7.5 |
| Paid-provider runs have an explicit budget and approval gate | Live authorization and budgets shipped in 0.7.0; remainder in 0.7.5 |

## 0.8 — Acceptance, decision models and security

**Status:** Planned
**Goal:** answer whether a system meets the requirements of a real customer workflow, including the
decision models that feed it.

### Release checklist

| Work item | Status |
| --- | --- |
| Acceptance file: required pass rate, never-fail items, named sign-off, CI failure | 📋 0.8.0 |
| Critical failure cannot disappear into an average score | 📋 0.8.0 |
| Decision-model scoring from saved and live predictions | 📋 0.8.1 |
| Handoff tests between a risk score and an agent | 📋 0.8.1 |
| AML pack signed off by a qualified reviewer | 📋 0.8.1 |
| Hidden-instruction tests with a clean twin, and planted-secret leak checks | 📋 0.8.2 |
| Policy controls proved by behaviour | 📋 0.8.2 |
| Regulator evidence pack with assessor and change history | 📋 0.8.3 |
| Customer content stays separate from public packs | 📋 All |

## 0.9 — Release gates, speech and documents

**Status:** Planned
**Goal:** use the same evidence for release decisions, and extend it to speech and document images.

### Release checklist

| Work item | Status |
| --- | --- |
| Baseline checks and approved exceptions in CI | 📋 0.9.0 |
| Missing evidence blocks a release | 📋 0.9.0 |
| Speech connector with accuracy per language, names, amounts and account numbers | 📋 0.9.1 |
| Image and PDF input with field-by-field scoring | 📋 0.9.2 |
| Public result format and export to other tools | 📋 0.9.3 |

## 1.0 — Stable assurance contracts

**Status:** Future
**Goal:** make the core public contracts dependable for contributors, assessment users, and
downstream tooling.

### Release checklist

| Work item | Status |
| --- | --- |
| Stable versioning policy for core result, evidence, profile, and harness contracts | 📋 |
| Migration guides and compatibility fixtures for supported manifest versions | 📋 |
| Public reference documentation and examples for scenario, agent, profile, and control contracts | 📋 |
| Full test, typecheck, lint, build, and documentation-release gates | 📋 |
| Published security, disclosure, redaction, and artifact-retention guidance | 📋 |
| Community contribution path for provider adapters and reviewed public packs | 📋 |

## Later considerations

These items are valuable but do not displace the evidence foundation above:

| Area | Direction |
| --- | --- |
| Search and retrieval models | Score embeddings and rerankers once set-level scoring has shipped. |
| Translation | Add African-language translation scoring. |
| More providers and frameworks | Add adapters in response to demonstrated workflow coverage needs. |
| More attack and security packs | Expand through reviewed, versioned scenario and control packs. |
| Additional SDKs | Consider Python and other ecosystems once shared contracts are stable. |
| IDE and developer experience | Improve authoring, validation, local visualization, and CI ergonomics. |
| Loki interoperability | Design a separate, explicit compatibility contract only after ArtemisKit evidence contracts stabilize. |

## How to contribute

We welcome contributions to the public toolkit: evaluator improvements, provider adapters,
scenario examples, report improvements, documentation, and tests. See [CONTRIBUTING.md](CONTRIBUTING.md)
and the project's GitHub issues and discussions.

Customer-specific scenarios, private evaluation evidence, credentials, and proprietary datasets do
not belong in public contributions.
