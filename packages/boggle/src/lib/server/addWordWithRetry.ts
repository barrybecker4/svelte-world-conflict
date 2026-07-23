import type { GameRecord } from '$lib/game/types';
import { isPlayingPhase } from '$lib/game/phases';
import { validateWordSubmission } from '$lib/game/pathValidation';
import { VersionConflictError, type GameStorage } from './GameStorage';

const DEFAULT_MAX_ATTEMPTS = 5;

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
    maxAttempts = DEFAULT_MAX_ATTEMPTS
): Promise<AddWordOutcome> {
    let lastConflict: VersionConflictError | null = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const game = await storage.loadGame(gameId);
        if (!game) {
            return { kind: 'error', status: 404, error: 'Game not found' };
        }
        if (!isPlayingPhase(game)) {
            return { kind: 'error', status: 400, error: 'Word entry is closed' };
        }
        if (Date.now() >= game.boggle.phaseEndsAt) {
            return { kind: 'error', status: 400, error: 'Time is up' };
        }

        const player = game.players.find(p => p.slotIndex === slot);
        if (!player?.name) {
            return { kind: 'error', status: 403, error: 'Invalid player slot' };
        }

        const key = String(slot);
        const existing = game.boggle.wordsBySlot[key] ?? [];
        const validation = validateWordSubmission(game.boggle.grid, rawWord);
        if (!validation.ok) {
            return { kind: 'rejected', reason: validation.reason };
        }

        if (existing.some(w => w.toUpperCase() === validation.word)) {
            return { kind: 'rejected', reason: 'Already submitted' };
        }

        const expectedLastUpdateAt = game.lastUpdateAt;
        game.boggle.wordsBySlot[key] = [...existing, validation.word];

        try {
            await storage.saveGame(game, expectedLastUpdateAt);
            return { kind: 'success', word: validation.word, game };
        } catch (e) {
            if (e instanceof VersionConflictError) {
                lastConflict = e;
                continue;
            }
            throw e;
        }
    }

    return {
        kind: 'error',
        status: 409,
        error: lastConflict?.message ?? 'Game was modified by another request. Please retry.'
    };
}
