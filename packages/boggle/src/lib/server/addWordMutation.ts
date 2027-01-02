import type { GameRecord } from '#lib/game/types.js';
import { isPlayingPhase } from '#lib/game/phases.js';
import { validateWordSubmission } from '#lib/game/pathValidation.js';
import {
    mutateGameRecordWithRetry,
    withPendingGameSaveLock,
    type MutateApplyResult,
    type MutateGameRecordOutcome,
    type MutateGameRecordStorage
} from 'multiplayer-framework/shared';

/** Party games submit many words at once; give OCC more room than the shared default. */
export const ADD_WORD_MAX_ATTEMPTS = 12;
/** Small pause so concurrent writers do not stampede the same version again. */
export const ADD_WORD_CONFLICT_RETRY_DELAY_MS = 40;

/** In-memory add-word apply for OCC mutate (no I/O). */
export function applyAddWordMutation(
    game: GameRecord,
    slot: number,
    rawWord: string,
    now: number
): MutateApplyResult<string> {
    if (!isPlayingPhase(game)) {
        return { ok: false, status: 400, error: 'Word entry is closed' };
    }
    if (now >= game.boggle.phaseEndsAt) {
        return { ok: false, status: 400, error: 'Time is up' };
    }

    const player = game.players.find(p => p.slotIndex === slot);
    if (!player?.name) {
        return { ok: false, status: 403, error: 'Invalid player slot' };
    }

    const key = String(slot);
    const existing = game.boggle.wordsBySlot[key] ?? [];
    const validation = validateWordSubmission(game.boggle.grid, rawWord);
    if (!validation.ok) {
        return { ok: false, reason: validation.reason };
    }

    if (existing.some(w => w.toUpperCase() === validation.word)) {
        return { ok: false, reason: 'Already submitted' };
    }

    game.boggle.wordsBySlot[key] = [...existing, validation.word];
    return { ok: true, data: validation.word };
}

/**
 * Append one word with isolate-local serialization + OCC retries.
 * Same-isolate concurrent add-word requests queue; cross-isolate races still retry with backoff.
 */
export function mutateAddWord(
    storage: MutateGameRecordStorage<GameRecord>,
    gameId: string,
    slot: number,
    rawWord: string
): Promise<MutateGameRecordOutcome<GameRecord, string>> {
    return withPendingGameSaveLock(gameId, () =>
        mutateGameRecordWithRetry<GameRecord, string>({
            storage,
            gameId,
            maxAttempts: ADD_WORD_MAX_ATTEMPTS,
            conflictRetryDelayMs: ADD_WORD_CONFLICT_RETRY_DELAY_MS,
            apply: (game, now) => applyAddWordMutation(game, slot, rawWord, now)
        })
    );
}
