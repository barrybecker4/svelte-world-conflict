import type { PendingGameData, SnakeState } from '#lib/game/entities/gameTypes.js';
import type { SnakePlayMode } from '#lib/game/playMode.js';
import type { LoadGamePageResult } from '#lib/routes/game/loadGamePage.js';

export type AppliedGamePageState = {
    gameState: SnakeState | null;
    pendingGame: PendingGameData | null;
    playMode: SnakePlayMode;
    error: string | null;
};

export function applyLoadGameResult(result: LoadGamePageResult): AppliedGamePageState {
    if (result.kind === 'error') {
        return { gameState: null, pendingGame: null, playMode: 'room', error: result.error };
    }
    if (result.kind === 'pending') {
        return { gameState: null, pendingGame: result.pending, playMode: 'room', error: null };
    }
    return {
        gameState: result.gameState,
        pendingGame: null,
        playMode: result.playMode,
        error: null
    };
}
