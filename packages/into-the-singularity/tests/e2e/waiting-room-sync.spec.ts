import { test } from './fixtures/base-test';
import { defineWaitingRoomSyncTests } from 'e2e-shared/helpers/waitingRoomSync';
import { createSingularityGame, joinSingularityGame, navigateToGame } from './helpers/game-setup';

defineWaitingRoomSyncTests(
    {
        async createPendingMultiplayerGame(page, hostName) {
            return createSingularityGame(page, hostName, { openSlotCount: 2 });
        },
        async createTwoHumanAutoStartGame(page, hostName) {
            return createSingularityGame(page, hostName, { openSlotCount: 1 });
        },
        joinGame: joinSingularityGame,
        navigateToGame
    },
    { hasLobby: true, lobbyInitialOpenJoinButtons: 2 }
);
