import { expect, test } from './fixtures/base-test';
import { defineWaitingRoomSyncTests } from 'e2e-shared/helpers/waitingRoomSync';
import {
    createSingularityGame,
    joinSingularityGame,
    joinSingularityGameViaLobby,
    navigateToGame
} from './helpers/game-setup';

defineWaitingRoomSyncTests(
    {
        async createPendingMultiplayerGame(page, hostName) {
            return createSingularityGame(page, hostName, { openSlotCount: 2 });
        },
        async createTwoHumanAutoStartGame(page, hostName) {
            return createSingularityGame(page, hostName, { openSlotCount: 1 });
        },
        joinGame: joinSingularityGame,
        joinGameViaLobby: joinSingularityGameViaLobby,
        completeJoinSetup: async page => {
            const joinSubmit = page.getByRole('button', { name: 'Join Game' });
            await expect(joinSubmit).toBeVisible({ timeout: 10000 });
            await joinSubmit.click();
        },
        navigateToGame
    },
    {
        hasLobby: true,
        lobbyJoinLabel: 'Choose seat',
        lobbyInitialOpenJoinButtons: 1,
        openSlotsRemainingAfterFirstJoin: 1,
        earlyStart: 'ais'
    }
);
