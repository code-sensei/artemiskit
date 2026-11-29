import { describe, expect, test } from 'bun:test';
import { redactCredentials } from '../redaction/credentials';
import {
  ERROR_CAUSE_MESSAGE_MAX_CHARS,
  ErrorCauseSchema,
  describeErrorCause,
  normalizeErrorCause,
  sanitizeErrorMessage,
} from './error-cause';

class RateLimitError extends Error {
  readonly status = 429;
  readonly code = 'rate_limit_exceeded';
}
class APIConnectionTimeoutError extends Error {}
class APIConnectionError extends Error {}
class APIUserAbortError extends Error {}

describe('sanitizeErrorMessage', () => {
  test('redacts credentials, emails, organisation IDs and URL paths and queries', () => {
    const message = sanitizeErrorMessage(
      'Bad key sk-proj-ABCDEFGHIJKLMNOP for org-AbCdEfGh12345678 (owner ops@example.com) at https://user:pw@api.example.com:8443/v1/models/x?key=AIzaSECRETSECRETSECRETSECRET#frag Authorization: Bearer abc.def.ghi'
    );
    expect(message).toBe(
      'Bad key [REDACTED] for [REDACTED] (owner [REDACTED]) at https://api.example.com:8443/… [REDACTED]'
    );
  });

  test('keeps the first line only, collapses whitespace and caps the length', () => {
    expect(sanitizeErrorMessage('  Request   timed out.\nstack line\n')).toBe('Request timed out.');
    const long = sanitizeErrorMessage('a'.repeat(1000));
    expect(Array.from(long)).toHaveLength(ERROR_CAUSE_MESSAGE_MAX_CHARS);
    expect(long.endsWith('…')).toBe(true);
  });

  test('leaves the text a downstream classifier reads intact', () => {
    for (const text of [
      '429 Rate limit reached',
      '503 The model is overloaded',
      'Connection error.',
      'Request timed out.',
    ])
      expect(sanitizeErrorMessage(text)).toBe(text);
  });
});

describe('redactCredentials', () => {
  test('counts each credential match and leaves ordinary identifiers alone', () => {
    const result = redactCredentials(
      'REF-41 SKU-123-4567890123 x-api-key: abcd token=hunter2 ghp_abcdefghijklmnopqrstuvwxyz0123456789'
    );
    expect(result.text).toBe('REF-41 SKU-123-4567890123 [REDACTED] [REDACTED] [REDACTED]');
    expect(result.redactions).toBe(3);
  });
});

describe('describeErrorCause', () => {
  test('an HTTP error keeps class, code and status and marks a response received', () => {
    const cause = describeErrorCause(new RateLimitError('429 Too many requests'), {
      elapsedMs: 12.6,
    });
    expect(cause).toEqual({
      class: 'RateLimitError',
      code: 'rate_limit_exceeded',
      httpStatus: 429,
      message: '429 Too many requests',
      responseReceived: true,
      elapsedMs: 13,
    });
    expect(ErrorCauseSchema.safeParse(cause).success).toBe(true);
  });

  test('timeouts and connection failures carry no response; aborts are unknown', () => {
    expect(describeErrorCause(new APIConnectionTimeoutError('Request timed out.'))).toEqual({
      class: 'APIConnectionTimeoutError',
      message: 'Request timed out.',
      responseReceived: false,
    });
    const refused = Object.assign(new APIConnectionError('Connection error.'), {
      cause: { code: 'ECONNREFUSED' },
    });
    expect(describeErrorCause(refused)).toMatchObject({
      class: 'APIConnectionError',
      code: 'ECONNREFUSED',
      responseReceived: false,
    });
    const reset = Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' });
    expect(describeErrorCause(reset).responseReceived).toBe(false);
    expect(describeErrorCause(new APIUserAbortError('aborted')).responseReceived).toBeNull();
  });

  test('reads statusCode and response.status, and ignores bad values', () => {
    expect(describeErrorCause(Object.assign(new Error('x'), { statusCode: 502 })).httpStatus).toBe(
      502
    );
    expect(
      describeErrorCause(Object.assign(new Error('x'), { response: { status: 500 } })).httpStatus
    ).toBe(500);
    const bad = describeErrorCause(
      Object.assign(new Error('x'), { status: 42, code: 'has spaces; DROP' })
    );
    expect(bad).toEqual({ class: 'Error', message: 'x', responseReceived: null });
  });

  test('never runs getters on the thrown value', () => {
    const error = new Error('boom');
    let touched = false;
    Object.defineProperty(error, 'status', {
      get() {
        touched = true;
        return 500;
      },
    });
    expect(describeErrorCause(error)).toEqual({
      class: 'Error',
      message: 'boom',
      responseReceived: null,
    });
    expect(touched).toBe(false);
  });

  test('describes non-Error values without copying objects', () => {
    expect(describeErrorCause('plain failure with sk-ABCDEFGHIJKLMNOP')).toEqual({
      class: 'string',
      message: 'plain failure with [REDACTED]',
      responseReceived: null,
    });
    expect(describeErrorCause({ secret: 'x' })).toEqual({
      class: 'non_error',
      responseReceived: null,
    });
  });
});

describe('normalizeErrorCause', () => {
  test('re-sanitises supplied messages, uses the measured time and rejects bad input', () => {
    expect(
      normalizeErrorCause(
        {
          class: 'Error',
          message: 'token=abc\nsecond line',
          responseReceived: true,
          elapsedMs: 999,
        },
        5
      )
    ).toEqual({ class: 'Error', message: '[REDACTED]', responseReceived: true, elapsedMs: 5 });
    expect(normalizeErrorCause({ class: 'Error', extra: 1, responseReceived: null })).toEqual({
      class: 'unknown',
      responseReceived: null,
    });
    expect(normalizeErrorCause(undefined)).toEqual({ class: 'unknown', responseReceived: null });
  });
});
