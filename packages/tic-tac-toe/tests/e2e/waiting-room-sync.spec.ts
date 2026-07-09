import { test } from './fixtures/base-test';
import { defineWaitingRoomSyncTests } from 'e2e-shared/helpers/waitingRoomSync';
import { createTttGame, joinTttGame, navigateToGame } from './helpers/game-setup';

defineWaitingRoomSyncTests(
    {
        async createPendingMultiplayerGame(page, hostName) {
            return createTttGame(page, hostName, { maxPlayers: 3 });
        },
        async createTwoHumanAutoStartGame(page, hostName) {
            return createTttGame(page, hostName);
        },
        joinGame: joinTttGame,
        navigateToGame
    },
    { hasLobby: true, lobbyInitialOpenJoinButtons: 2, openSlotsRemainingAfterFirstJoin: 1 }
);
