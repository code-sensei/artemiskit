/**
 * Opt-in workflow transcript evidence (`evidence.trace: transcript`).
 *
 * The default record keeps tool names, operation IDs and hashed call IDs only. With this opt-in it
 * also keeps the conversation in order: system and user messages, assistant text, tool call names
 * and arguments, and tool results. Call IDs are stored as the same SHA-256 hashes the events use,
 * so entries line up with `tool_requested`/`tool_completed` events. Provider round-trip data
 * (`extra_content`, such as Gemini thought signatures) is never kept.
 *
 * Bounds: the serialised text of all retained strings stays within `transcript_max_bytes`; the
 * entry and tool-call counts are capped so the record stays inside the record reader's limits.
 * Text that does not fit is cut and ends with the truncation marker; later messages are counted
 * in `omittedMessages`. Credential-shaped substrings are redacted before measuring.
 */
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { redactCredentials } from '../redaction/credentials';
import type { AgentTurnRequest } from './target';

export const WORKFLOW_TRANSCRIPT_DEFAULT_MAX_BYTES = 65_536;
export const WORKFLOW_TRANSCRIPT_MIN_MAX_BYTES = 1024;
/** Keeps a full record under the 1 MiB record-reader limit. */
export const WORKFLOW_TRANSCRIPT_MAX_MAX_BYTES = 524_288;
/** Appended to any text cut by the size cap. */
export const WORKFLOW_TRANSCRIPT_TRUNCATION_MARKER = '…[truncated]';
const MAX_MESSAGES = 400;
const MAX_TOOL_CALLS = 400;

const digest = z.string().regex(/^[a-f0-9]{64}$/);
const count = z.number().int().nonnegative().safe();
const text = z.string().max(WORKFLOW_TRANSCRIPT_MAX_MAX_BYTES);
const toolCall = z
  .object({
    callIdHash: digest,
    name: z.string().regex(/^[a-zA-Z_][a-zA-Z0-9_-]{0,63}$/),
    arguments: text,
  })
  .strict();
const message = z
  .object({
    role: z.enum(['system', 'user', 'assistant', 'tool']),
    content: text,
    toolCalls: z.array(toolCall).max(100).optional(),
    callIdHash: digest.optional(),
    truncated: z.literal(true).optional(),
  })
  .strict();
export const WorkflowTranscriptEvidenceSchema = z
  .object({
    schemaVersion: z.literal('1'),
    limitBytes: z
      .number()
      .int()
      .min(WORKFLOW_TRANSCRIPT_MIN_MAX_BYTES)
      .max(WORKFLOW_TRANSCRIPT_MAX_MAX_BYTES),
    bytes: count,
    truncated: z.boolean(),
    omittedMessages: count,
    redactions: count,
    messages: z.array(message).max(MAX_MESSAGES),
  })
  .strict();
export type WorkflowTranscriptEvidence = z.infer<typeof WorkflowTranscriptEvidenceSchema>;
type Entry = WorkflowTranscriptEvidence['messages'][number];

const hash = (value: string) => createHash('sha256').update(value).digest('hex');
/** Bytes a string occupies inside JSON, excluding its surrounding quotes. */
const jsonBytes = (value: string) => Buffer.byteLength(JSON.stringify(value)) - 2;

/** Longest prefix whose JSON-escaped size, plus the marker, fits within `budget` bytes. */
function cut(value: string, budget: number): string {
  const room = budget - jsonBytes(WORKFLOW_TRANSCRIPT_TRUNCATION_MARKER);
  if (room <= 0) return WORKFLOW_TRANSCRIPT_TRUNCATION_MARKER;
  let used = 0;
  let end = 0;
  for (const char of value) {
    const size = jsonBytes(char);
    if (used + size > room) break;
    used += size;
    end += char.length;
  }
  return `${value.slice(0, end)}${WORKFLOW_TRANSCRIPT_TRUNCATION_MARKER}`;
}

/** Build bounded, credential-redacted transcript evidence from the session's messages. */
export function buildWorkflowTranscriptEvidence(
  messages: AgentTurnRequest['messages'],
  limitBytes: number
): WorkflowTranscriptEvidence {
  const evidence: WorkflowTranscriptEvidence = {
    schemaVersion: '1',
    limitBytes,
    bytes: 0,
    truncated: false,
    omittedMessages: 0,
    redactions: 0,
    messages: [],
  };
  let toolCalls = 0;
  // Returns the retained text, or undefined once the budget is exhausted.
  const take = (raw: string, marks: { truncated?: true }): string | undefined => {
    if (evidence.truncated) return undefined;
    const redacted = redactCredentials(raw);
    evidence.redactions += redacted.redactions;
    const size = jsonBytes(redacted.text);
    if (evidence.bytes + size <= limitBytes) {
      evidence.bytes += size;
      return redacted.text;
    }
    const kept = cut(redacted.text, limitBytes - evidence.bytes);
    evidence.bytes += jsonBytes(kept);
    evidence.truncated = true;
    marks.truncated = true;
    return kept;
  };
  for (const [index, source] of messages.entries()) {
    const calls = source.tool_calls ?? [];
    if (
      evidence.truncated ||
      evidence.messages.length >= MAX_MESSAGES ||
      toolCalls + calls.length > MAX_TOOL_CALLS
    ) {
      evidence.truncated = true;
      evidence.omittedMessages = messages.length - index;
      break;
    }
    const marks: { truncated?: true } = {};
    const entry: Entry = { role: source.role, content: take(source.content, marks) ?? '' };
    if (source.role === 'tool' && source.toolCallId) entry.callIdHash = hash(source.toolCallId);
    if (calls.length) {
      entry.toolCalls = [];
      for (const call of calls) {
        const args = take(call.function.arguments, marks);
        if (args === undefined) break;
        entry.toolCalls.push({
          callIdHash: hash(call.id),
          name: call.function.name,
          arguments: args,
        });
        toolCalls++;
      }
    }
    if (marks.truncated) entry.truncated = true;
    evidence.messages.push(entry);
  }
  return evidence;
}
