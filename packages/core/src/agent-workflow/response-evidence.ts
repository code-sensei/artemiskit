/**
 * Opt-in provider response metadata evidence (`evidence.response_metadata: true`).
 *
 * One entry per target model request, in order (`model-1`, `model-2`, …): whether it completed,
 * whether the target reported provider metadata, the provider-returned model (as an identity:
 * SHA-256 plus a display value unless it looks credential-shaped), the response ID, and the
 * allowlisted non-secret response headers (see `isResponseMetadataHeader`). Entries stop once
 * their serialised size would pass `limitBytes`; later requests are counted in
 * `omittedRequests`. `responseModels` lists every distinct returned model, omitted entries
 * included, in first-seen order.
 */
import { createHash } from 'node:crypto';
import { z } from 'zod';
import {
  RESPONSE_METADATA_MAX_HEADERS,
  isResponseMetadataHeader,
} from '../adapters/response-metadata';

/** Serialised size cap of `requests`, keeping a full record under the record-reader limit. */
export const WORKFLOW_RESPONSE_METADATA_MAX_BYTES = 131_072;

const count = z.number().int().nonnegative().safe();
const digest = z.string().regex(/^[a-f0-9]{64}$/);
/** Metadata strings are at most 128 characters; UTF-16 length can be twice that. */
const value = z.string().min(1).max(256);
export const WorkflowResponseModelSchema = z
  .object({ sha256: digest, display: z.string().max(128).optional() })
  .strict();
export type WorkflowResponseModel = z.infer<typeof WorkflowResponseModelSchema>;
const entrySchema = z
  .object({
    operationId: z.string().regex(/^model-[1-9][0-9]{0,3}$/),
    /** `completed`: the target returned a completed turn; `failed`: anything else. */
    outcome: z.enum(['completed', 'failed']),
    /** Whether the target reported provider metadata (false: unsupported or no response). */
    reported: z.boolean(),
    model: WorkflowResponseModelSchema.optional(),
    id: value.optional(),
    headers: z
      .record(value)
      .refine(
        (headers) =>
          Object.keys(headers).length <= RESPONSE_METADATA_MAX_HEADERS &&
          Object.keys(headers).every(isResponseMetadataHeader),
        'Unexpected response header'
      ),
  })
  .strict();
export type WorkflowResponseEntry = z.infer<typeof entrySchema>;
export const WorkflowResponseMetadataEvidenceSchema = z
  .object({
    schemaVersion: z.literal('1'),
    limitBytes: z.literal(WORKFLOW_RESPONSE_METADATA_MAX_BYTES),
    bytes: count,
    requests: z.array(entrySchema).max(1000),
    omittedRequests: count,
  })
  .strict();
export type WorkflowResponseMetadataEvidence = z.infer<
  typeof WorkflowResponseMetadataEvidenceSchema
>;
export const WorkflowResponseModelsSchema = z.array(WorkflowResponseModelSchema).max(1000);

const EMPTY_ARRAY_BYTES = 2;

export function emptyWorkflowResponseEvidence(): WorkflowResponseMetadataEvidence {
  return {
    schemaVersion: '1',
    limitBytes: WORKFLOW_RESPONSE_METADATA_MAX_BYTES,
    bytes: EMPTY_ARRAY_BYTES,
    requests: [],
    omittedRequests: 0,
  };
}

/**
 * Append the next request's entry (mutates both arguments). Once one entry no longer fits, every
 * later one is omitted too, so retained entries always start at `model-1` without gaps.
 */
export function appendWorkflowResponse(
  evidence: WorkflowResponseMetadataEvidence,
  models: WorkflowResponseModel[],
  entry: WorkflowResponseEntry
): void {
  if (entry.model && !models.some((model) => model.sha256 === entry.model?.sha256))
    models.push(structuredClone(entry.model));
  const added = Buffer.byteLength(JSON.stringify(entry)) + (evidence.requests.length ? 1 : 0);
  if (evidence.omittedRequests || evidence.bytes + added > evidence.limitBytes) {
    evidence.omittedRequests++;
    return;
  }
  evidence.requests.push(structuredClone(entry));
  evidence.bytes += added;
}

function validModel(model: WorkflowResponseModel): boolean {
  return (
    model.display === undefined ||
    createHash('sha256').update(model.display).digest('hex') === model.sha256
  );
}

/** Saved evidence must cover exactly the record's model requests and agree with its models. */
export function validWorkflowResponseEvidence(
  evidence: WorkflowResponseMetadataEvidence,
  models: WorkflowResponseModel[],
  modelRequests: number
): boolean {
  const { requests } = evidence;
  if (
    requests.length + evidence.omittedRequests !== modelRequests ||
    evidence.bytes !== Buffer.byteLength(JSON.stringify(requests)) ||
    evidence.bytes > evidence.limitBytes ||
    models.length > modelRequests ||
    new Set(models.map((model) => model.sha256)).size !== models.length ||
    !models.every(validModel)
  )
    return false;
  const known = new Set(models.map((model) => model.sha256));
  const seen = new Set<string>();
  for (const [index, entry] of requests.entries()) {
    if (
      entry.operationId !== `model-${index + 1}` ||
      (entry.outcome === 'completed' && !entry.model) ||
      (!entry.reported &&
        (entry.id !== undefined ||
          Object.keys(entry.headers).length > 0 ||
          (entry.outcome === 'failed' && entry.model !== undefined))) ||
      (entry.model && (!validModel(entry.model) || !known.has(entry.model.sha256)))
    )
      return false;
    if (entry.model) seen.add(entry.model.sha256);
  }
  return evidence.omittedRequests > 0 || seen.size === known.size;
}
