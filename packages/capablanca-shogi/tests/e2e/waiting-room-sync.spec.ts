import { test } from './fixtures/base-test';
import { defineWaitingRoomSyncTests } from 'e2e-shared/helpers/waitingRoomSync';
import { createCapablancaGame, joinCapablancaGame, navigateToGame } from './helpers/game-setup';

defineWaitingRoomSyncTests(
    {
        async createPendingMultiplayerGame(page, hostName) {
            return createCapablancaGame(page, [{ kind: 'human', name: hostName }, { kind: 'open' }]);
        },
        async createTwoHumanAutoStartGame(page, hostName) {
            return createCapablancaGame(page, [{ kind: 'human', name: hostName }, { kind: 'open' }]);
        },
        joinGame: joinCapablancaGame,
        navigateToGame
    },
    { hasLobby: true, lobbyJoinLabel: 'Choose seat', lobbyInitialOpenJoinButtons: 1, earlyStart: 'none' }
);
