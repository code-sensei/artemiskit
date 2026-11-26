---
'@artemiskit/adapter-openai': patch
'@artemiskit/core': patch
'@artemiskit/cli': patch
---

Add the opt-in `providers.openai.totalIncludesHiddenReasoning` setting. Google's Gemini endpoint
reports `total_tokens` for thinking models that includes thinking tokens missing from
`completion_tokens`, so usage was unavailable and every agent workflow turn ended as
`invalid_response`. With the setting on, a total above prompt + completion is reported as
available, with the difference counted as output. Totals below the sum stay unavailable, and the
default is unchanged. The setting is accepted in the config file and in scenario
`providerConfig`, reaches both `akit run` and `akit workflow run`, and is recorded in run manifests.
