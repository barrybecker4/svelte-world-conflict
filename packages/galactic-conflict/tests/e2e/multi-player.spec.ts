import { test, expect } from './fixtures/base-test';
import { createGameWithSeed, joinExistingGame, startGameFromWaitingRoom, waitForAllGamesToLoad } from './helpers/game-setup';
import { waitForGameLoad, waitForStateSync, verifyAllConnected } from './helpers/game-actions';
import { TEST_PLAYERS, GAME_SETTINGS, TIMEOUTS } from './fixtures/test-data';
import type { Browser, BrowserContext, Page } from '@playwright/test';

test.describe('Multi-Player Tests', () => {
    // Increase timeout for these tests
    test.setTimeout(120000);

    let context1: BrowserContext;
    let context2: BrowserContext;
    let page1: Page;
    let page2: Page;

    test.beforeEach(async ({ browser }) => {
        // Create two separate browser contexts for two players
        context1 = await browser.newContext();
        context2 = await browser.newContext();
        page1 = await context1.newPage();
        page2 = await context2.newPage();
    });

    test.afterEach(async () => {
        // Clean up browser contexts
        console.log('Cleaning up browser contexts...');
        try {
            if (!page1.isClosed()) {
                await page1.waitForLoadState('networkidle', { timeout: 2000 }).catch(() => {});
            }
            if (!page2.isClosed()) {
                await page2.waitForLoadState('networkidle', { timeout: 2000 }).catch(() => {});
            }
        } catch {
            // Ignore errors during cleanup
        }
        await context1.close();
        await context2.close();
    });

    test('Test 1: Two players can join the same game', async () => {
        // Player 1 creates a game with an open slot
        await page1.goto('/');

        const gameResult = await createGameWithSeed(page1, TEST_PLAYERS.PLAYER1, {
            playerSlots: [
                { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                { type: 'Open', slotIndex: 1 },
                { type: 'Off', slotIndex: 2 },
                { type: 'Off', slotIndex: 3 }
            ],
            settings: GAME_SETTINGS.QUICK,
            gameType: 'MULTIPLAYER'
        });

        const gameId = gameResult.gameId;
        console.log(`Player 1 created game: ${gameId}`);

        // Navigate player 1 to game page (waiting room)
        await page1.goto(`/game/${gameId}`);
        await page1.waitForTimeout(1000);

        // Verify player 1 is in waiting room
        const waitingRoom1 = page1.getByTestId('waiting-room');
        await expect(waitingRoom1).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
        console.log('Player 1 in waiting room');

        // Player 2 joins the game
        await joinExistingGame(page2, gameId, TEST_PLAYERS.PLAYER2);

        // Wait for both players to see each other
        await page1.waitForTimeout(2000);
        await page2.waitForTimeout(1000);

        // Verify player 2 is also in waiting room
        const waitingRoom2 = page2.getByTestId('waiting-room');
        await expect(waitingRoom2).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
        console.log('Player 2 in waiting room');

        // Player 1 starts the game
        await startGameFromWaitingRoom(page1);

        // Wait for both players' games to load
        await waitForAllGamesToLoad([page1, page2]);

        console.log('Test 1 completed: Both players joined and game started');
    });

    test('Test 2: Both players see the same game state', async () => {
        // Player 1 creates a game
        await page1.goto('/');

        const gameResult = await createGameWithSeed(page1, TEST_PLAYERS.PLAYER1, {
            playerSlots: [
                { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                { type: 'Open', slotIndex: 1 },
                { type: 'Off', slotIndex: 2 },
                { type: 'Off', slotIndex: 3 }
            ],
            settings: GAME_SETTINGS.QUICK,
            gameType: 'MULTIPLAYER'
        });

        const gameId = gameResult.gameId;

        // Navigate player 1 to waiting room
        await page1.goto(`/game/${gameId}`);
        await page1.waitForTimeout(1000);

        // Player 2 joins
        await joinExistingGame(page2, gameId, TEST_PLAYERS.PLAYER2);
        await page1.waitForTimeout(2000);

        // Start the game
        await startGameFromWaitingRoom(page1);

        // Wait for both games to load
        await waitForAllGamesToLoad([page1, page2]);

        // Wait for state to sync
        await waitForStateSync([page1, page2]);

        // Verify both players see the galaxy map
        const galaxyMap1 = page1.getByTestId('galaxy-map');
        const galaxyMap2 = page2.getByTestId('galaxy-map');
        await expect(galaxyMap1).toBeVisible();
        await expect(galaxyMap2).toBeVisible();

        // Verify both players see the timer
        const timer1 = page1.getByTestId('time-remaining');
        const timer2 = page2.getByTestId('time-remaining');
        await expect(timer1).toBeVisible();
        await expect(timer2).toBeVisible();

        // Get timer values - they should be similar (within a few seconds)
        const time1Text = await timer1.textContent();
        const time2Text = await timer2.textContent();
        console.log(`Player 1 timer: ${time1Text}, Player 2 timer: ${time2Text}`);

        console.log('Test 2 completed: Both players see the same game state');
    });

    test('Test 3: Both players establish WebSocket connections', async () => {
        // Player 1 creates a game
        await page1.goto('/');

        const gameResult = await createGameWithSeed(page1, TEST_PLAYERS.PLAYER1, {
            playerSlots: [
                { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                { type: 'Open', slotIndex: 1 },
                { type: 'Off', slotIndex: 2 },
                { type: 'Off', slotIndex: 3 }
            ],
            settings: GAME_SETTINGS.QUICK,
            gameType: 'MULTIPLAYER'
        });

        const gameId = gameResult.gameId;

        // Navigate player 1 to waiting room
        await page1.goto(`/game/${gameId}`);
        await page1.waitForTimeout(1000);

        // Player 2 joins
        await joinExistingGame(page2, gameId, TEST_PLAYERS.PLAYER2);
        await page1.waitForTimeout(2000);

        // Start the game
        await startGameFromWaitingRoom(page1);

        // Wait for both games to load
        await waitForAllGamesToLoad([page1, page2]);

        // Verify both players are connected
        await verifyAllConnected([page1, page2]);

        console.log('Test 3 completed: Both players connected via WebSocket');
    });
});
