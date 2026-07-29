import type { PendingGameData, WarfrontState } from '$lib/game/entities/gameTypes';
import type { LoadGamePageResult } from '$lib/routes/game/loadGamePage';

export type AppliedGamePageState = {
    gameState: WarfrontState | null;
    pendingGame: PendingGameData | null;
    error: string | null;
};

export function applyLoadGameResult(result: LoadGamePageResult): AppliedGamePageState {
    if (result.kind === 'error') {
        return { gameState: null, pendingGame: null, error: result.error };
    }
    if (result.kind === 'pending') {
        return { gameState: null, pendingGame: result.pending, error: null };
    }
    return { gameState: result.gameState, pendingGame: null, error: null };
}
