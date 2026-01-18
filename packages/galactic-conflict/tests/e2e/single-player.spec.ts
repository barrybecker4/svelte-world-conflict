import { test, expect } from './fixtures/base-test';
import { createGameWithSeed, startGameFromWaitingRoom } from './helpers/game-setup';
import { waitForGameLoad, getTimeRemaining, isConnected } from './helpers/game-actions';
import { TEST_PLAYERS, GAME_SETTINGS } from './fixtures/test-data';

test.describe('Single Player Tests', () => {
    // Increase timeout for these tests
    test.setTimeout(120000);

    test('Test 1: Create and start a human vs AI game', async ({ page }) => {
        // Navigate to home page
        await page.goto('/');

        // Create game via API - Human in slot 0, AI in slot 1
        const gameResult = await createGameWithSeed(page, TEST_PLAYERS.PLAYER1, {
            playerSlots: [
                { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                { type: 'AI', slotIndex: 1 },
                { type: 'Off', slotIndex: 2 },
                { type: 'Off', slotIndex: 3 }
            ],
            settings: GAME_SETTINGS.QUICK,
            gameType: 'SINGLEPLAYER'
        });

        const gameId = gameResult.gameId;
        expect(gameId).toBeTruthy();

        // Navigate to game
        await page.goto(`/game/${gameId}`);
        await page.waitForTimeout(1000);

        // If in waiting room, start the game
        const waitingRoom = page.getByTestId('waiting-room');
        const isWaitingRoom = await waitingRoom.isVisible().catch(() => false);

        if (isWaitingRoom) {
            await startGameFromWaitingRoom(page);
        }

        // Wait for game to load
        await waitForGameLoad(page);

        console.log('Test 1 completed: Game created and started successfully');
    });

    test('Test 2: Game displays galaxy map and timer', async ({ page }) => {
        // Navigate to home page
        await page.goto('/');

        // Create a quick AI game
        const gameResult = await createGameWithSeed(page, TEST_PLAYERS.PLAYER1, {
            playerSlots: [
                { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                { type: 'AI', slotIndex: 1 },
                { type: 'Off', slotIndex: 2 },
                { type: 'Off', slotIndex: 3 }
            ],
            settings: GAME_SETTINGS.QUICK,
            gameType: 'SINGLEPLAYER'
        });

        await page.goto(`/game/${gameResult.gameId}`);
        await page.waitForTimeout(1000);

        // Start if in waiting room
        const waitingRoom = page.getByTestId('waiting-room');
        if (await waitingRoom.isVisible().catch(() => false)) {
            await startGameFromWaitingRoom(page);
        }

        // Wait for game to load
        await waitForGameLoad(page);

        // Verify galaxy map is visible
        const galaxyMap = page.getByTestId('galaxy-map');
        await expect(galaxyMap).toBeVisible();

        // Verify timer is visible and counting down
        const timer = page.getByTestId('time-remaining');
        await expect(timer).toBeVisible();

        // Get initial time
        const initialTime = await getTimeRemaining(page);
        expect(initialTime).toBeGreaterThan(0);

        // Wait 2 seconds and verify timer decreased
        await page.waitForTimeout(2000);
        const laterTime = await getTimeRemaining(page);
        expect(laterTime).toBeLessThan(initialTime);

        console.log(`Test 2 completed: Timer counting down (${initialTime}s -> ${laterTime}s)`);
    });

    test('Test 3: Player is connected via WebSocket', async ({ page }) => {
        // Navigate to home page
        await page.goto('/');

        // Create a quick AI game
        const gameResult = await createGameWithSeed(page, TEST_PLAYERS.PLAYER1, {
            playerSlots: [
                { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                { type: 'AI', slotIndex: 1 },
                { type: 'Off', slotIndex: 2 },
                { type: 'Off', slotIndex: 3 }
            ],
            settings: GAME_SETTINGS.QUICK,
            gameType: 'SINGLEPLAYER'
        });

        await page.goto(`/game/${gameResult.gameId}`);
        await page.waitForTimeout(1000);

        // Start if in waiting room
        const waitingRoom = page.getByTestId('waiting-room');
        if (await waitingRoom.isVisible().catch(() => false)) {
            await startGameFromWaitingRoom(page);
        }

        // Wait for game to load
        await waitForGameLoad(page);

        // Verify connection status shows connected
        const connectionStatus = page.getByTestId('connection-status');
        await expect(connectionStatus).toBeVisible();

        // Wait for connection (may take a moment)
        await page.waitForTimeout(2000);
        const connected = await isConnected(page);
        expect(connected).toBe(true);

        console.log('Test 3 completed: WebSocket connected');
    });

    test('Test 4: Game interface elements are visible', async ({ page }) => {
        // Navigate to home page
        await page.goto('/');

        // Create a quick AI game
        const gameResult = await createGameWithSeed(page, TEST_PLAYERS.PLAYER1, {
            playerSlots: [
                { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                { type: 'AI', slotIndex: 1 },
                { type: 'Off', slotIndex: 2 },
                { type: 'Off', slotIndex: 3 }
            ],
            settings: GAME_SETTINGS.QUICK,
            gameType: 'SINGLEPLAYER'
        });

        await page.goto(`/game/${gameResult.gameId}`);
        await page.waitForTimeout(1000);

        // Start if in waiting room
        const waitingRoom = page.getByTestId('waiting-room');
        if (await waitingRoom.isVisible().catch(() => false)) {
            await startGameFromWaitingRoom(page);
        }

        // Wait for game to load
        await waitForGameLoad(page);

        // Verify main game interface elements
        const gameInterface = page.getByTestId('game-interface');
        await expect(gameInterface).toBeVisible();

        const galaxyMap = page.getByTestId('galaxy-map');
        await expect(galaxyMap).toBeVisible();

        const timer = page.getByTestId('time-remaining');
        await expect(timer).toBeVisible();

        const connectionStatus = page.getByTestId('connection-status');
        await expect(connectionStatus).toBeVisible();

        console.log('Test 4 completed: All game interface elements visible');
    });
});
