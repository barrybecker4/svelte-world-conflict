import { expect, test } from './fixtures/base-test';
import { defineWaitingRoomSyncTests } from 'e2e-shared/helpers/waitingRoomSync';
import { createDepthsGame, joinDepthsGame, navigateToGame } from './helpers/game-setup';

defineWaitingRoomSyncTests(
    {
        async createPendingMultiplayerGame(page, hostName) {
            const { gameId } = await createDepthsGame(page, hostName, { maxPlayers: 3 });
            return { gameId };
        },
        async createTwoHumanAutoStartGame(page, hostName) {
            const { gameId } = await createDepthsGame(page, hostName, { withOpenSlot: true });
            return { gameId };
        },
        joinGame: joinDepthsGame,
        completeJoinSetup: async page => {
            const joinSubmit = page.getByRole('button', { name: 'Join game' });
            await expect(joinSubmit).toBeVisible({ timeout: 10000 });
            await joinSubmit.click();
        },
        navigateToGame
    },
    { hasLobby: false, testTimeoutMs: 180000, openSlotsRemainingAfterFirstJoin: 1, earlyStart: 'none' }
);
