import { test } from './fixtures/base-test';
import { defineWaitingRoomSyncTests } from 'e2e-shared/helpers/waitingRoomSync';
import { createWarfrontGameViaApi, joinWarfrontGame, navigateToGame } from './helpers/game-setup';

defineWaitingRoomSyncTests(
    {
        async createPendingMultiplayerGame(page, hostName) {
            return createWarfrontGameViaApi(page, hostName, 2);
        },
        async createTwoHumanAutoStartGame(page, hostName) {
            return createWarfrontGameViaApi(page, hostName, 1);
        },
        joinGame: joinWarfrontGame,
        navigateToGame
    },
    {
        hasLobby: true,
        lobbyJoinLabel: 'Join game',
        lobbyInitialOpenJoinButtons: 1,
        openSlotsRemainingAfterFirstJoin: 1,
        earlyStart: 'ais'
    }
);
