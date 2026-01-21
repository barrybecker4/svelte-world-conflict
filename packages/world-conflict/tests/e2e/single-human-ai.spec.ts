import { test, expect } from './fixtures/base-test';
import { createGameWithSeed, startGameFromWaitingRoom } from './helpers/game-setup';
import {
    endTurn,
    waitForTurnStart,
    waitForAITurn,
    getCurrentTurn,
    waitForGameLoad
} from './helpers/game-actions';
import { TEST_PLAYERS, GAME_SETTINGS } from './fixtures/test-data';

// Generic AI player name used when creating games via API
const AI_PLAYER_NAME = 'AI Player';

test.describe('Single Human + AI Tests', () => {
    // Run tests serially to avoid race conditions with page cleanup
    test.describe.configure({ mode: 'serial' });
    
    // Increase timeout for these tests as AI turns can be slow
    test.setTimeout(60000);

    test('Test 1: Human in slot 1, AI in slot 2', async ({ page }) => {
        // Navigate to home page
        await page.goto('/');

        // Create game via API - Human in slot 0, AI in slot 1, slots 2-3 off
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
        await page.goto(`/game/${gameId}`);
        await page.waitForTimeout(1000);

        // If in waiting room, start the game
        const waitingRoom = page.getByTestId('waiting-room');
        const isWaitingRoom = await waitingRoom.isVisible().catch(() => false);

        if (isWaitingRoom) {
            await startGameFromWaitingRoom(page);
        }

        // Wait for game interface to load
        await waitForGameLoad(page);

        // Verify it's player 1's turn
        const currentTurnPlayer = page.getByTestId('current-turn-player');
        await expect(currentTurnPlayer).toContainText(TEST_PLAYERS.PLAYER1);

        // Verify turn number is 1
        const turnNumber = await getCurrentTurn(page);
        expect(turnNumber).toBe(1);

        // End player 1's turn
        await endTurn(page);

        // Wait for AI turn to complete
        await waitForAITurn(page, AI_PLAYER_NAME);

        // Verify it's back to player 1's turn
        await waitForTurnStart(page, TEST_PLAYERS.PLAYER1);

        // Verify turn number is now 2
        const turn2Number = await getCurrentTurn(page);
        expect(turn2Number).toBe(2);

        // Play through one more turn cycle
        await endTurn(page);

        // Check if game ended after player's turn
        let gameOver = await page
            .locator('text=/game over/i')
            .isVisible({ timeout: 1000 })
            .catch(() => false);
        if (gameOver) {
            console.log('Game ended after human turn 2 (quick victory - acceptable for 2-player game)');
            return;
        }

        // Try to wait for AI turn, but game might end during it
        try {
            await waitForAITurn(page, AI_PLAYER_NAME);
        } catch (error) {
            gameOver = await page
                .locator('text=/game over/i')
                .isVisible({ timeout: 1000 })
                .catch(() => false);
            if (gameOver) {
                console.log('Game ended during AI turn 2 (quick victory - acceptable for 2-player game)');
                return;
            }
            throw error;
        }

        // Check if game ended after AI turn
        gameOver = await page
            .locator('text=/game over/i')
            .isVisible({ timeout: 1000 })
            .catch(() => false);
        if (gameOver) {
            console.log('Game ended after AI turn 2 (quick victory - acceptable for 2-player game)');
            return;
        }

        // Try to wait for player's turn
        try {
            await waitForTurnStart(page, TEST_PLAYERS.PLAYER1);
            const turn3Number = await getCurrentTurn(page);
            console.log(`Test 1 completed successfully (reached turn ${turn3Number})`);
        } catch (error) {
            gameOver = await page
                .locator('text=/game over/i')
                .isVisible({ timeout: 1000 })
                .catch(() => false);
            if (gameOver) {
                console.log('Game ended before turn 3 (quick victory - acceptable for 2-player game)');
                return;
            }
            throw error;
        }
    });

    test('Test 2: Human in slot 1, AI in slot 3 (slot 2 off)', async ({ page }) => {
        // Navigate to home page
        await page.goto('/');

        // Create game via API - Human in slot 0, slot 1 off, AI in slot 2, slot 3 off
        const gameResult = await createGameWithSeed(page, TEST_PLAYERS.PLAYER1, {
            playerSlots: [
                { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                { type: 'Off', slotIndex: 1 },
                { type: 'AI', slotIndex: 2 },
                { type: 'Off', slotIndex: 3 }
            ],
            settings: GAME_SETTINGS.QUICK,
            gameType: 'SINGLEPLAYER'
        });

        const gameId = gameResult.gameId;
        await page.goto(`/game/${gameId}`);
        await page.waitForTimeout(1000);

        // If in waiting room, start the game
        const waitingRoom = page.getByTestId('waiting-room');
        const isWaitingRoom = await waitingRoom.isVisible().catch(() => false);

        if (isWaitingRoom) {
            await startGameFromWaitingRoom(page);
        }

        // Wait for game interface to load
        await waitForGameLoad(page);

        // Verify it's player 1's turn (slot 0)
        await expect(page.getByTestId('current-turn-player')).toContainText(TEST_PLAYERS.PLAYER1);

        // End player 1's turn
        await endTurn(page);

        // Wait for AI turn
        await waitForAITurn(page, AI_PLAYER_NAME);

        // Verify it's back to player 1's turn
        await waitForTurnStart(page, TEST_PLAYERS.PLAYER1);

        // Verify turn order skips inactive slot 1
        const turn2Number = await getCurrentTurn(page);
        expect(turn2Number).toBe(2);

        console.log('Test 2 completed successfully');
    });

    test('Test 3: AI in slot 1, Human in slot 4 (slots 2-3 off)', async ({ page }) => {
        // Navigate to home page
        await page.goto('/');

        // Create game via API - AI in slot 0, slots 1-2 off, Human in slot 3
        const gameResult = await createGameWithSeed(page, TEST_PLAYERS.PLAYER1, {
            playerSlots: [
                { type: 'AI', slotIndex: 0 },
                { type: 'Off', slotIndex: 1 },
                { type: 'Off', slotIndex: 2 },
                { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 3 }
            ],
            settings: GAME_SETTINGS.QUICK,
            gameType: 'SINGLEPLAYER'
        });

        const gameId = gameResult.gameId;
        await page.goto(`/game/${gameId}`);
        await page.waitForTimeout(1000);

        // If in waiting room, start the game
        const waitingRoom = page.getByTestId('waiting-room');
        const isWaitingRoom = await waitingRoom.isVisible().catch(() => false);

        if (isWaitingRoom) {
            await startGameFromWaitingRoom(page);
        }

        // Wait for game interface to load
        await waitForGameLoad(page);

        // AI goes first (slot 0), but it may complete before we can observe it
        // Check if it's already the human's turn (AI already went)
        const currentTurnText = await page.getByTestId('current-turn-player').textContent();

        if (currentTurnText?.includes(TEST_PLAYERS.PLAYER1)) {
            console.log('AI already completed first turn');
        } else {
            // Wait for AI turn to complete
            await waitForAITurn(page, AI_PLAYER_NAME);

            // Check if game ended during AI turn
            let gameOver = await page
                .locator('text=/game over/i')
                .isVisible()
                .catch(() => false);
            if (gameOver) {
                console.log('Game ended during first AI turn (quick victory - acceptable for 2-player game)');
                return;
            }
        }

        // Now it should be human player's turn (should be turn 1)
        await waitForTurnStart(page, TEST_PLAYERS.PLAYER1, 1);

        // Verify we're on turn 1 (human is second in turn order)
        const turn1Number = await getCurrentTurn(page);
        expect(turn1Number).toBe(1);

        // End human turn
        await endTurn(page);

        // Check if game ended after human turn
        let gameOver = await page
            .locator('text=/game over/i')
            .isVisible()
            .catch(() => false);
        if (gameOver) {
            console.log('Game ended after human turn 1 (quick victory - acceptable for 2-player game)');
            return;
        }

        // AI should go again
        await waitForAITurn(page, AI_PLAYER_NAME);

        // Check if game ended after second AI turn
        gameOver = await page
            .locator('text=/game over/i')
            .isVisible()
            .catch(() => false);
        if (gameOver) {
            console.log('Game ended after AI turn 2 (expected with 2 players)');
            return;
        }

        // Back to human (should be turn 2)
        await waitForTurnStart(page, TEST_PLAYERS.PLAYER1, 2);

        // Verify turn number is 2
        const turn2Number = await getCurrentTurn(page);
        expect(turn2Number).toBe(2);

        console.log('Test 3 completed successfully');
    });
});
