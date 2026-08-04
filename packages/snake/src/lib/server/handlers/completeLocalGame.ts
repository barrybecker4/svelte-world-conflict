import type { SnakeState } from '$lib/game/entities/gameTypes';
import type { GameStorage } from '$lib/server/storage/GameStorage';
import type { GameRecord } from '$lib/server/storage/types';

export type CompleteLocalGameResult =
    | { kind: 'bad_request'; error: string }
    | { kind: 'not_found' }
    | { kind: 'ok'; status: 'COMPLETED'; saved: boolean };

export function validateCompleteLocalBody(
    gameState: SnakeState | undefined
): { ok: true; gameState: SnakeState } | { ok: false; error: string } {
    if (!gameState || gameState.phase !== 'finished') {
        return { ok: false, error: 'finished gameState required' };
    }
    return { ok: true, gameState };
}

/** Mutates `game` when transitioning ACTIVE local → COMPLETED. */
export function applyLocalGameCompletion(
    game: GameRecord,
    gameState: SnakeState
): CompleteLocalGameResult {
    if (game.status === 'COMPLETED') {
        return { kind: 'ok', status: 'COMPLETED', saved: false };
    }

    if (game.status !== 'ACTIVE' || game.playMode !== 'local') {
        return { kind: 'bad_request', error: 'Only local ACTIVE games can complete via this endpoint' };
    }

    game.status = 'COMPLETED';
    game.gameState = gameState;
    game.players = gameState.players;
    game.lastUpdateAt = Date.now();
    game.playMode = 'local';

    return { kind: 'ok', status: 'COMPLETED', saved: true };
}

export async function completeLocalGame(
    gameId: string,
    gameState: SnakeState | undefined,
    gameStorage: GameStorage
): Promise<CompleteLocalGameResult> {
    const validated = validateCompleteLocalBody(gameState);
    if (!validated.ok) {
        return { kind: 'bad_request', error: validated.error };
    }

    const game = await gameStorage.loadGame(gameId, { preferKv: true });
    if (!game) {
        return { kind: 'not_found' };
    }

    const applied = applyLocalGameCompletion(game, validated.gameState);
    if (applied.kind === 'ok' && applied.saved) {
        await gameStorage.saveGame(game);
    }
    return applied;
}
