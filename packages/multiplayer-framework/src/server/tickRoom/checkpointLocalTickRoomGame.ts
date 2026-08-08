import type {
    LocalTickRoomGameRecord,
    LocalTickRoomGameState,
    LocalTickRoomGameStorage
} from './completeLocalTickRoomGame';

export type CheckpointLocalTickRoomResult =
    | { kind: 'bad_request'; error: string }
    | { kind: 'not_found' }
    | { kind: 'ok'; status: 'ACTIVE' | 'COMPLETED'; saved: boolean };

export function validateCheckpointLocalTickRoomBody<TState extends LocalTickRoomGameState>(
    gameState: TState | undefined
): { ok: true; gameState: TState } | { ok: false; error: string } {
    if (!gameState || typeof gameState.phase !== 'string') {
        return { ok: false, error: 'active gameState required' };
    }
    if (gameState.phase === 'finished') {
        return { ok: false, error: 'Use complete for finished games' };
    }
    return { ok: true, gameState };
}

/** Mutates `game` when checkpointing an ACTIVE local match mid-play. */
export function applyLocalTickRoomCheckpoint<
    TState extends LocalTickRoomGameState,
    TRecord extends LocalTickRoomGameRecord<TState>
>(game: TRecord, gameState: TState): CheckpointLocalTickRoomResult {
    if (game.status === 'COMPLETED') {
        return { kind: 'ok', status: 'COMPLETED', saved: false };
    }

    if (game.status !== 'ACTIVE' || game.playMode !== 'local') {
        return {
            kind: 'bad_request',
            error: 'Only local ACTIVE games can checkpoint via this endpoint'
        };
    }

    game.gameState = gameState;
    game.players = gameState.players;
    game.lastUpdateAt = Date.now();
    game.playMode = 'local';

    return { kind: 'ok', status: 'ACTIVE', saved: true };
}

export async function checkpointLocalTickRoomGame<
    TState extends LocalTickRoomGameState,
    TRecord extends LocalTickRoomGameRecord<TState>
>(
    gameId: string,
    gameState: TState | undefined,
    gameStorage: LocalTickRoomGameStorage<TRecord>
): Promise<CheckpointLocalTickRoomResult> {
    const validated = validateCheckpointLocalTickRoomBody(gameState);
    if (!validated.ok) {
        return { kind: 'bad_request', error: validated.error };
    }

    const game = await gameStorage.loadGame(gameId, { preferKv: true });
    if (!game) {
        return { kind: 'not_found' };
    }

    const applied = applyLocalTickRoomCheckpoint(game, validated.gameState);
    if (applied.kind === 'ok' && applied.saved) {
        await gameStorage.saveGame(game);
    }
    return applied;
}
