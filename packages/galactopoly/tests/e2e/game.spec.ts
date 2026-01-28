/**
 * End-to-end tests for Galactopoly
 */

import { test, expect } from './fixtures/base-test';
import {
    createGameWithSeed,
    startGameFromWaitingRoom,
    navigateToGame
} from './helpers/game-setup';
import { waitForGameLoad } from './helpers/game-actions';
import { TEST_PLAYERS, GAME_SETTINGS, TIMEOUTS } from './fixtures/test-data';

test.describe('Galactopoly Game', () => {
    test('should display game instructions when clicking How to Play', async ({ page }) => {
        await page.goto('/');
        await page.waitForLoadState('networkidle');

        const home = page.getByTestId('home-screen');
        await expect(home).toBeVisible({ timeout: TIMEOUTS.ELEMENT_LOAD });

        const howToPlayButton = home.getByRole('button', { name: 'How to play', exact: true });
        await expect(howToPlayButton).toBeVisible();
        await howToPlayButton.click();

        await page.waitForTimeout(300);

        const instructionsModal = page.getByTestId('instructions-modal');
        await expect(instructionsModal).toBeVisible({ timeout: TIMEOUTS.ELEMENT_LOAD * 2 });

        await expect(instructionsModal).toContainText('Galactopoly');

        const closeButton = page.getByTestId('instructions-close-btn');
        await expect(closeButton).toBeVisible();
    });

    test('should create a new game via API', async ({ page }) => {
        const gameResult = await createGameWithSeed(page, TEST_PLAYERS.PLAYER1, {
            playerSlots: [
                { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                { type: 'AI', slotIndex: 1 },
                { type: 'Disabled', slotIndex: 2 },
                { type: 'Disabled', slotIndex: 3 }
            ],
            settings: GAME_SETTINGS.QUICK
        });

        expect(gameResult.gameId).toBeTruthy();

        await navigateToGame(page, gameResult.gameId);

        await expect(page.url()).toContain('/game/');

        const waitingRoom = page.getByTestId('waiting-room');
        const gameInterface = page.getByTestId('game-interface');
        const inWaitingRoom = await waitingRoom.isVisible({ timeout: 5000 }).catch(() => false);
        const inGame = await gameInterface.isVisible({ timeout: 5000 }).catch(() => false);

        expect(inWaitingRoom || inGame).toBe(true);
    });

    test('should display game board in active game', async ({ page }) => {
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

        const gameBoard = page.getByTestId('game-board');
        await expect(gameBoard).toBeVisible();
    });
});
