/**
 * Dual-channel notify for lobby roster changes (join, leave, disconnect while PENDING).
 *
 * Always pushes to the in-game waiting room channel (`gameId`) and the open-games
 * lobby channel (`lobby-{gameIdentifier}`). See ADR 0011.
 */

import type { GameNotifier } from './gameNotifier';
import type { LobbyNotifier } from './lobbyNotifier';

export interface NotifyLobbyRosterChangeOptions<TGameState = unknown> {
    gameId: string;
    gameState: TGameState;
    started: boolean;
    gameNotifier: Pick<GameNotifier<TGameState>, 'gameUpdate' | 'gameStarted'>;
    lobbyNotifier: Pick<LobbyNotifier, 'lobbyGameUpdated' | 'lobbyGameRemoved'>;
}

export async function notifyLobbyRosterChange<TGameState>(
    options: NotifyLobbyRosterChangeOptions<TGameState>
): Promise<void> {
    const { gameId, gameState, started, gameNotifier, lobbyNotifier } = options;

    if (started) {
        await gameNotifier.gameStarted(gameId, gameState);
        await gameNotifier.gameUpdate(gameId, gameState);
        await lobbyNotifier.lobbyGameRemoved(gameId);
        return;
    }

    await gameNotifier.gameUpdate(gameId, gameState);
    await lobbyNotifier.lobbyGameUpdated(gameState);
}
