import { mutateGameRecordWithRetry } from 'multiplayer-framework/shared';
import type { GameRecord } from '$lib/game/types';
import { isPlayingPhase } from '$lib/game/phases';
import { validateWordSubmission } from '$lib/game/pathValidation';
import type { GameStorage } from './GameStorage';

export type AddWordOutcome =
    | { kind: 'success'; word: string; game: GameRecord }
    | { kind: 'rejected'; reason: string }
    | { kind: 'error'; status: number; error: string };

/**
 * Append a word with optimistic-concurrency retries so simultaneous submits
 * from other players (or phase auto-saves) do not surface as 409 to the client.
 */
export async function addWordWithRetry(
    storage: Pick<GameStorage, 'loadGame' | 'saveGame'>,
    gameId: string,
    slot: number,
    rawWord: string,
    maxAttempts = 5
): Promise<AddWordOutcome> {
    const outcome = await mutateGameRecordWithRetry<GameRecord, string>({
        storage,
        gameId,
        maxAttempts,
        apply: game => {
            if (!isPlayingPhase(game)) {
                return { ok: false, status: 400, error: 'Word entry is closed' };
            }
            if (Date.now() >= game.boggle.phaseEndsAt) {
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
    });

    if (outcome.kind === 'success') {
        return { kind: 'success', word: outcome.data, game: outcome.game };
    }
    if (outcome.kind === 'rejected') {
        return { kind: 'rejected', reason: outcome.reason };
    }
    return { kind: 'error', status: outcome.status, error: outcome.error };
}
