---
'@artemiskit/core': patch
'@artemiskit/cli': patch
---

Add the opt-in `environment.tool_errors: stop | return` agent-workflow setting. The default, `stop`,
still ends a run as `tool_failed` when a tool returns `failed` or `invalid`. With `return`, the
error goes back to the model as the tool message (for example
`{"status":"failed","code":"not_found"}`) and the loop continues, so the model can correct a wrong
argument. Policy denials still stop, every budget still applies, and fault-injection retries keep
their existing behaviour. Recoverable runs record `configuration.toolErrors: "return"`, the setting
is part of the configuration hash and checkpoint identity, and `akit workflow run` prints the mode.
