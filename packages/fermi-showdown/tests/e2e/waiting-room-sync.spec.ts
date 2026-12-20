import { test } from './fixtures/base-test';
import { defineWaitingRoomSyncTests } from 'e2e-shared/helpers/waitingRoomSync';
import { createFermiGame, joinFermiGame, navigateToGame } from './helpers/game-setup';

defineWaitingRoomSyncTests(
    {
        async createPendingMultiplayerGame(page, hostName) {
            return createFermiGame(page, hostName, {
                maxPlayers: 3,
                difficulty: 'medium',
                totalRounds: 2
            });
        },
        async createTwoHumanAutoStartGame(page, hostName) {
            return createFermiGame(page, hostName, {
                maxPlayers: 2,
                difficulty: 'medium',
                totalRounds: 2
            });
        },
        joinGame: joinFermiGame,
        navigateToGame
    },
    {
        hasLobby: true,
        lobbyJoinLabel: 'Join game',
        lobbyInitialOpenJoinButtons: 1,
        openSlotsRemainingAfterFirstJoin: 1,
        earlyStart: 'none'
    }
);
