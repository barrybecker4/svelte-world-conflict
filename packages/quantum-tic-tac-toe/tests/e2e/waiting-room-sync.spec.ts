import { test } from './fixtures/base-test';
import { defineWaitingRoomSyncTests } from 'e2e-shared/helpers/waitingRoomSync';
import { createQuantumGame, joinQuantumGame, navigateToGame } from './helpers/game-setup';

defineWaitingRoomSyncTests(
    {
        async createPendingMultiplayerGame(page, hostName) {
            return createQuantumGame(page, [{ kind: 'human', name: hostName }, { kind: 'open' }]);
        },
        async createTwoHumanAutoStartGame(page, hostName) {
            return createQuantumGame(page, [{ kind: 'human', name: hostName }, { kind: 'open' }]);
        },
        joinGame: joinQuantumGame,
        navigateToGame
    },
    { hasLobby: true, lobbyJoinLabel: 'Choose seat', lobbyInitialOpenJoinButtons: 1, earlyStart: 'none' }
);
