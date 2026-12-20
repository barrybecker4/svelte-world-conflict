import { test } from './fixtures/base-test';
import { defineWaitingRoomSyncTests } from 'e2e-shared/helpers/waitingRoomSync';
import { createTankBattleGameViaApi, joinTankBattleGame, navigateToGame } from './helpers/game-setup';

defineWaitingRoomSyncTests(
    {
        async createPendingMultiplayerGame(page, hostName) {
            return createTankBattleGameViaApi(page, hostName, 2);
        },
        async createTwoHumanAutoStartGame(page, hostName) {
            return createTankBattleGameViaApi(page, hostName, 1);
        },
        joinGame: joinTankBattleGame,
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
