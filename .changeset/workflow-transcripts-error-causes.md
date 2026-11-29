---
'@artemiskit/core': patch
'@artemiskit/cli': patch
---

Add opt-in diagnostic evidence for agent workflows and tool loops. Defaults are unchanged: records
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
