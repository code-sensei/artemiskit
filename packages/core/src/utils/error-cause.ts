/**
 * Sanitised description of a failed model request, for retained evidence.
 *
 * Provider exceptions can carry credentials, request URLs with keys, organisation IDs or customer
 * text. A cause keeps only the error class, a short identifier code, the HTTP status, a short
 * credential-redacted first line of the message, and whether a response arrived.
 */
import { z } from 'zod';
import { redactCredentials } from '../redaction/credentials';
import { BUILTIN_PATTERNS, BUILTIN_REGEX_PATTERNS } from '../redaction/types';

/** Longest retained message, in characters. */
export const ERROR_CAUSE_MESSAGE_MAX_CHARS = 200;

export interface ErrorCause {
  /** Error class name (for example `RateLimitError`, `APIConnectionTimeoutError`). */
  class: string;
  /** Short provider or system code when the error has one (`rate_limit_exceeded`, `ECONNRESET`). */
  code?: string;
  /** HTTP status of the provider response, when one arrived. */
  httpStatus?: number;
  /** First line of the message, credential-redacted, at most 200 characters. */
  message?: string;
  /**
   * Whether any response arrived: `true` with an HTTP status, `false` for connection failures and
   * request timeouts that carry none, `null` when the error does not say (for example an abort).
   */
  responseReceived: boolean | null;
  /** Wall-clock time of the failed request, when the caller measured it. */
  elapsedMs?: number;
}

const className = /^[A-Za-z_$][A-Za-z0-9_$]{0,63}$/;
const shortCode = /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/;
const noResponseClass = /(?:Connection|Timeout|Network|Socket)/i;
const noResponseCode =
  /^(?:E(?:CONNRESET|CONNREFUSED|CONNABORTED|TIMEDOUT|NOTFOUND|AI_AGAIN|HOSTUNREACH|NETUNREACH|PIPE)|UND_ERR_[A-Z_]+|ConnectionRefused|ConnectionClosed|FailedToOpenSocket|Timeout)$/;

export const ErrorCauseSchema = z
  .object({
    class: z.string().regex(className),
    code: z.string().regex(shortCode).optional(),
    httpStatus: z.number().int().min(100).max(599).optional(),
    message: z
      .string()
      .max(ERROR_CAUSE_MESSAGE_MAX_CHARS * 4)
      .optional(),
    responseReceived: z.boolean().nullable(),
    elapsedMs: z.number().int().nonnegative().safe().optional(),
  })
  .strict();

/** Read an own data property without running getters or trusting prototypes. */
function own(value: unknown, key: string): unknown {
  if (!value || typeof value !== 'object') return undefined;
  try {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    return descriptor && 'value' in descriptor ? descriptor.value : undefined;
  } catch {
    return undefined;
  }
}

function status(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value >= 100 && value <= 599
    ? value
    : undefined;
}

function code(value: unknown): string | undefined {
  return typeof value === 'string' && shortCode.test(value) ? value : undefined;
}

function errorClass(error: unknown): string {
  if (!(error instanceof Error)) return typeof error === 'string' ? 'string' : 'non_error';
  try {
    const constructorName = Object.getPrototypeOf(error)?.constructor?.name;
    if (typeof constructorName === 'string' && className.test(constructorName))
      return constructorName;
  } catch {
    /* Fall through to the generic class. */
  }
  const name = own(error, 'name');
  return typeof name === 'string' && className.test(name) ? name : 'Error';
}

/** Keep scheme, host and port of URLs; drop credentials, paths, queries and fragments. */
function stripUrls(text: string): string {
  return text.replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s"'<>]+/gi, (url) => {
    try {
      const parsed = new URL(url);
      return `${parsed.protocol}//${parsed.host}/…`;
    } catch {
      return '[url]';
    }
  });
}

/**
 * Sanitise an error message for retained evidence: first line only, URLs reduced to their origin,
 * credentials, emails and organisation IDs redacted, whitespace collapsed, 200 characters at most.
 */
export function sanitizeErrorMessage(text: string): string {
  const firstLine = text.slice(0, 4096).split(/\r?\n/, 1)[0] ?? '';
  let value = stripUrls(firstLine);
  value = redactCredentials(value).text;
  value = value.replace(
    new RegExp(BUILTIN_REGEX_PATTERNS[BUILTIN_PATTERNS.EMAIL].source, 'g'),
    '[REDACTED]'
  );
  value = value.replace(/\b(?:org|proj|user|acct)[-_][A-Za-z0-9]{8,}\b/g, '[REDACTED]');
  value = value.replace(/\s+/g, ' ').trim();
  const chars = Array.from(value);
  return chars.length > ERROR_CAUSE_MESSAGE_MAX_CHARS
    ? `${chars.slice(0, ERROR_CAUSE_MESSAGE_MAX_CHARS - 1).join('')}…`
    : value;
}

/**
 * Describe a thrown value as a sanitised cause. Reads only own data properties (`status`,
 * `statusCode`, `response.status`, `code`, `cause.code`), so hostile getters cannot run.
 */
export function describeErrorCause(
  error: unknown,
  options: { elapsedMs?: number } = {}
): ErrorCause {
  const httpStatus =
    status(own(error, 'status')) ??
    status(own(error, 'statusCode')) ??
    status(own(own(error, 'response'), 'status'));
  const errorCode = code(own(error, 'code')) ?? code(own(own(error, 'cause'), 'code'));
  const cls = errorClass(error);
  const rawMessage =
    typeof error === 'string'
      ? error
      : error instanceof Error && typeof own(error, 'message') === 'string'
        ? (own(error, 'message') as string)
        : undefined;
  const message = rawMessage === undefined ? undefined : sanitizeErrorMessage(rawMessage);
  const responseReceived =
    httpStatus !== undefined
      ? true
      : /Abort/i.test(cls)
        ? null
        : noResponseClass.test(cls) || (errorCode !== undefined && noResponseCode.test(errorCode))
          ? false
          : null;
  const elapsedMs =
    options.elapsedMs !== undefined && Number.isFinite(options.elapsedMs)
      ? Math.max(0, Math.round(options.elapsedMs))
      : undefined;
  return {
    class: cls,
    ...(errorCode !== undefined ? { code: errorCode } : {}),
    ...(httpStatus !== undefined ? { httpStatus } : {}),
    ...(message ? { message } : {}),
    responseReceived,
    ...(elapsedMs !== undefined ? { elapsedMs } : {}),
  };
}

/**
 * Re-validate a cause supplied by a custom target: unknown or malformed input becomes an
 * `unknown` cause, and a supplied message is sanitised again.
 */
export function normalizeErrorCause(value: unknown, elapsedMs?: number): ErrorCause {
  const parsed = ErrorCauseSchema.safeParse(value);
  const message =
    parsed.success && parsed.data.message ? sanitizeErrorMessage(parsed.data.message) : '';
  // A target-reported elapsedMs is ignored: the caller's own measurement is authoritative.
  const base: ErrorCause = parsed.success
    ? {
        class: parsed.data.class,
        ...(parsed.data.code !== undefined ? { code: parsed.data.code } : {}),
        ...(parsed.data.httpStatus !== undefined ? { httpStatus: parsed.data.httpStatus } : {}),
        ...(message ? { message } : {}),
        responseReceived: parsed.data.responseReceived,
      }
    : { class: 'unknown', responseReceived: null };
  return elapsedMs !== undefined && Number.isFinite(elapsedMs)
    ? { ...base, elapsedMs: Math.max(0, Math.round(elapsedMs)) }
    : base;
}
