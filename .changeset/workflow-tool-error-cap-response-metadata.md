---
'@artemiskit/core': patch
'@artemiskit/adapter-openai': patch
---

Add two opt-in agent-workflow settings. Without them, requests, records, configuration hashes and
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
