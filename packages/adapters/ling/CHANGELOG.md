# Changelog

## 0.1.15

### Patch Changes

- Updated dependencies [e278345]
- Updated dependencies [1ac6298]
- Updated dependencies [97fafde]
- Updated dependencies [c7ea040]
- Updated dependencies [b8710a5]
- Updated dependencies [c79e4e8]
- Updated dependencies [4567626]
- Updated dependencies [77e712c]
  - @artemiskit/core@0.7.2

## 0.1.14

### Patch Changes

- e56e01c: Stop Bun's fetch timeout from cutting long requests. Under Bun, fetch applies its own 5-minute
  idle timeout, so a non-streaming request that waited longer for a response (for example, a local
  thinking model) failed with "Connection error" after about 5–6 minutes, even when the adapter
  `timeout` was much longer. The OpenAI, Anthropic and Ling adapters now turn Bun's timer off, so the
  configured adapter `timeout` governs. Node is unchanged.
- Updated dependencies [56e134e]
  - @artemiskit/core@0.7.1

## 0.1.13

### Patch Changes

- e58778b: Send provider requests through the runtime's built-in `fetch`. The Node-targeted bundles previously fell back to the SDKs' bundled node-fetch, which calls the deprecated `url.parse()` and printed a `DEP0169` warning to stderr on every request under Bun 1.4+.
- Updated dependencies [4b3a6a9]
- Updated dependencies [515a69f]
- Updated dependencies [ae38f94]
  - @artemiskit/core@0.7.0

## 0.1.12

### Patch Changes

- Updated dependencies [5c35b04]
  - @artemiskit/core@0.6.4

## 0.1.11

### Patch Changes

- Updated dependencies
  - @artemiskit/core@0.6.3

## 0.1.10

### Patch Changes

- Updated dependencies
  - @artemiskit/core@0.6.2

## 0.1.9

### Patch Changes

- Add native controlled workflow execution for milestone 0.6.1. CLI workflow run/preflight and SDK
  sessions share strict tool and permission enforcement, cumulative budgets, explicit tool-protocol
  preflight, measured-usage states, bounded events, cancellation, and truthful cleanup evidence.
  Run against detached simulated state or a disposable Docker filesystem with a fixed local image,
  no host mounts or network, and no arbitrary command tool. Save bounded execution metadata separately
  from explicitly requested sensitive state exports. Task verification remains unavailable until 0.6.2.

  OpenAI and Ling workflow transports forward abort signals, disable automatic retries, and distinguish
  missing or malformed token usage from explicitly measured zero. Preserve existing scenario APIs and
  offline workflow validation. Package versions remain independent of the milestone label.

- Updated dependencies
  - @artemiskit/core@0.6.1

## 0.1.8

### Patch Changes

- 2ca73a5: Introduce the 0.6.0 agent-workflow contract: strict versioned scenarios, twelve simulated tools,
  provider-neutral single-turn targets, CLI authoring and offline validation, and public SDK exports.
  Preserve OpenAI structured tool-call transcripts for continuation. Full workflow execution,
  cumulative budgets, sandbox environments, scoring and recovery remain later milestones.

  Publish Node-compatible library bundles and NodeNext-compatible TypeScript declarations, verified
  with fresh tarball consumers on Node 24 and Bun 1.3. The CLI and Docker MCP server retain Bun entry
  points. Package versions remain independent; the milestone release manifest records their mapping.

- Updated dependencies [2ca73a5]
  - @artemiskit/core@0.6.0

## 0.1.7

### Patch Changes

- Updated dependencies
  - @artemiskit/core@0.5.3

## 0.1.6

### Patch Changes

- Updated dependencies
  - @artemiskit/core@0.5.2

## 0.1.5

### Patch Changes

- Updated dependencies
  - @artemiskit/core@0.5.1

## 0.1.4

### Patch Changes

- Updated dependencies [b826698]
  - @artemiskit/core@0.5.0

## 0.1.3

### Patch Changes

- Updated dependencies [8716ca6]
  - @artemiskit/core@0.4.2

## 0.1.2

### Patch Changes

- Updated dependencies
  - @artemiskit/core@0.4.1

## 0.1.1

### Patch Changes

- Updated dependencies
  - @artemiskit/core@0.4.0

## 0.1.0

- Initial native Ling Studio adapter with chat generation, streaming, JSON output, thinking/search fields, and tool calls.
