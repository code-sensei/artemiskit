/**
 * Token usage normalisation for chat completion responses.
 */

import type { GenerateResult } from '@artemiskit/core';

interface CompletionUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
}

/**
 * Read a response's `usage` into ArtemisKit token counts.
 *
 * Usage is available only when all three counts are non-negative safe integers and the total is
 * their sum. Some OpenAI-compatible servers (Google's Gemini endpoint for thinking models) report
 * a total that also counts hidden reasoning tokens absent from `completion_tokens`. With
 * `totalIncludesHiddenReasoning`, a total above the sum is accepted and the difference is counted
 * as output, which is how those providers bill it. A total below the sum is never accepted.
 */
export function readCompletionUsage(
  usage: CompletionUsage | null | undefined,
  totalIncludesHiddenReasoning = false
): Pick<GenerateResult, 'tokens' | 'usageAvailable'> {
  const tokens = {
    prompt: usage?.prompt_tokens ?? 0,
    completion: usage?.completion_tokens ?? 0,
    total: usage?.total_tokens ?? 0,
  };
  // Check the raw fields: a missing count is a placeholder zero, not a measured one.
  if (
    usage == null ||
    ![usage.prompt_tokens, usage.completion_tokens, usage.total_tokens].every(
      (count) => Number.isSafeInteger(count) && count >= 0
    )
  ) {
    return { tokens, usageAvailable: false };
  }
  const sum = tokens.prompt + tokens.completion;
  if (tokens.total === sum) return { tokens, usageAvailable: true };
  if (totalIncludesHiddenReasoning && tokens.total > sum) {
    return {
      tokens: { ...tokens, completion: tokens.total - tokens.prompt },
      usageAvailable: true,
    };
  }
  return { tokens, usageAvailable: false };
}
