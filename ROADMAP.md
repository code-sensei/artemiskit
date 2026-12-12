# ArtemisKit roadmap

**Last updated:** 12 December 2026

ArtemisKit is an open-source, scenario-based test runner for AI systems. It shows how a model or
agent performs in a named workflow, with the evidence behind every result, rather than a single
context-free score.

## Direction

ArtemisKit answers one question:

> Is this AI system fit for this workflow, under these requirements and operating rules?

Results are specific to a scenario. ArtemisKit shows strengths and weaknesses across capability,
reliability, security, tool use, language, speed and cost, and never folds them into one
"best model" rank.

Language models and agents come first. The same evidence then extends to:

1. **Decision models** (0.8.1): fraud and risk scorers, classifiers and safety filters.
2. **Speech-to-text for African languages** (0.9.1).
3. **Document images turned into fields** (0.9.2).

## Principles

| Principle | What it means |
| --- | --- |
| Scenario first | Test a named workflow and its requirements, not a generic prompt sample. |
| Evidence first | Every result keeps the evidence that produced it, with secrets and personal data removed. |
| Check what happened | Score outcomes, tool calls and state changes, not an agent's own account of its work. |
| A failure is a failure | From 0.7.3, a timeout, cut-off answer or stuck tool loop counts against the model. Outages stay separate and visible. |
| Compare like with like | Results from different workloads, rubrics or policies are not compared. |
| Safe by default | Tools are declared and bounded; runs use fixtures and disposable environments. |

## Shipped

| Release | What you can do |
| --- | --- |
| 0.1–0.3 | YAML scenarios, ten evaluator types, red teaming, stress testing, provider adapters, CLI, SDK and reports. See the [changelog](CHANGELOG.md). |
| 0.4 | Tell a real failure apart from a broken measurement, with strict LLM judging. |
| 0.5 | See exactly what was tested, with which model, settings and judge, and whether two runs are comparable. See [reproducible evidence](docs/reproducible-evidence.md). |
| 0.6 | Run tool-using agents in controlled, disposable environments, check their outcomes, inject faults, resume runs and produce assessment reports. See the [agent workflow guide](docs/agent-workflow.md). |
| 0.7.0 | Run the same tasks across several models with `akit experiment`, and report the saved result offline. |
| 0.7.1 | Long requests no longer time out early; `akit run` passes reasoning settings through. |
| 0.7.2 | Gemini thinking models work with multi-step tool calls and token counts; transcripts and error causes can be saved. |

Release records for each version are in [docs/releases](docs/releases).

## Next

### 0.7.3 — Trustworthy comparison

- Timeouts, cut-off answers and stuck tool loops count as failures. Outages, rate limits and network
  loss stay separate.
- Results show passes out of all planned work beside the pass rate.
- Compare two saved results and get better, worse or not resolved.
- Stop a run with Ctrl-C and keep the finished work.
- Fixes to the LLM judge, the red-team verdict and adapter image support.

### 0.7.4 — Margins of error and test checks

- A margin of error on every pass rate, and how often each task passes on every repeat.
- Speed per attempt, and summaries by model, workflow, task, language and cost.
- A check that each test can fail and can pass.

### 0.7.5 — Spending control

- See the worst-case cost of a run, and the smallest difference it can detect, before it starts.
- Every task runs once on every model before any repeat, so a budget stop leaves a fair result.
- Re-score saved runs without new model calls.

### 0.8 — Acceptance, decision models and security

- **0.8.0 Acceptance file:** one file with the required pass rate, the failures that must never
  happen and a named sign-off, checked in CI.
- **0.8.1 Decision models:** catch rate and false alarms from saved or live predictions, plus tests
  of how an agent handles a wrong or missing risk score.
- **0.8.2 Agent security and policy:** hidden-instruction and secret-leak tests, and policy checks
  based on what the agent did.
- **0.8.3 Regulator evidence:** map each test to financial-services and data-protection rules,
  starting with Nigeria and Singapore.

### 0.9 — Release gates, speech and documents

- **0.9.0 Release gates:** check a release against a baseline in CI, with approved exceptions.
- **0.9.1 Speech-to-text:** accuracy per language, plus names, amounts and account numbers.
- **0.9.2 Document images:** image and PDF input, scored field by field.
- **0.9.3 Publishing and export:** a public result format and export to other tools.

### 1.0 — Stable contracts

Stable result, evidence and workflow formats, with migration guides and a contribution path for
adapters and scenario packs.

## Later

- Search and retrieval models: embeddings and rerankers.
- Translation for African languages.
- More providers, frameworks and security packs.
- SDKs for Python and other languages.
- Better authoring, validation and CI tooling.

## Contributing

We welcome evaluator improvements, provider adapters, scenario examples, report improvements,
documentation and tests. See [CONTRIBUTING.md](CONTRIBUTING.md) and the GitHub issues and
discussions.
