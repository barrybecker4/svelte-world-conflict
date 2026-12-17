/**
 * Dual-channel notify for lobby roster changes (join, leave, disconnect while PENDING).
 *
 * Always pushes to the in-game waiting room channel (`gameId`) and the open-games
 * lobby channel (`lobby-{gameIdentifier}`). See ADR 0011.
 *
 * Lobby list updates are sent first so open-games viewers drop or refresh a row
 * before waiting-room posts (which may retry and delay).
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
        await lobbyNotifier.lobbyGameRemoved(gameId);
        await gameNotifier.gameStarted(gameId, gameState);
        await gameNotifier.gameUpdate(gameId, gameState);
        return;
    }

    await lobbyNotifier.lobbyGameUpdated(gameState);
    await gameNotifier.gameUpdate(gameId, gameState);
}
