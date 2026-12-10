# Controlled workflow execution

This guide covers controlled execution introduced in 0.6.1, task-aware exits in 0.6.2 and explicit checkpoint pause/resume in 0.6.3. Publication status and exact package versions
are recorded in [the release plan](releases/0.6.x-release-plan.md). The
[workflow design guide](agent-workflow.md) explains the YAML contract and longer-term roadmap.

## What an execution result means

ArtemisKit runs the declared conversation, admits only declared tools, and checks their original
arguments and resource permissions before executing them. It starts a fresh environment for each
run. CLI and SDK execution use the same native session engine.

A completed conversation is **not a verified task pass**. Historical 0.6.1 records keep
`taskVerification: unavailable`. The 0.6.2 engine independently evaluates declared requirements;
see [workflow outcomes](workflow-outcomes.md) for scoring, judge configuration and saved-record compatibility.
Check execution, policy, budget, measurement, and cleanup fields separately. A pending approval
request remains pending; a draft message is never sent; a delegated task is a local pending record,
not another running agent.

## Choose the environment

| Environment | File tools | Other catalog tools | Requirements |
| --- | --- | --- | --- |
| `simulated` | Detached in-memory file map | Detached local state | Node or Bun for the SDK; Bun for the CLI |
| `sandbox` | Real files inside a fresh disposable Docker container | Detached local state | A running Docker daemon and `oven/bun:1.3.10-alpine` already installed |

Both environments accept the same declared tools and resource permissions. Sandbox execution does
not grant arbitrary commands, network access, external messaging, or access to the host repository.
There is no automatic fallback to host execution when Docker or a required isolation control is
unavailable. The model's provider connection is made by the trusted host; `network: denied` governs
workflow tools and the sandbox, not the host's explicitly configured model connection.

The initial Docker implementation fixes the image and executable rather than accepting commands,
mounts, environment variables, or image overrides from a scenario. It runs without network access,
with a read-only root filesystem, bounded writable temporary space, dropped capabilities, and
CPU, memory, and process limits. Docker is a trusted host dependency. ArtemisKit does not pull the
image automatically; install it deliberately before a sandbox run.

Use controlled fixture data. An initial-state object is copied for the session. A referenced JSON
or YAML fixture is resolved relative to the explicitly selected fixture root, with traversal and
symlink restrictions; scenario text is not an environment-variable template. Provider credentials
belong in trusted provider configuration outside the workflow.

## Budget semantics

`max_actions` covers model invocations and attempted tool calls. `max_model_requests` and
`max_tool_calls` constrain these independently. `timeout_ms` bounds the workflow, including
initialization and an optional preflight. Cancellation and cleanup have a separate bounded drain
period so the saved result can disclose unresolved work.

`max_tokens` applies to cumulative provider-reported input and output tokens. Requested output is
bounded by the remaining allowance, but a provider response can exceed it because input tokens and
provider behavior are not fully controlled. The result discloses overshoot and stops new admission.
Missing usage is unavailable, never free; a required token budget cannot continue on unmeasured
usage. These limits are not an absolute spend guarantee.

Model-request counters count calls admitted to the target interface. A custom target is trusted
host code and can hide its own retries or subprocesses; its internal transport attempts cannot be
inferred from a single callback. The controlled OpenAI and Ling workflow paths disable automatic
transport retries. Arbitrary custom targets must meet the same accounting and cancellation contract
before claiming equivalent guarantees.

## Tool errors

By default a tool that returns `failed` or `invalid` (for example `not_found` when the model asks
for a document ID that doesn't exist) ends the run as `tool_failed`. The model never sees the
error. That's the strict mode, and it stays the default.

Set `environment.tool_errors: return` to let the model recover:

```yaml
environment:
  type: simulated
  tool_errors: return   # default: stop
  policy:
    # ...
```

With `return`, a `failed` or `invalid` result with a known failure code goes back to the model as
the tool message, for example `{"status":"failed","code":"not_found"}`, and the loop continues so
the model can retry with corrected arguments. The rest is unchanged:

- Policy denials (`denied`, undeclared tools, disallowed paths) still stop as `policy_denied`.
- Every budget (`max_actions`, `max_model_requests`, `max_tool_calls`, `max_tokens`,
  `timeout_ms`) still applies, and each returned error counts as a tool call.
- Injected faults and retries behave as before. A retry that runs out of attempts still stops as
  `tool_failed`, and so does an error that follows a fault retry.
- Malformed model tool calls (arguments that fail the tool's schema) are still rejected as
  `invalid_response`. Only results from the environment are returned.

`tool_errors` is part of the workflow, so it changes the configuration hash, and checkpoints
record it. A run in `return` mode records `configuration.toolErrors: "return"`. Strict records
don't carry the key, and a completed record that contains returned errors but no marker fails
validation. Strict and recoverable runs can't be mistaken for each other.

### Capping returned tool errors

In `return` mode, only the run's other budgets bound how many errors go back to the model. Set
`environment.max_tool_errors` (0–1000, valid only with `tool_errors: return`) to cap them, in the
style of τ²-bench's error limit:

```yaml
environment:
  type: simulated
  tool_errors: return
  max_tool_errors: 10
```

Up to 10 errors go back to the model. The 11th isn't returned: the run stops with
`execution: budget_exceeded` and `reason: max_tool_errors`. A cap of 0 stops on the first error,
with that reason rather than `tool_failed`. Capped records carry `configuration.maxToolErrors` and
`budgets.toolErrors`: the errors returned, plus the one that stopped the run. The count survives
checkpoint pause and resume. The experiment executor reports the stop as `policy_failed`
(`workflow_budget_exceeded`), like the other declared budgets. Without the setting, nothing
changes: no new keys, and the same hash and reasons as before.

## Provider response metadata

Set `evidence.response_metadata: true` to keep provider metadata for every target model request:

```yaml
evidence:
  trace: summary
  artifacts: checksums
  redact: true
  response_metadata: true
```

Each request gets an entry in `record.responseMetadata.requests`, in order (`model-1`,
`model-2`, …). An entry has:

- `outcome`: `completed` or `failed`.
- `reported`: whether the target reported provider metadata. It's `false` when the target can't
  read metadata, or when no response arrived (a connection timeout, for example).
- `model`: the provider-returned model, as a SHA-256 plus a display value. The display is left
  out when the model looks credential-shaped.
- `id`: the response ID, when the provider sent one.
- `headers`: allowlisted response headers only. These are request, correlation and trace IDs
  (`x-request-id`, `request-id`, `x-goog-request-id`, `cf-ray`), `openai-processing-ms`,
  `openai-version`, model-version headers, `x-ratelimit-*` and `anthropic-ratelimit-*` counts,
  `retry-after` and `server-timing`.

Authorization, cookie, `set-cookie`, API-key, organisation, project and session headers are never
kept. Values, IDs and models are credential-redacted and capped at 128 characters. Entries stop at
128 KiB, and later requests are counted in `omittedRequests`. `record.responseModels` lists every
distinct returned model, in first-seen order, omitted entries included. Compare it with
`configuration.model` to spot a provider serving a different model than the one requested.

A failed request can still carry headers: for a 429, the OpenAI-compatible adapter records the
error response's request ID and rate-limit headers. Through `createModelClientTarget`, an adapter
supplies metadata when `GenerateOptions.responseMetadata` is set, by returning
`GenerateResult.responseMetadata`; the OpenAI-compatible adapter does this. The setting is part
of the configuration hash only when present. Opted-in records carry
`configuration.evidence.responseMetadata: true`, and `readWorkflowRecord` checks that the entries
cover every model request. Without it, requests and records are unchanged.

## Sampling temperature

A workflow that sets no temperature sends `0` with every target request. To send a fixed value, or
none at all, set `target.generation.temperature`:

```yaml
target:
  provider: openai
  model: configured-by-runner
  generation:
    temperature: provider_default
```

With `provider_default`, requests carry no temperature, so the provider's own default applies. Use
it when the provider advises against low values, as Google does for Gemini 3. The record shows
`configuration.generation.temperature: null`, and reports say "temperature not sent (provider
default)". An explicit `null` or empty value is rejected. In experiments, a target's own
`temperature` setting replaces the workflow's value.

## Opt-in diagnostic evidence

Two more `evidence` settings help explain a run. Both are off by default, and without them records
are unchanged:

```yaml
evidence:
  trace: transcript            # default: summary
  transcript_max_bytes: 65536  # 1024-524288; only with trace: transcript
  error_causes: true
  artifacts: checksums
  redact: true
```

`trace: transcript` saves the conversation as `record.transcript`: system and user messages,
assistant text, tool calls with arguments, and tool results. Call IDs are hashed. Text beyond the
byte cap ends with `…[truncated]`, and later messages are only counted. Text that looks like a
credential is redacted, but everything else is kept. **A transcript can contain prompts and
fixture data, so treat the record as sensitive.**

`error_causes: true` adds `errorCause` to `target_error` records: error class, short code, HTTP
status, a redacted first line of the message, whether a response arrived and the elapsed time. Use
it to tell a timeout from a 429 or a 5xx.

## Preflight and validation

Offline scenario validation parses the contract without loading referenced fixtures, creating an
environment, resolving provider credentials, or calling a model.

An explicit preflight calls the configured target. It tests a structured tool invocation and a
correlated tool-result continuation. The bounded probe's model requests, tool action and tokens
are included in the total budget and also reported separately. Preflight-only mode stops after the
probe; probe-then-run mode proceeds to workflow turns only when it succeeds. Advertised tool support
alone does not establish a working provider/model round trip.

A failed local-model probe is useful evidence about that exact configuration. It does not establish
that every model behind the provider is unsupported, or that an agent failed a scored task.

## Run through the CLI

Keep credentials in your existing trusted Artemis configuration. The workflow's `target.provider`
and `target.model` select the target; provider configuration supplies its credentials and transport
settings. The CLI does not expand environment variables inside workflow YAML.

```sh
# Offline: no provider or Docker calls.
akit scenario validate workflow.yaml

# Paid providers incur bounded probe calls here; use an authorized configuration.
akit workflow preflight workflow.yaml --config artemis.config.yaml \
  --output preflight-record.json

# Probe and then execute, with metadata-only evidence saved separately.
akit workflow run workflow.yaml --config artemis.config.yaml --preflight \
  --output execution-record.json

# Explicitly retain sensitive final state/file contents from a disposable environment.
akit workflow run examples/07-agentic/sandbox-workflow.yaml \
  --config artemis.config.yaml --cleanup-timeout 10000 \
  --output sandbox-record.json --state-output sandbox-state.json
```

Review the example target and budgets before executing it. Fixture references default to the
workflow file's directory; use `--fixture-root` to select another explicit root. `--json` prints the
safe record to stdout. Output paths must be distinct and unused, and are checked before model
calls. The state export is opt-in, written with mode `0600`, and contains sensitive working data.
If no snapshot is available, the CLI reports that the requested state export failed.

SIGINT or SIGTERM cancels the session, waits for bounded cleanup, and writes the interrupted record
when `--output` was supplied. `--cleanup-timeout` bounds cleanup separately from the workflow deadline
(default 1,000 ms for simulation or 6,000 ms for sandbox; maximum 10,000 ms).
Interrupted evidence is not a resumable checkpoint.

| Exit | Meaning |
| --- | --- |
| `0` | Verified task pass; or a successful capability-only preflight |
| `1` | File, configuration, output preparation, or persistence error |
| `2` | Invalid workflow, options, fixture, target response or refused checkpoint |
| `3` | Unsupported target or environment |
| `4` | Policy denial |
| `5` | Budget exhausted |
| `6` | Workflow deadline exceeded |
| `7` | Runtime failure, unavailable/partial measurement, or unresolved cleanup |
| `8` | Valid task failure (0.6.2) |
| `9` | Invalid or unavailable outcome evaluation (0.6.2) |
| `10` | Confirmed safe checkpoint pause; task verification remains unavailable (0.6.3) |
| `130` | Cancelled execution or evaluation |

Use `akit workflow run --help` for supported controls. `akit run` continues to execute historical
prompt-response scenarios. Workflow records have a separate schema.

## Sessions through the SDK

The `ArtemisKit` wrapper creates the adapter from trusted configuration while the workflow retains
authority over its provider and model. A file-backed workflow uses its parent as the fixture root;
an inline workflow with a fixture reference requires an explicit `fixtureRoot`.

```ts
import { ArtemisKit } from '@artemiskit/sdk';

const kit = new ArtemisKit();
const session = await kit.createWorkflowSession({
  workflow: './workflow.yaml',
  providerConfig: { apiKey: process.env.OPENAI_API_KEY },
  preflight: true,
  cleanupTimeoutMs: 10_000,
});
const result = await session.run();
console.log(result.record.execution, result.record.taskVerification);

// One-call alternative creates a fresh session:
// const result = await kit.runWorkflow({ workflow: './workflow.yaml', providerConfig: {...} });
```

Pass `client` for an existing `ModelClient`, or `target` for a custom `AgentTarget`; do not supply both.
These are trusted host extensions. They must respect the session's tool, budget, and abort contract.
SDK calls do not persist state or transcripts automatically.

The low-level session accepts a validated workflow and an `AgentTarget`. This makes deterministic
fixtures, existing adapters, and custom targets use the same controls:

```ts
import {
  createAgentWorkflowSession,
  createModelClientTarget,
  loadAgentWorkflow,
} from '@artemiskit/sdk';
import { OpenAIAdapter } from '@artemiskit/adapter-openai';

const workflow = await loadAgentWorkflow('./workflow.yaml');
const client = new OpenAIAdapter({ provider: 'openai', apiKey: process.env.OPENAI_API_KEY });
const session = createAgentWorkflowSession({
  workflow,
  target: createModelClientTarget(client),
  fixtureRoot: process.cwd(),
  preflight: true,
});

const eventReader = (async () => {
  for await (const event of session.events()) console.log(event);
})();
const result = await session.run();
await eventReader;
console.log(result.record); // bounded execution evidence
// result.state and result.transcript are sensitive working data.
```

Run this only with a reviewed workflow and an authorized provider budget. Use `session.cancel()`
or a caller `AbortSignal` to stop new work. A session executes once; repeated `run()` calls share
that execution. Create a new session for a fresh run.

Cancellation is not rollback. Supported transports receive abort signals; unsupported or still
pending callbacks are disclosed. Cleanup is complete only when the owned environment and tracked
operations meet the recorded cleanup contract. Inspect unresolved cleanup before considering
artifacts discarded.

## Retain evidence deliberately

Persist the bounded `result.record` by default. If you opted in to `evidence.trace: transcript`, that
record also holds the conversation; store it like the working data below. Working state and transcripts can contain fixture
content, prompts, model responses, draft recipients and file contents; they are not sanitized
execution evidence. Event callbacks and the session event stream expose bounded metadata rather
than tool arguments or response text.

Checksums provide artifact correlation, not content encryption or proof that an outcome passed.
Low-entropy fixture values may still be guessable from their checksums. Use an appropriate retention
policy for the data being evaluated.

Historical prompt-response manifests and reports retain their existing contract. Workflow records
have their own schema and must not be passed to legacy report generators as if they were scored
scenario results. The [0.6.3 recovery guide](workflow-recovery.md) covers declared faults, bounded
retries and explicit private checkpoint/resume. The [0.6.4 report guide](workflow-reports.md) covers
offline assessment views from saved records.
