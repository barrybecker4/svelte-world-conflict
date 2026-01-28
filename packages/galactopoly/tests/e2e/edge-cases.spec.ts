/**
 * Edge case tests for Galactopoly
 */

import { test, expect } from './fixtures/base-test';
import {
    createGameWithSeed,
    startGameFromWaitingRoom,
    joinExistingGame,
    waitForAllGamesToLoad,
    navigateToGame
} from './helpers/game-setup';
import { waitForGameLoad, waitForStateSync } from './helpers/game-actions';
import { TEST_PLAYERS, GAME_SETTINGS } from './fixtures/test-data';

test.describe('Edge Case Tests', () => {
    test.setTimeout(180000);

    test('Connection recovery (page reload mid-game)', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const page1 = await context1.newPage();
        const page2 = await context2.newPage();

        try {
            await page1.goto('/');

            const gameResult = await createGameWithSeed(page1, TEST_PLAYERS.PLAYER1, {
                playerSlots: [
                    { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                    { type: 'Open', slotIndex: 1 },
                    { type: 'Disabled', slotIndex: 2 },
                    { type: 'Disabled', slotIndex: 3 }
                ],
                settings: GAME_SETTINGS.QUICK
            });

            const gameId = gameResult.gameId;
            await navigateToGame(page1, gameId);
            await joinExistingGame(page2, gameId, TEST_PLAYERS.PLAYER2);

            const gameInterface1 = page1.getByTestId('game-interface');
            if (!(await gameInterface1.isVisible({ timeout: 2000 }).catch(() => false))) {
                await startGameFromWaitingRoom(page1);
            }
            await waitForAllGamesToLoad([page1, page2]);
            await waitForStateSync([page1, page2]);

            await page1.reload();
            await waitForGameLoad(page1);

            const board1 = page1.getByTestId('game-board');
            const board2 = page2.getByTestId('game-board');
            await expect(board1).toBeVisible();
            await expect(board2).toBeVisible();
            await waitForStateSync([page1, page2]);
        } finally {
            await context1.close();
            await context2.close();
        }
    });

    test('Multiple games simultaneously', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const context3 = await browser.newContext();
        const context4 = await browser.newContext();
        const page1 = await context1.newPage();
        const page2 = await context2.newPage();
        const page3 = await context3.newPage();
        const page4 = await context4.newPage();

        try {
            await page1.goto('/');

            const gameResultA = await createGameWithSeed(page1, TEST_PLAYERS.PLAYER1, {
                playerSlots: [
                    { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                    { type: 'Open', slotIndex: 1 },
                    { type: 'Disabled', slotIndex: 2 },
                    { type: 'Disabled', slotIndex: 3 }
                ],
                settings: GAME_SETTINGS.QUICK
            });

            const gameIdA = gameResultA.gameId;
            await navigateToGame(page1, gameIdA);
            await joinExistingGame(page2, gameIdA, TEST_PLAYERS.PLAYER2);
            await page1.waitForTimeout(2000);

            await page3.goto('/');

            const gameResultB = await createGameWithSeed(page3, TEST_PLAYERS.PLAYER3, {
                playerSlots: [
                    { type: 'Set', name: TEST_PLAYERS.PLAYER3, slotIndex: 0 },
                    { type: 'Open', slotIndex: 1 },
                    { type: 'Disabled', slotIndex: 2 },
                    { type: 'Disabled', slotIndex: 3 }
                ],
                settings: GAME_SETTINGS.QUICK
            });

            const gameIdB = gameResultB.gameId;
            await navigateToGame(page3, gameIdB);
            await joinExistingGame(page4, gameIdB, TEST_PLAYERS.PLAYER4);

            const gameInterface1 = page1.getByTestId('game-interface');
            const gameInterface3 = page3.getByTestId('game-interface');
            if (!(await gameInterface1.isVisible({ timeout: 2000 }).catch(() => false))) {
                await startGameFromWaitingRoom(page1);
            }
            if (!(await gameInterface3.isVisible({ timeout: 2000 }).catch(() => false))) {
                await startGameFromWaitingRoom(page3);
            }

            await waitForAllGamesToLoad([page1, page2, page3, page4]);

            await expect(page1.getByTestId('game-board')).toBeVisible();
            await expect(page2.getByTestId('game-board')).toBeVisible();
            await expect(page3.getByTestId('game-board')).toBeVisible();
            await expect(page4.getByTestId('game-board')).toBeVisible();
        } finally {
            await context1.close();
            await context2.close();
            await context3.close();
            await context4.close();
        }
    });
});
