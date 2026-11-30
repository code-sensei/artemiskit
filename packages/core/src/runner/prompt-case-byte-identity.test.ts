import { afterEach, beforeEach, describe, expect, setSystemTime, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assertRunManifestIntegrity } from '../artifacts/types';
import { buildPromptCaseDefaults } from './evidence-fixtures/prompt-case-defaults';

/**
 * The golden file was generated at commit 34d70c4, before opt-in first-request error causes,
 * recoverable prompt tool loops and recorded response models existed. With default settings, the
 * requests sent and the manifests written must stay byte-identical, including every `reason`,
 * `error`, code and status a downstream classifier may match.
 */
const golden = JSON.parse(
  readFileSync(join(import.meta.dir, 'evidence-fixtures/prompt-case-defaults.golden.json'), 'utf8')
) as Record<string, string>;

beforeEach(() => setSystemTime(new Date('2026-11-29T00:00:00.000Z')));
afterEach(() => setSystemTime());

describe('default prompt-case byte identity', () => {
  test('default requests and manifests match the pre-feature bytes', async () => {
    const current = await buildPromptCaseDefaults();
    expect(Object.keys(current).sort()).toEqual(Object.keys(golden).sort());
    for (const [name, bytes] of Object.entries(golden)) expect(current[name]).toBe(bytes);
  });

  test('pre-feature manifests still pass the integrity check', () => {
    for (const [name, bytes] of Object.entries(golden)) {
      if (!name.endsWith('Manifest')) continue;
      expect(() => assertRunManifestIntegrity(JSON.parse(bytes))).not.toThrow();
    }
  });
});
