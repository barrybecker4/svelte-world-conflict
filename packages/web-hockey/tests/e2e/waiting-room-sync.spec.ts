import { test } from './fixtures/base-test';
import { defineWaitingRoomSyncTests } from 'e2e-shared/helpers/waitingRoomSync';
import { createWebHockeyGameViaApi, joinWebHockeyGame, navigateToGame } from './helpers/game-setup';

defineWaitingRoomSyncTests(
    {
        async createPendingMultiplayerGame(page, hostName) {
            return createWebHockeyGameViaApi(page, hostName, 2);
        },
        async createTwoHumanAutoStartGame(page, hostName) {
            return createWebHockeyGameViaApi(page, hostName, 1);
        },
        joinGame: joinWebHockeyGame,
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
