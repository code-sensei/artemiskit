---
'@artemiskit/core': minor
'@artemiskit/reports': patch
---

Add the opt-in `target.generation.temperature: provider_default` agent-workflow setting. Requests
then carry no temperature at all, so the provider's own default applies (Google, for example,
advises against values below 1.0 for Gemini 3). Saved records show this as
`configuration.generation.temperature: null`, distinct from a sent `0`, and workflow reports print
"temperature not sent (provider default)". Workflows that omit `temperature` still send and record
`0`, byte for byte as before, and existing records still validate. An explicit `null` or empty
YAML value is rejected rather than read as an opt-out. In experiments a target's own `temperature`
setting still replaces the workflow's value.
