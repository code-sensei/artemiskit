# ArtemisKit Documentation

Welcome to the ArtemisKit documentation. This guide covers configuration, storage backends, and provider adapters for the LLM evaluation toolkit.

## Quick Links

| Section | Description |
|---------|-------------|
| [Providers](./providers/README.md) | LLM provider adapters (OpenAI, Azure, Anthropic, Vercel AI) |
| [Storage](./storage/README.md) | Storage backends for evaluation results |
| [Assurance improvements](./v0.4-assurance-improvements.md) | Post-v0.4 technical plan for trustworthy scenario-based assessments |
| [Agent-workflow design](./agent-workflow.md) | Workflow contract and scoped execution/scoring/recovery/report increments |
| [Workflow assessment reports](./workflow-reports.md) | Offline technical, executive and comprehensive HTML/Markdown from saved evidence |
| [Faults and durable recovery](./workflow-recovery.md) | 0.6.3 fault schedules, bounded retries, private checkpoints and CLI/SDK resume |
| [Workflow outcomes](./workflow-outcomes.md) | Independent assertions, bounded judging, task validity and saved records |
| [Controlled execution](./workflow-execution.md) | 0.6.1 sessions, environments, budgets, preflight and evidence retention |
| [0.6.x release plan](./releases/0.6.x-release-plan.md) | Complete milestone acceptance, independent package versions and sequential npm/tag publication |
| [0.7.x release plan](./releases/0.7.x-release-plan.md) | Comparative experiment milestones, acceptance and sequential publication |
| [0.7.2 release](./releases/0.7.2.md) | Gemini fixes, opt-in evidence settings and package map |
| [0.7.0 release](./releases/0.7.0.md) | Published comparative experiment contract, verification and package map |
| [Harness experiment](./agent-harness-experiment.md) | Reproducible native/AI SDK/Pi/fx findings and approved integration priorities |

## Getting Started

For installation and basic usage, see the main [README](../README.md).

### Basic Workflow

1. **Install ArtemisKit**
   ```bash
   npm install -g @artemiskit/cli
   ```

2. **Configure a Provider**
   ```bash
   export OPENAI_API_KEY="your-key"
   # or
   export ANTHROPIC_API_KEY="your-key"
   ```

3. **Create a Scenario**
   ```yaml
   # scenarios/math-test.yaml
   name: math-evaluation
   description: Simple math test
   
   cases:
     - id: addition
       prompt: "What is 2+2?"
       expected:
         type: contains
         values:
           - "4"
         mode: any
   ```

4. **Run Evaluation**
   ```bash
   artemiskit run scenario.yaml
   ```

## Documentation Structure

```
docs/
├── README.md              # This file
├── agent-workflow.md      # Workflow contract and milestone boundaries
├── workflow-execution.md  # Controlled native session execution
├── agent-harness-experiment.md # Evidence behind optional harness decisions
├── releases/
│   ├── 0.6.x-release-plan.md # Sequential milestone acceptance and publication
│   ├── 0.7.x-release-plan.md # 0.7.x milestone acceptance and publication
│   └── 0.7.0.md           # 0.7.0 release record (publication in 0.7.0-publication.json)
├── v0.4-assurance-improvements.md # Post-v0.4 assurance implementation plan
├── providers/
│   ├── README.md          # Provider overview and comparison
│   ├── openai.md          # OpenAI adapter
│   ├── azure-openai.md    # Azure OpenAI adapter
│   ├── anthropic.md       # Anthropic adapter
│   └── vercel-ai.md       # Vercel AI SDK adapter
└── storage/
    ├── README.md          # Storage overview and comparison
    ├── local.md           # Local filesystem storage
    └── supabase.md        # Supabase cloud storage
```

## Providers

ArtemisKit supports multiple LLM providers through adapters:

| Provider | Package | Best For |
|----------|---------|----------|
| [OpenAI](./providers/openai.md) | `@artemiskit/adapter-openai` | GPT models, production use |
| [Azure OpenAI](./providers/azure-openai.md) | `@artemiskit/adapter-openai` | Enterprise, compliance |
| [Anthropic](./providers/anthropic.md) | `@artemiskit/adapter-anthropic` | Claude models |
| [Vercel AI](./providers/vercel-ai.md) | `@artemiskit/adapter-vercel-ai` | Multi-provider apps |

## Storage

Evaluation results can be stored locally or in the cloud:

| Backend | Best For |
|---------|----------|
| [Local](./storage/local.md) | Development, single-user |
| [Supabase](./storage/supabase.md) | Teams, CI/CD, cloud deployments |

## Configuration

ArtemisKit uses a layered configuration system with the following precedence:

1. **CLI flags** (highest priority)
2. **Scenario file** settings
3. **Config file** (`artemis.config.yaml`)
4. **Environment variables**
5. **Defaults** (lowest priority)

### Config File Example

```yaml
# artemis.config.yaml
project: my-project
provider: openai
model: gpt-4o

storage:
  type: local
  basePath: ./artemis-runs

output:
  format: html
  dir: ./artemis-output
```

## Evaluators

Built-in evaluators for assessing LLM outputs:

| Evaluator | Description |
|-----------|-------------|
| `contains` | Check if output contains a string |
| `exact` | Exact string match |
| `regex` | Regular expression match |
| `fuzzy` | Fuzzy string matching with threshold |
| `llm_grader` | Use an LLM to grade the output |
| `json_schema` | Validate JSON against a schema |

## Related Resources

- [Main README](../README.md) - Installation and overview
- [Contributing Guide](../CONTRIBUTING.md) - Development setup
- [Roadmap](../ROADMAP.md) - Planned features
- [Assurance improvements](./v0.4-assurance-improvements.md) - Detailed post-v0.4 technical plan
- [Agent-workflow design](./agent-workflow.md) - Workflow contract and milestone boundaries
- [Controlled execution](./workflow-execution.md) - Native sessions, budgets and disposable environments
- [0.6.x release plan](./releases/0.6.x-release-plan.md) - Milestone scope, acceptance and publishing gates
- [0.7.x release plan](./releases/0.7.x-release-plan.md) - Comparative experiment milestones and publishing gates
- [Harness experiment](./agent-harness-experiment.md) - Results and optional integration decisions
- [Examples](../examples/README.md) - Sample scenarios

## Package Documentation

- [@artemiskit/cli](../packages/cli/README.md) - Command-line interface
- [@artemiskit/core](../packages/core/README.md) - Core evaluation engine
- [@artemiskit/redteam](../packages/redteam/README.md) - Security testing
- [@artemiskit/reports](../packages/reports/README.md) - Report generation
