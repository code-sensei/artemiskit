import { redactText } from './redactor';
import { BUILTIN_PATTERNS, BUILTIN_REGEX_PATTERNS } from './types';

/**
 * Credential shapes only: bearer/basic auth values, credential-bearing headers, provider key
 * formats (OpenAI/Anthropic `sk-…`, Google `AIza…`, GitHub tokens), JWTs, AWS access keys and
 * `secret=`/`token:` style assignments. PII patterns (phone, SSN, card) are deliberately absent so
 * synthetic identifiers and numbers in retained evidence stay readable.
 */
const CREDENTIAL_PATTERNS: RegExp[] = [
  /\b(?:Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{4,}/gi,
  /\b(?:authorization|proxy-authorization|x-api-key|api-key|x-goog-api-key|anthropic-api-key)\s*[:=]\s*\S+/gi,
  /\b(?:sk|rk|pk)-[A-Za-z0-9_*-]{8,}/g,
  /\bAIza[0-9A-Za-z_-]{20,}/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/g,
  BUILTIN_REGEX_PATTERNS[BUILTIN_PATTERNS.JWT],
  BUILTIN_REGEX_PATTERNS[BUILTIN_PATTERNS.AWS_KEY],
  BUILTIN_REGEX_PATTERNS[BUILTIN_PATTERNS.SECRETS],
];

/** Replace credential-shaped substrings with `[REDACTED]`; returns the text and match count. */
export function redactCredentials(text: string): { text: string; redactions: number } {
  const result = redactText(text, CREDENTIAL_PATTERNS);
  return { text: result.text, redactions: result.redactionCount };
}
