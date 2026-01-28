/**
 * Gameplay e2e tests for Galactopoly.
 * Basic gameplay flow: load game, verify board and interface.
 * Can be extended with roll/end-turn/buy-property once test IDs and helpers exist.
 */

import { test, expect } from './fixtures/base-test';
import { createGameWithSeed, startGameFromWaitingRoom, navigateToGame } from './helpers/game-setup';
import { waitForGameLoad, getGameApi } from './helpers/game-actions';
import { TEST_PLAYERS, GAME_SETTINGS } from './fixtures/test-data';

test.describe('Gameplay Tests', () => {
    test.setTimeout(120000);

    test('Game loads and board is interactive', async ({ page }) => {
        const gameResult = await createGameWithSeed(page, TEST_PLAYERS.PLAYER1, {
            playerSlots: [
                { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                { type: 'AI', slotIndex: 1 },
                { type: 'Disabled', slotIndex: 2 },
                { type: 'Disabled', slotIndex: 3 }
            ],
            settings: GAME_SETTINGS.QUICK
        });

        await navigateToGame(page, gameResult.gameId);

        const waitingRoom = page.getByTestId('waiting-room');
        if (await waitingRoom.isVisible({ timeout: 2000 }).catch(() => false)) {
            await startGameFromWaitingRoom(page);
        }

        await waitForGameLoad(page);

        const gameInterface = page.getByTestId('game-interface');
        const gameBoard = page.getByTestId('game-board');
        await expect(gameInterface).toBeVisible();
        await expect(gameBoard).toBeVisible();

        const data = await getGameApi(page);
        expect(data).toBeDefined();
        expect((data as { gameState?: unknown }).gameState).toBeDefined();
    });
});
