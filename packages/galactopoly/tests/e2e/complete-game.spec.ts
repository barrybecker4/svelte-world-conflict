/**
 * Complete game e2e test for Galactopoly.
 * Uses randomPropertyDistribution: true so all properties are distributed at game start,
 * skipping the usual initial phase of landing on and buying properties.
 */

import { test, expect } from './fixtures/base-test';
import {
    createGameWithSeed,
    startGameFromWaitingRoom,
    navigateToGame
} from './helpers/game-setup';
import { waitForGameLoad, getGameApi } from './helpers/game-actions';
import { TEST_PLAYERS, GAME_SETTINGS } from './fixtures/test-data';

test.describe('Complete Game Tests', () => {
    test.setTimeout(360000);

    test('Game starts with properties distributed to players', async ({ page }) => {
        const gameResult = await createGameWithSeed(page, TEST_PLAYERS.PLAYER1, {
            playerSlots: [
                { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                { type: 'AI', slotIndex: 1 },
                { type: 'Disabled', slotIndex: 2 },
                { type: 'Disabled', slotIndex: 3 }
            ],
            settings: GAME_SETTINGS.COMPLETE_GAME
        });

        await navigateToGame(page, gameResult.gameId);

        const waitingRoom = page.getByTestId('waiting-room');
        if (await waitingRoom.isVisible({ timeout: 2000 }).catch(() => false)) {
            await startGameFromWaitingRoom(page);
        }

        await waitForGameLoad(page);

        const data = (await getGameApi(page)) as {
            gameState?: { playerProperties?: Record<number, number[]>; players?: unknown[] };
        };
        expect(data.gameState).toBeDefined();
        expect(data.gameState?.players?.length).toBeGreaterThanOrEqual(2);

        if (data.gameState?.playerProperties) {
            const totalOwned = Object.values(data.gameState.playerProperties).reduce(
                (sum, ids) => sum + ids.length,
                0
            );
            expect(totalOwned).toBeGreaterThan(0);
        }

        await expect(page.getByTestId('game-board')).toBeVisible();
    });
});
