import { test, expect } from './fixtures/base-test';
import { createGameWithSeed, startGameFromWaitingRoom, navigateToGame } from './helpers/game-setup';
import { waitForGameLoad } from './helpers/game-actions';
import { TEST_PLAYERS, GAME_SETTINGS } from './fixtures/test-data';

test.describe('Single Player Tests', () => {
    test.setTimeout(120000);

    test('Test 1: Create and start a human vs AI game', async ({ page }) => {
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

        const waitingRoom = page.getByTestId('waiting-room');
        if (await waitingRoom.isVisible().catch(() => false)) {
            await startGameFromWaitingRoom(page);
        }

        await waitForGameLoad(page);
    });

    test('Test 2: Game displays board and main UI', async ({ page }) => {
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
        if (await waitingRoom.isVisible().catch(() => false)) {
            await startGameFromWaitingRoom(page);
        }

        await waitForGameLoad(page);

        const gameBoard = page.getByTestId('game-board');
        await expect(gameBoard).toBeVisible();
    });

    test('Test 3: Game interface elements are visible', async ({ page }) => {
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
        if (await waitingRoom.isVisible().catch(() => false)) {
            await startGameFromWaitingRoom(page);
        }

        await waitForGameLoad(page);

        const gameInterface = page.getByTestId('game-interface');
        await expect(gameInterface).toBeVisible();

        const gameBoard = page.getByTestId('game-board');
        await expect(gameBoard).toBeVisible();
    });
});
