/**
 * Provider response metadata: the returned `model` and response `id`, and an allowlisted set of
 * non-secret response headers (request IDs, processing time, rate-limit counts, server timing).
 *
 * Adapters return it only when a caller sets `GenerateOptions.responseMetadata`. Everything here
 * is an allowlist: a header is kept only when its name is listed below and never when the name
 * looks like authentication, a cookie or a key. Kept values are credential-redacted, stripped of
 * control characters and capped, so the result is safe to retain in evidence.
 */
import { redactCredentials } from '../redaction/credentials';

export interface ResponseMetadata {
  /** The provider-returned `model` field. */
  model?: string;
  /** The provider-returned response `id`, when the response had one. */
  id?: string;
  /** Allowlisted response headers, lower-case names, sorted, values redacted and capped. */
  headers: Record<string, string>;
}

/** Most headers kept per response. */
export const RESPONSE_METADATA_MAX_HEADERS = 16;
/** Longest kept header value, model or ID, in characters (longer values are cut). */
export const RESPONSE_METADATA_MAX_VALUE_CHARS = 128;
const MAX_NAME_CHARS = 64;

/** Exact names: request and trace IDs, processing time and model/version markers. */
const ALLOWED_HEADERS = new Set([
  'apim-request-id',
  'cf-ray',
  'openai-model',
  'openai-processing-ms',
  'openai-version',
  'request-id',
  'retry-after',
  'retry-after-ms',
  'server-timing',
  'x-amzn-requestid',
  'x-envoy-upstream-service-time',
  'x-model',
  'x-model-version',
  'x-ms-region',
  'x-processing-ms',
]);
/**
 * Name patterns: rate-limit counters and resets (`x-ratelimit-remaining-requests`,
 * `anthropic-ratelimit-tokens-remaining`), and `…request-id` / `…correlation-id` / `…trace-id`
 * style IDs (`x-request-id`, `x-goog-request-id`, `mistral-correlation-id`).
 */
const ALLOWED_HEADER_PATTERNS = [
  /^(?:x|anthropic)-ratelimit-[a-z0-9-]{1,48}$/,
  /^[a-z0-9-]{0,40}(?:request|correlation|trace|generation)-id$/,
];
/** Never kept, even when a pattern above matches. */
const DENIED_HEADER_NAME =
  /(?:auth|cookie|api-?key|secret|passw|credential|session|signature|organi[sz]ation|project|account|user|email)/;

/** Whether a (lower-case) response header name may be retained. */
export function isResponseMetadataHeader(name: string): boolean {
  return (
    name.length <= MAX_NAME_CHARS &&
    /^[a-z0-9-]+$/.test(name) &&
    !DENIED_HEADER_NAME.test(name) &&
    (ALLOWED_HEADERS.has(name) || ALLOWED_HEADER_PATTERNS.some((pattern) => pattern.test(name)))
  );
}

/** Printable, redacted, capped text; `undefined` when nothing printable remains. */
function cleanValue(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const printable = value
    .slice(0, 4096)
    // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are stripped.
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!printable) return undefined;
  const chars = Array.from(redactCredentials(printable).text);
  return chars.length > RESPONSE_METADATA_MAX_VALUE_CHARS
    ? `${chars.slice(0, RESPONSE_METADATA_MAX_VALUE_CHARS - 1).join('')}…`
    : chars.join('');
}

/** Read `[name, value]` pairs from a fetch `Headers`, a `Map` or a plain object, never throwing. */
function headerEntries(headers: unknown): [string, unknown][] {
  if (!headers || typeof headers !== 'object') return [];
  try {
    if (headers instanceof Headers || headers instanceof Map) {
      const entries: [string, unknown][] = [];
      headers.forEach((value: unknown, name: unknown) => {
        if (typeof name === 'string' && entries.length < 1000) entries.push([name, value]);
      });
      return entries;
    }
    const entries: [string, unknown][] = [];
    for (const name of Object.keys(headers).slice(0, 1000)) {
      const descriptor = Object.getOwnPropertyDescriptor(headers, name);
      if (descriptor && 'value' in descriptor) entries.push([name, descriptor.value]);
    }
    return entries;
  } catch {
    return [];
  }
}

/**
 * Keep the allowlisted headers of a provider response. Accepts a fetch `Headers`, a `Map` or a
 * plain object (the OpenAI SDK's `APIError.headers`); anything else yields `{}`.
 */
export function selectResponseMetadataHeaders(headers: unknown): Record<string, string> {
  const kept = new Map<string, string>();
  for (const [rawName, rawValue] of headerEntries(headers)) {
    const name = rawName.toLowerCase();
    if (kept.has(name) || !isResponseMetadataHeader(name)) continue;
    const value = cleanValue(rawValue);
    if (value) kept.set(name, value);
  }
  const names = [...kept.keys()].sort().slice(0, RESPONSE_METADATA_MAX_HEADERS);
  return Object.fromEntries(names.map((name) => [name, kept.get(name) as string]));
}

/**
 * Re-validate metadata from an adapter or custom target: unknown fields are dropped, headers are
 * filtered through the allowlist again, and the model, ID and values are redacted and capped.
 * Returns `undefined` for anything that is not an object.
 */
export function sanitizeResponseMetadata(value: unknown): ResponseMetadata | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const read = (key: string) => {
    try {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      return descriptor && 'value' in descriptor ? descriptor.value : undefined;
    } catch {
      return undefined;
    }
  };
  const model = cleanValue(read('model'));
  const id = cleanValue(read('id'));
  return {
    ...(model ? { model } : {}),
    ...(id ? { id } : {}),
    headers: selectResponseMetadataHeaders(read('headers')),
  };
}
