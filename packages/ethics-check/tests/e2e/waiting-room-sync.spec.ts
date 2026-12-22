import { test } from './fixtures/base-test';
import { defineWaitingRoomSyncTests } from 'e2e-shared/helpers/waitingRoomSync';
import { createEthicsCheckGame, joinEthicsCheckGame, navigateToGame } from './helpers/game-setup';

defineWaitingRoomSyncTests(
    {
        async createPendingMultiplayerGame(page, hostName) {
            return createEthicsCheckGame(page, hostName, { maxPlayers: 4 });
        },
        async createTwoHumanAutoStartGame(page, hostName) {
            // Two-seat room auto-starts when both humans join (MIN_PLAYERS is 2).
            return createEthicsCheckGame(page, hostName, { maxPlayers: 2 });
        },
        joinGame: joinEthicsCheckGame,
        navigateToGame
    },
    {
        hasLobby: true,
        lobbyJoinLabel: 'Join game',
        lobbyInitialOpenJoinButtons: 1,
        openSlotsRemainingAfterFirstJoin: 2,
        earlyStart: 'current'
    }
);
