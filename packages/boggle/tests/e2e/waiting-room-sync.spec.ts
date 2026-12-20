import { test } from './fixtures/base-test';
import { defineWaitingRoomSyncTests } from 'e2e-shared/helpers/waitingRoomSync';
import { createBoggleGame, joinBoggleGame, navigateToGame } from './helpers/game-setup';

defineWaitingRoomSyncTests(
    {
        async createPendingMultiplayerGame(page, hostName) {
            return createBoggleGame(page, hostName, { maxPlayers: 3, roundDurationMinutes: 2 });
        },
        async createTwoHumanAutoStartGame(page, hostName) {
            return createBoggleGame(page, hostName, { maxPlayers: 2, roundDurationMinutes: 2 });
        },
        joinGame: joinBoggleGame,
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
