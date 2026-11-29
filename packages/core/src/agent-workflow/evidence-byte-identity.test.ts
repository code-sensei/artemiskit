import { afterEach, beforeEach, describe, expect, setSystemTime, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildDefaultEvidence } from './evidence-fixtures/default-evidence';

/**
 * The golden file was generated at commit c79e4e8, before opt-in transcripts and error causes
 * existed. With default settings, workflow records and tool-loop case results must still be
 * byte-identical, including every error string, code and reason a downstream regex may match.
 */
const golden = JSON.parse(
  readFileSync(join(import.meta.dir, 'evidence-fixtures/default-evidence.golden.json'), 'utf8')
) as Record<string, string>;

beforeEach(() => setSystemTime(new Date('2026-11-29T00:00:00.000Z')));
afterEach(() => setSystemTime());

describe('default evidence byte identity', () => {
  test('default workflow records and tool-loop error cases match the pre-feature bytes', async () => {
    const current = await buildDefaultEvidence();
    expect(Object.keys(current).sort()).toEqual(Object.keys(golden).sort());
    for (const [name, bytes] of Object.entries(golden)) expect(current[name]).toBe(bytes);
  });

  test('default outputs carry none of the opt-in fields', async () => {
    for (const bytes of Object.values(await buildDefaultEvidence())) {
      const value = JSON.parse(bytes);
      expect(value).not.toHaveProperty('errorCause');
      expect(value).not.toHaveProperty('transcript');
      expect(value.configuration ?? {}).not.toHaveProperty('evidence');
    }
  });
});
