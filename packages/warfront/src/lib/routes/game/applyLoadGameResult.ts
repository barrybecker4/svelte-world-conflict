import type { PendingGameData, WarfrontState } from '#lib/game/entities/gameTypes.js';
import type { WarfrontPlayMode } from '#lib/game/playMode.js';
import type { LoadGamePageResult } from '#lib/routes/game/loadGamePage.js';

export type AppliedGamePageState = {
    gameState: WarfrontState | null;
    pendingGame: PendingGameData | null;
    playMode: WarfrontPlayMode;
    rematchGameId: string | undefined;
    error: string | null;
};

export function applyLoadGameResult(result: LoadGamePageResult): AppliedGamePageState {
    if (result.kind === 'error') {
        return {
            gameState: null,
            pendingGame: null,
            playMode: 'room',
            rematchGameId: undefined,
            error: result.error
        };
    }
    if (result.kind === 'pending') {
        return {
            gameState: null,
            pendingGame: result.pending,
            playMode: 'room',
            rematchGameId: undefined,
            error: null
        };
    }
    return {
        gameState: result.gameState,
        pendingGame: null,
        playMode: result.playMode,
        rematchGameId: result.rematchGameId,
        error: null
    };
}
