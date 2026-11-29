import { afterEach, beforeEach, describe, expect, setSystemTime, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildDefaultEvidence,
  buildExistingOptInEvidence,
} from './evidence-fixtures/default-evidence';

/**
 * The golden file was generated at commit c79e4e8, before opt-in transcripts and error causes
 * existed; the `workflowToolErrors*` entries were added at 34d70c4, before the tool-error cap.
 * With default settings, workflow records and tool-loop case results must still be
 * byte-identical, including every error string, code and reason a downstream regex may match.
 */
const readGolden = (name: string) =>
  JSON.parse(readFileSync(join(import.meta.dir, 'evidence-fixtures', name), 'utf8')) as Record<
    string,
    string
  >;
const golden = readGolden('default-evidence.golden.json');
/** Generated at 34d70c4, before provider response metadata and the tool-error cap existed. */
const existingOptInGolden = readGolden('existing-opt-in-evidence.golden.json');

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
      expect(value).not.toHaveProperty('responseMetadata');
      expect(value).not.toHaveProperty('responseModels');
      expect(value.configuration ?? {}).not.toHaveProperty('evidence');
      expect(value.configuration ?? {}).not.toHaveProperty('maxToolErrors');
      expect(value.budgets ?? {}).not.toHaveProperty('toolErrors');
    }
  });

  test('earlier opt-ins (transcript, error causes) keep their pre-existing bytes', async () => {
    const current = await buildExistingOptInEvidence();
    expect(Object.keys(current).sort()).toEqual(Object.keys(existingOptInGolden).sort());
    for (const [name, bytes] of Object.entries(existingOptInGolden))
      expect(current[name]).toBe(bytes);
  });
});
