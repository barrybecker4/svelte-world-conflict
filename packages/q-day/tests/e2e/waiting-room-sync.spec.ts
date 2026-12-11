import { test } from './fixtures/base-test';
import { defineWaitingRoomSyncTests } from 'e2e-shared/helpers/waitingRoomSync';
import { createQDayGame, joinQDayGame, navigateToGame } from './helpers/game-setup';

defineWaitingRoomSyncTests(
    {
        async createPendingMultiplayerGame(page, hostName) {
            return createQDayGame(page, hostName, { maxPlayers: 3 });
        },
        async createTwoHumanAutoStartGame(page, hostName) {
            return createQDayGame(page, hostName);
        },
        joinGame: joinQDayGame,
        navigateToGame,
        async startFilledLobby(hostPage) {
            await hostPage.getByTestId('start-game-btn').click();
        }
    },
    { hasLobby: true, lobbyInitialOpenJoinButtons: 2, openSlotsRemainingAfterFirstJoin: 1 }
);
