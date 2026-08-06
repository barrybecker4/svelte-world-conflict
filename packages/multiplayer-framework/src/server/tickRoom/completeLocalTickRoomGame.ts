import type { TickRoomPlayMode } from '../../shared/tickRoom/playMode';

export type LocalTickRoomGameState = {
    phase: string;
    players: unknown[];
};

export type LocalTickRoomGameRecord<TState extends LocalTickRoomGameState = LocalTickRoomGameState> =
    {
        status: 'PENDING' | 'ACTIVE' | 'COMPLETED';
        playMode?: TickRoomPlayMode;
        gameState?: TState | null;
        players: unknown[];
        lastUpdateAt: number;
    };

export type CompleteLocalTickRoomResult =
    | { kind: 'bad_request'; error: string }
    | { kind: 'not_found' }
    | { kind: 'ok'; status: 'COMPLETED'; saved: boolean };

export type LocalTickRoomGameStorage<TRecord extends LocalTickRoomGameRecord> = {
    loadGame(gameId: string, options?: { preferKv?: boolean }): Promise<TRecord | null>;
    saveGame(game: TRecord): Promise<void>;
};

export function validateCompleteLocalTickRoomBody<TState extends LocalTickRoomGameState>(
    gameState: TState | undefined
): { ok: true; gameState: TState } | { ok: false; error: string } {
    if (!gameState || gameState.phase !== 'finished') {
        return { ok: false, error: 'finished gameState required' };
    }
    return { ok: true, gameState };
}

/** Mutates `game` when transitioning ACTIVE local → COMPLETED. */
export function applyLocalTickRoomCompletion<
    TState extends LocalTickRoomGameState,
    TRecord extends LocalTickRoomGameRecord<TState>
>(game: TRecord, gameState: TState): CompleteLocalTickRoomResult {
    if (game.status === 'COMPLETED') {
        return { kind: 'ok', status: 'COMPLETED', saved: false };
    }

    if (game.status !== 'ACTIVE' || game.playMode !== 'local') {
        return {
            kind: 'bad_request',
            error: 'Only local ACTIVE games can complete via this endpoint'
        };
    }

    game.status = 'COMPLETED';
    game.gameState = gameState;
    game.players = gameState.players;
    game.lastUpdateAt = Date.now();
    game.playMode = 'local';

    return { kind: 'ok', status: 'COMPLETED', saved: true };
}

export async function completeLocalTickRoomGame<
    TState extends LocalTickRoomGameState,
    TRecord extends LocalTickRoomGameRecord<TState>
>(
    gameId: string,
    gameState: TState | undefined,
    gameStorage: LocalTickRoomGameStorage<TRecord>
): Promise<CompleteLocalTickRoomResult> {
    const validated = validateCompleteLocalTickRoomBody(gameState);
    if (!validated.ok) {
        return { kind: 'bad_request', error: validated.error };
    }

    const game = await gameStorage.loadGame(gameId, { preferKv: true });
    if (!game) {
        return { kind: 'not_found' };
    }

    const applied = applyLocalTickRoomCompletion(game, validated.gameState);
    if (applied.kind === 'ok' && applied.saved) {
        await gameStorage.saveGame(game);
    }
    return applied;
}
