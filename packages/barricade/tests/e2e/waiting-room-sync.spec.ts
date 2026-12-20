import { defineWaitingRoomSyncTests } from 'e2e-shared/helpers/waitingRoomSync';
import { createBarricadeGame, joinBarricadeGame, navigateToGame } from './helpers/game-setup';

defineWaitingRoomSyncTests(
    {
        async createPendingMultiplayerGame(page, hostName) {
            return createBarricadeGame(page, [{ kind: 'human', name: hostName }, { kind: 'open' }]);
        },
        async createTwoHumanAutoStartGame(page, hostName) {
            return createBarricadeGame(page, [{ kind: 'human', name: hostName }, { kind: 'open' }]);
        },
        joinGame: joinBarricadeGame,
        navigateToGame
    },
    {
        hasLobby: true,
        lobbyJoinLabel: 'Choose seat',
        lobbyInitialOpenJoinButtons: 1,
        earlyStart: 'none'
    }
);
