/**
 * AI difficulty allowlist + registered-only perk helpers.
 */

import type { AiDifficulty } from '#lib/game/entities/gameTypes.js';

export const PUBLIC_AI_DIFFICULTIES: AiDifficulty[] = ['easy', 'medium', 'hard'];
/** Registered platform accounts unlock Expert AI. Guests keep easy/medium/hard. */
export const REGISTERED_AI_DIFFICULTIES: AiDifficulty[] = ['expert'];
export const ALL_AI_DIFFICULTIES: AiDifficulty[] = [...PUBLIC_AI_DIFFICULTIES, ...REGISTERED_AI_DIFFICULTIES];

export function isAiDifficulty(value: unknown): value is AiDifficulty {
    return typeof value === 'string' && (ALL_AI_DIFFICULTIES as string[]).includes(value);
}

export function isRegisteredOnlyDifficulty(difficulty: AiDifficulty): boolean {
    return (REGISTERED_AI_DIFFICULTIES as string[]).includes(difficulty);
}

export function normalizeAiDifficulty(value: unknown, fallback: AiDifficulty = 'easy'): AiDifficulty {
    return isAiDifficulty(value) ? value : fallback;
}
