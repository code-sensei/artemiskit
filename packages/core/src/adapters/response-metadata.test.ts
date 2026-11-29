import { describe, expect, test } from 'bun:test';
import {
  RESPONSE_METADATA_MAX_HEADERS,
  RESPONSE_METADATA_MAX_VALUE_CHARS,
  isResponseMetadataHeader,
  sanitizeResponseMetadata,
  selectResponseMetadataHeaders,
} from './response-metadata';

describe('response metadata header allowlist', () => {
  test('keeps request IDs, processing time, rate-limit counts and server timing', () => {
    for (const name of [
      'x-request-id',
      'request-id',
      'apim-request-id',
      'x-goog-request-id',
      'mistral-correlation-id',
      'cf-ray',
      'openai-processing-ms',
      'openai-version',
      'openai-model',
      'x-model-version',
      'x-ratelimit-limit-requests',
      'x-ratelimit-remaining-tokens',
      'x-ratelimit-reset-requests',
      'anthropic-ratelimit-requests-remaining',
      'retry-after',
      'server-timing',
    ])
      expect(isResponseMetadataHeader(name)).toBe(true);
  });

  test('never keeps auth, cookie, key, organisation or unlisted headers', () => {
    for (const name of [
      'authorization',
      'proxy-authorization',
      'www-authenticate',
      'cookie',
      'set-cookie',
      'x-api-key',
      'api-key',
      'x-goog-api-key',
      'openai-organization',
      'openai-project',
      'anthropic-organization-id',
      'x-ratelimit-session-token',
      'x-session-request-id',
      'x-user-request-id',
      'content-type',
      'x-anything',
      'X-Request-Id',
      `x-${'a'.repeat(60)}-request-id`,
    ])
      expect(isResponseMetadataHeader(name)).toBe(false);
  });

  test('reads Headers, Map and plain objects, lower-cases names and sorts them', () => {
    const fromHeaders = selectResponseMetadataHeaders(
      new Headers({
        'X-Request-Id': 'req_1',
        'Set-Cookie': 'a=b',
        Authorization: 'Bearer abcdefgh',
        'OpenAI-Processing-Ms': '12',
      })
    );
    expect(fromHeaders).toEqual({ 'openai-processing-ms': '12', 'x-request-id': 'req_1' });
    expect(Object.keys(fromHeaders)).toEqual(['openai-processing-ms', 'x-request-id']);
    expect(selectResponseMetadataHeaders(new Map([['x-request-id', 'req_2']]))).toEqual({
      'x-request-id': 'req_2',
    });
    expect(
      selectResponseMetadataHeaders({ 'x-request-id': 'req_3', cookie: 'a=b', 'cf-ray': 7 })
    ).toEqual({ 'x-request-id': 'req_3' });
    for (const value of [undefined, null, 'x-request-id: 1', 42, ['x-request-id']])
      expect(selectResponseMetadataHeaders(value)).toEqual({});
  });

  test('redacts credential-shaped values, strips control characters and caps length', () => {
    const headers = selectResponseMetadataHeaders({
      'x-request-id': 'Bearer abcdefghijklmnop',
      'request-id': 'req\r\nInjected: header',
      'server-timing': 'x'.repeat(500),
      'cf-ray': '   ',
    });
    expect(headers['x-request-id']).toBe('[REDACTED]');
    expect(headers['request-id']).toBe('req Injected: header');
    expect(Array.from(headers['server-timing'])).toHaveLength(RESPONSE_METADATA_MAX_VALUE_CHARS);
    expect(headers['server-timing'].endsWith('…')).toBe(true);
    expect(headers).not.toHaveProperty('cf-ray');
    expect(
      JSON.stringify(selectResponseMetadataHeaders({ 'x-request-id': 'sk-proj-ABCDEFGHIJKLMNOP' }))
    ).not.toContain('sk-proj');
  });

  test('keeps at most the first sorted allowlisted headers', () => {
    const many = Object.fromEntries(
      Array.from({ length: 40 }, (_, index) => [
        `x-ratelimit-n${String(index).padStart(2, '0')}`,
        '1',
      ])
    );
    const kept = selectResponseMetadataHeaders(many);
    expect(Object.keys(kept)).toHaveLength(RESPONSE_METADATA_MAX_HEADERS);
    expect(Object.keys(kept)[0]).toBe('x-ratelimit-n00');
  });

  test('never runs getters on supplied header objects', () => {
    let ran = false;
    const hostile = {};
    Object.defineProperty(hostile, 'x-request-id', {
      enumerable: true,
      get() {
        ran = true;
        return 'req';
      },
    });
    expect(selectResponseMetadataHeaders(hostile)).toEqual({});
    expect(
      sanitizeResponseMetadata({
        headers: hostile,
        get model() {
          ran = true;
          return 'm';
        },
      })
    ).toEqual({ headers: {} });
    expect(ran).toBe(false);
  });
});

describe('sanitizeResponseMetadata', () => {
  test('keeps model, ID and allowlisted headers and drops anything else', () => {
    expect(
      sanitizeResponseMetadata({
        model: 'gpt-4o-2024-08-06',
        id: 'chatcmpl-123',
        headers: { 'x-request-id': 'req_1', 'set-cookie': 'secret' },
        raw: { anything: true },
      })
    ).toEqual({
      model: 'gpt-4o-2024-08-06',
      id: 'chatcmpl-123',
      headers: { 'x-request-id': 'req_1' },
    });
  });

  test('redacts credential-shaped IDs and models and rejects non-objects', () => {
    const value = sanitizeResponseMetadata({ id: 'sk-ABCDEFGHIJKLMNOP', model: 42, headers: [] });
    expect(value).toEqual({ id: '[REDACTED]', headers: {} });
    for (const input of [undefined, null, 'x', 3, ['model']])
      expect(sanitizeResponseMetadata(input)).toBeUndefined();
  });
});
