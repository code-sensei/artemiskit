---
'@artemiskit/core': patch
---

Add three opt-in prompt-case (`run`) settings. Defaults are unchanged: a test compares default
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
