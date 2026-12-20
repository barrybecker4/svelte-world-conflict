import { test } from './fixtures/base-test';
import { defineWaitingRoomSyncTests } from 'e2e-shared/helpers/waitingRoomSync';
import { createBabbleGame, joinBabbleGame, navigateToGame } from './helpers/game-setup';

defineWaitingRoomSyncTests(
    {
        async createPendingMultiplayerGame(page, hostName) {
            return createBabbleGame(page, hostName, { maxPlayers: 3, playMode: 'turn' });
        },
        async createTwoHumanAutoStartGame(page, hostName) {
            return createBabbleGame(page, hostName, { maxPlayers: 2, playMode: 'turn' });
        },
        joinGame: joinBabbleGame,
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
