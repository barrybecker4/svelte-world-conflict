import { test } from './fixtures/base-test';
import { defineWaitingRoomSyncTests } from 'e2e-shared/helpers/waitingRoomSync';
import { createMatchwiseGame, joinMatchwiseGame, navigateToGame } from './helpers/game-setup';

defineWaitingRoomSyncTests(
    {
        async createPendingMultiplayerGame(page, hostName) {
            return createMatchwiseGame(page, hostName, { maxPlayers: 3 });
        },
        async createTwoHumanAutoStartGame(page, hostName) {
            return createMatchwiseGame(page, hostName, { maxPlayers: 2 });
        },
        joinGame: joinMatchwiseGame,
        navigateToGame
    },
    {
        hasLobby: true,
        lobbyJoinLabel: 'Join game',
        lobbyInitialOpenJoinButtons: 1,
        openSlotsRemainingAfterFirstJoin: 1,
        earlyStart: 'current'
    }
);
