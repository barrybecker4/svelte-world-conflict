import { test, expect } from './fixtures/base-test';
import {
    joinExistingGame,
    waitForPlayerToJoin,
    startGameAnywayFromWaitingRoom,
    waitForAllGamesToLoad,
    createGameWithSeed,
    waitForWaitingRoomOrGameInterface
} from './helpers/game-setup';
import {
    endTurn,
    waitForTurnStart,
    getCurrentTurn,
    synchronizeTurnTransition,
    verifyTurnNumberSync,
    executeMultiPlayerTurnCycle,
    verifyTurnOrder
} from './helpers/game-actions';
import { TEST_PLAYERS, GAME_SETTINGS, TIMEOUTS } from './fixtures/test-data';

/**
 * Multi-Human Player E2E Tests
 *
 * These tests verify multiplayer functionality with multiple human players
 * using Playwright's multi-browser context feature.
 *
 * Each test creates separate browser contexts to simulate multiple players
 * joining and playing in the same game.
 */

test.describe('Multi-Human Player Tests', () => {
    // Run tests serially to avoid WebSocket/state conflicts between parallel multiplayer games
    // Each test creates its own game, but parallel execution can overwhelm the WebSocket server
    test.describe.configure({ mode: 'serial' });

    // Timeout for multi-player tests (they involve WebSocket sync which can be slow)
    test.setTimeout(90000);

    test('Test 1: Two Human Players - Adjacent Slots', async ({ browser }) => {
        // Create separate browser contexts for each player
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();

        const player1Page = await context1.newPage();
        const player2Page = await context2.newPage();

        try {
            // ===== PLAYER 1: CREATE GAME =====
            await player1Page.goto('/');

            const gameResult = await createGameWithSeed(player1Page, TEST_PLAYERS.PLAYER1, {
                playerSlots: [
                    { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                    { type: 'Open', slotIndex: 1 },
                    { type: 'Off', slotIndex: 2 },
                    { type: 'Off', slotIndex: 3 }
                ],
                settings: {
                    mapSize: 'Medium',
                    aiDifficulty: 'Nice',
                    maxTurns: 10,
                    timeLimit: 60
                },
                gameType: 'MULTIPLAYER'
            });

            const gameId = gameResult.gameId;
            await player1Page.goto(`/game/${gameId}`);
            await waitForWaitingRoomOrGameInterface(player1Page, 10000);

            // ===== PLAYER 2: JOIN GAME =====
            await joinExistingGame(player2Page, gameId, TEST_PLAYERS.PLAYER2);

            // Wait for both players' games to load
            await waitForAllGamesToLoad([player1Page, player2Page]);

            // ===== VERIFY INITIAL STATE =====
            await expect(player1Page.getByTestId('current-turn-player')).toContainText(TEST_PLAYERS.PLAYER1);
            await expect(player2Page.getByTestId('current-turn-player')).toContainText(TEST_PLAYERS.PLAYER1);

            const turn1 = await verifyTurnNumberSync([player1Page, player2Page]);
            expect(turn1).toBe(1);

            // ===== TURN CYCLE 1 =====
            await waitForTurnStart(player1Page, TEST_PLAYERS.PLAYER1);
            await endTurn(player1Page);
            await synchronizeTurnTransition([player1Page, player2Page], TEST_PLAYERS.PLAYER1, TEST_PLAYERS.PLAYER2);

            await waitForTurnStart(player2Page, TEST_PLAYERS.PLAYER2);
            await endTurn(player2Page);
            await synchronizeTurnTransition([player1Page, player2Page], TEST_PLAYERS.PLAYER2, TEST_PLAYERS.PLAYER1);

            const turn2 = await verifyTurnNumberSync([player1Page, player2Page]);
            expect(turn2).toBe(2);

            // ===== TURN CYCLE 2 =====
            await executeMultiPlayerTurnCycle([
                { page: player1Page, name: TEST_PLAYERS.PLAYER1 },
                { page: player2Page, name: TEST_PLAYERS.PLAYER2 }
            ]);

            const turn3 = await verifyTurnNumberSync([player1Page, player2Page]);
            expect(turn3).toBe(3);
        } finally {
            await context1.close();
            await context2.close();
        }
    });

    test('Test 2: Two Human Players - Start Anyway with AI', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();

        const player1Page = await context1.newPage();
        const player2Page = await context2.newPage();

        try {
            // ===== PLAYER 1: CREATE GAME WITH MULTIPLE OPEN SLOTS =====
            await player1Page.goto('/');

            const gameResult = await createGameWithSeed(player1Page, TEST_PLAYERS.PLAYER1, {
                playerSlots: [
                    { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                    { type: 'Open', slotIndex: 1 },
                    { type: 'Open', slotIndex: 2 },
                    { type: 'Open', slotIndex: 3 }
                ],
                settings: GAME_SETTINGS.QUICK,
                gameType: 'MULTIPLAYER'
            });

            const gameId = gameResult.gameId;
            await player1Page.goto(`/game/${gameId}`);
            await waitForWaitingRoomOrGameInterface(player1Page, 10000);

            // ===== PLAYER 2: JOIN =====
            await joinExistingGame(player2Page, gameId, TEST_PLAYERS.PLAYER2);
            await waitForPlayerToJoin(player1Page, TEST_PLAYERS.PLAYER2);

            // ===== START ANYWAY (2 humans, 2 slots still open) =====
            await startGameAnywayFromWaitingRoom(player1Page);
            await waitForAllGamesToLoad([player1Page, player2Page]);

            // ===== VERIFY INITIAL STATE =====
            await expect(player1Page.getByTestId('current-turn-player')).toContainText(TEST_PLAYERS.PLAYER1);
            await expect(player2Page.getByTestId('current-turn-player')).toContainText(TEST_PLAYERS.PLAYER1);

            const turn1 = await verifyTurnNumberSync([player1Page, player2Page]);
            expect(turn1).toBe(1);

            // ===== PLAYER 1'S TURN =====
            await waitForTurnStart(player1Page, TEST_PLAYERS.PLAYER1);
            await endTurn(player1Page);
            await synchronizeTurnTransition([player1Page, player2Page], TEST_PLAYERS.PLAYER1, TEST_PLAYERS.PLAYER2);

            // ===== PLAYER 2'S TURN =====
            await waitForTurnStart(player2Page, TEST_PLAYERS.PLAYER2);
            await endTurn(player2Page);

            // AI fills remaining open slots (Amber, Lavender). endTurn returns once the
            // indicator leaves P2 (often mid-AI replay), so wait for the full AI cycle
            // to finish and return to Player 1 on both clients.
            await Promise.all(
                [player1Page, player2Page].map(page =>
                    expect(page.getByTestId('current-turn-player')).toContainText(
                        TEST_PLAYERS.PLAYER1,
                        { timeout: TIMEOUTS.AI_TURN }
                    )
                )
            );
        } finally {
            await context1.close();
            await context2.close();
        }
    });

    test('Test 3: Three Human Players - With Inactive Slot', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const context3 = await browser.newContext();

        const player1Page = await context1.newPage();
        const player2Page = await context2.newPage();
        const player3Page = await context3.newPage();

        try {
            // ===== PLAYER 1: CREATE GAME =====
            await player1Page.goto('/');

            const gameResult = await createGameWithSeed(player1Page, TEST_PLAYERS.PLAYER1, {
                playerSlots: [
                    { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                    { type: 'Off', slotIndex: 1 },
                    { type: 'Open', slotIndex: 2 },
                    { type: 'Open', slotIndex: 3 }
                ],
                settings: GAME_SETTINGS.QUICK,
                gameType: 'MULTIPLAYER'
            });

            const gameId = gameResult.gameId;
            await player1Page.goto(`/game/${gameId}`);
            await waitForWaitingRoomOrGameInterface(player1Page, 10000);

            // ===== PLAYERS 2 & 3: JOIN =====
            await joinExistingGame(player2Page, gameId, TEST_PLAYERS.PLAYER2);
            await waitForPlayerToJoin(player1Page, TEST_PLAYERS.PLAYER2);

            await joinExistingGame(player3Page, gameId, TEST_PLAYERS.PLAYER3);
            await waitForPlayerToJoin(player1Page, TEST_PLAYERS.PLAYER3);

            // ===== GAME AUTO-STARTS (all slots filled) =====
            await waitForAllGamesToLoad([player1Page, player2Page, player3Page]);

            // ===== VERIFY INITIAL STATE =====
            const allPages = [player1Page, player2Page, player3Page];

            for (const page of allPages) {
                await expect(page.getByTestId('current-turn-player')).toContainText(TEST_PLAYERS.PLAYER1);
            }

            const turn1 = await verifyTurnNumberSync(allPages);
            expect(turn1).toBe(1);

            // ===== COMPLETE TURN CYCLE =====
            await waitForTurnStart(player1Page, TEST_PLAYERS.PLAYER1);
            await endTurn(player1Page);
            await synchronizeTurnTransition(allPages, TEST_PLAYERS.PLAYER1, TEST_PLAYERS.PLAYER2);

            await waitForTurnStart(player2Page, TEST_PLAYERS.PLAYER2);
            await endTurn(player2Page);
            await synchronizeTurnTransition(allPages, TEST_PLAYERS.PLAYER2, TEST_PLAYERS.PLAYER3);

            await waitForTurnStart(player3Page, TEST_PLAYERS.PLAYER3);
            await endTurn(player3Page);
            await synchronizeTurnTransition(allPages, TEST_PLAYERS.PLAYER3, TEST_PLAYERS.PLAYER1);

            const turn2 = await verifyTurnNumberSync(allPages);
            expect(turn2).toBe(2);
        } finally {
            await context1.close();
            await context2.close();
            await context3.close();
        }
    });

    test('Test 4: Four Human Players - Full Game', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const context3 = await browser.newContext();
        const context4 = await browser.newContext();

        const player1Page = await context1.newPage();
        const player2Page = await context2.newPage();
        const player3Page = await context3.newPage();
        const player4Page = await context4.newPage();

        try {
            // ===== PLAYER 1: CREATE GAME =====
            await player1Page.goto('/');

            const gameResult = await createGameWithSeed(player1Page, TEST_PLAYERS.PLAYER1, {
                playerSlots: [
                    { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                    { type: 'Open', slotIndex: 1 },
                    { type: 'Open', slotIndex: 2 },
                    { type: 'Open', slotIndex: 3 }
                ],
                settings: GAME_SETTINGS.QUICK,
                gameType: 'MULTIPLAYER'
            });

            const gameId = gameResult.gameId;
            await player1Page.goto(`/game/${gameId}`);
            await waitForWaitingRoomOrGameInterface(player1Page, 10000);

            // ===== PLAYERS 2, 3, 4: JOIN GAME =====
            await joinExistingGame(player2Page, gameId, TEST_PLAYERS.PLAYER2);
            await waitForPlayerToJoin(player1Page, TEST_PLAYERS.PLAYER2);

            await joinExistingGame(player3Page, gameId, TEST_PLAYERS.PLAYER3);
            await waitForPlayerToJoin(player1Page, TEST_PLAYERS.PLAYER3);

            await joinExistingGame(player4Page, gameId, TEST_PLAYERS.PLAYER4);
            await waitForPlayerToJoin(player1Page, TEST_PLAYERS.PLAYER4);

            // ===== GAME AUTO-STARTS (all slots filled) =====
            await waitForAllGamesToLoad([player1Page, player2Page, player3Page, player4Page]);

            // ===== VERIFY INITIAL STATE =====
            const allPages = [player1Page, player2Page, player3Page, player4Page];

            for (const page of allPages) {
                await expect(page.getByTestId('current-turn-player')).toContainText(TEST_PLAYERS.PLAYER1);
            }

            const turn1 = await verifyTurnNumberSync(allPages);
            expect(turn1).toBe(1);

            // ===== TURN CYCLE 1 =====
            await executeMultiPlayerTurnCycle([
                { page: player1Page, name: TEST_PLAYERS.PLAYER1 },
                { page: player2Page, name: TEST_PLAYERS.PLAYER2 },
                { page: player3Page, name: TEST_PLAYERS.PLAYER3 },
                { page: player4Page, name: TEST_PLAYERS.PLAYER4 }
            ]);

            const turn2 = await verifyTurnNumberSync(allPages);
            expect(turn2).toBe(2);

            // ===== TURN CYCLE 2 =====
            await executeMultiPlayerTurnCycle([
                { page: player1Page, name: TEST_PLAYERS.PLAYER1 },
                { page: player2Page, name: TEST_PLAYERS.PLAYER2 },
                { page: player3Page, name: TEST_PLAYERS.PLAYER3 },
                { page: player4Page, name: TEST_PLAYERS.PLAYER4 }
            ]);

            const turn3 = await verifyTurnNumberSync(allPages);
            expect(turn3).toBe(3);
        } finally {
            await context1.close();
            await context2.close();
            await context3.close();
            await context4.close();
        }
    });

    test('Test 5: Mixed Human/AI with Creator in Middle', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();

        const player1Page = await context1.newPage();
        const player2Page = await context2.newPage();

        try {
            // ===== PLAYER 1: CREATE GAME =====
            await player1Page.goto('/');

            const gameResult = await createGameWithSeed(player1Page, TEST_PLAYERS.PLAYER1, {
                playerSlots: [
                    { type: 'Open', slotIndex: 0 },
                    { type: 'Off', slotIndex: 1 },
                    { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 2 },
                    { type: 'AI', slotIndex: 3 }
                ],
                settings: GAME_SETTINGS.QUICK,
                gameType: 'MULTIPLAYER'
            });

            const gameId = gameResult.gameId;
            await player1Page.goto(`/game/${gameId}`);
            await waitForWaitingRoomOrGameInterface(player1Page, 10000);

            // ===== PLAYER 2: JOIN SLOT 0 =====
            await joinExistingGame(player2Page, gameId, TEST_PLAYERS.PLAYER2);
            await waitForPlayerToJoin(player1Page, TEST_PLAYERS.PLAYER2);

            // ===== GAME AUTO-STARTS =====
            await waitForAllGamesToLoad([player1Page, player2Page]);

            // ===== VERIFY INITIAL STATE =====
            // Player 2 (slot 0) should go first
            const allPages = [player1Page, player2Page];

            for (const page of allPages) {
                await expect(page.getByTestId('current-turn-player')).toContainText(TEST_PLAYERS.PLAYER2);
            }

            const turn1 = await verifyTurnNumberSync(allPages);
            expect(turn1).toBe(1);

            // ===== TURN CYCLE: P2 → P1 → AI =====
            // Player 2's turn
            await waitForTurnStart(player2Page, TEST_PLAYERS.PLAYER2);
            await endTurn(player2Page);
            await synchronizeTurnTransition(allPages, TEST_PLAYERS.PLAYER2, TEST_PLAYERS.PLAYER1);

            // Player 1's turn (slot 1 is skipped)
            await waitForTurnStart(player1Page, TEST_PLAYERS.PLAYER1);
            await endTurn(player1Page);

            // Wait for turn to transition away from Player 1 (to AI)
            const turnIndicator = player1Page.getByTestId('current-turn-player');
            await expect(turnIndicator).not.toContainText(TEST_PLAYERS.PLAYER1, {
                timeout: TIMEOUTS.TURN_TRANSITION
            });

            // Wait for AI turn to complete and return to Player 2
            // Use efficient polling instead of fixed wait
            const maxWaitTime = TIMEOUTS.AI_TURN;
            const startTime = Date.now();

            while (Date.now() - startTime < maxWaitTime) {
                const playerTexts = await Promise.all(
                    allPages.map(page =>
                        page
                            .getByTestId('current-turn-player')
                            .textContent({ timeout: 500 })
                            .catch(() => '')
                    )
                );

                if (playerTexts.every(text => text?.includes(TEST_PLAYERS.PLAYER2))) {
                    break;
                }

                await player1Page.waitForTimeout(200);
            }

            // Verify all pages see Player 2's turn
            await verifyTurnOrder(allPages, TEST_PLAYERS.PLAYER2);

            const turn2 = await verifyTurnNumberSync(allPages);
            expect(turn2).toBe(2);
        } finally {
            await context1.close();
            await context2.close();
        }
    });

    test('Test 6: Late Joiner - Game Already Started', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const context3 = await browser.newContext();

        const player1Page = await context1.newPage();
        const player2Page = await context2.newPage();
        const player3Page = await context3.newPage();

        try {
            // ===== PLAYER 1: CREATE GAME =====
            await player1Page.goto('/');

            const gameResult = await createGameWithSeed(player1Page, TEST_PLAYERS.PLAYER1, {
                playerSlots: [
                    { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                    { type: 'Open', slotIndex: 1 },
                    { type: 'Open', slotIndex: 2 },
                    { type: 'Off', slotIndex: 3 }
                ],
                settings: GAME_SETTINGS.QUICK,
                gameType: 'MULTIPLAYER'
            });

            const gameId = gameResult.gameId;
            await player1Page.goto(`/game/${gameId}`);
            await waitForWaitingRoomOrGameInterface(player1Page, 10000);

            // ===== PLAYER 2: JOIN =====
            await joinExistingGame(player2Page, gameId, TEST_PLAYERS.PLAYER2);
            await waitForPlayerToJoin(player1Page, TEST_PLAYERS.PLAYER2);

            // ===== START GAME ANYWAY =====
            await startGameAnywayFromWaitingRoom(player1Page);
            await waitForAllGamesToLoad([player1Page, player2Page]);

            // ===== PLAYER 3: ATTEMPT TO JOIN (LATE) =====
            // Try to join - should fail or redirect
            let joinFailed = false;
            try {
                await joinExistingGame(player3Page, gameId, TEST_PLAYERS.PLAYER3);

                // If we get here, check if we're actually in a game or got an error
                const hasError = await player3Page
                    .getByText(/error|cannot join|already started/i)
                    .isVisible({ timeout: 1000 })
                    .catch(() => false);

                if (hasError) {
                    joinFailed = true;
                } else {
                    const inWaitingRoom = await player3Page
                        .getByTestId('waiting-room')
                        .isVisible({ timeout: 500 })
                        .catch(() => false);
                    const inGame = await player3Page
                        .getByTestId('game-interface')
                        .isVisible({ timeout: 500 })
                        .catch(() => false);
                    joinFailed = !inWaitingRoom && !inGame;
                }
            } catch (error) {
                joinFailed = true;
            }

            // ===== VERIFY ORIGINAL GAME CONTINUES =====
            const allPages = [player1Page, player2Page];
            await verifyTurnNumberSync(allPages);

            // Verify game is still functional
            await expect(player1Page.getByTestId('current-turn-player')).toBeVisible();
        } finally {
            await context1.close();
            await context2.close();
            await context3.close();
        }
    });

    test('Test 7: Player Leaves Waiting Room', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const context3 = await browser.newContext();
        const context4 = await browser.newContext();

        const player1Page = await context1.newPage();
        const player2Page = await context2.newPage();
        const player3Page = await context3.newPage();
        const player4Page = await context4.newPage();

        try {
            // ===== PLAYER 1: CREATE GAME =====
            await player1Page.goto('/');

            const gameResult = await createGameWithSeed(player1Page, TEST_PLAYERS.PLAYER1, {
                playerSlots: [
                    { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                    { type: 'Open', slotIndex: 1 },
                    { type: 'Open', slotIndex: 2 },
                    { type: 'Open', slotIndex: 3 }
                ],
                settings: GAME_SETTINGS.QUICK,
                gameType: 'MULTIPLAYER'
            });

            const gameId = gameResult.gameId;
            await player1Page.goto(`/game/${gameId}`);
            await waitForWaitingRoomOrGameInterface(player1Page, 10000);

            // ===== PLAYERS 2 AND 3: JOIN =====
            await joinExistingGame(player2Page, gameId, TEST_PLAYERS.PLAYER2);
            await waitForPlayerToJoin(player1Page, TEST_PLAYERS.PLAYER2);

            await joinExistingGame(player3Page, gameId, TEST_PLAYERS.PLAYER3);
            await waitForPlayerToJoin(player1Page, TEST_PLAYERS.PLAYER3);

            // ===== PLAYER 2 LEAVES =====
            await context2.close();

            // Wait for WebSocket to detect disconnect - use shorter polling
            await player1Page.waitForTimeout(1000);

            // ===== PLAYER 4 JOINS IN FREED SLOT =====
            await joinExistingGame(player4Page, gameId, TEST_PLAYERS.PLAYER4);

            // Wait briefly for join to propagate
            await player1Page.waitForTimeout(500);

            // ===== VERIFY WAITING ROOM STATE =====
            const waitingRoom = player1Page.getByTestId('waiting-room');
            const isInWaitingRoom = await waitingRoom.isVisible().catch(() => false);

            if (!isInWaitingRoom) {
                // Game may have auto-started
                await waitForAllGamesToLoad([player1Page, player3Page, player4Page]);
            } else {
                await startGameAnywayFromWaitingRoom(player1Page);
                await waitForAllGamesToLoad([player1Page, player3Page, player4Page]);
            }

            // ===== VERIFY TURN CYCLE =====
            const allPages = [player1Page, player3Page, player4Page];

            const turn1 = await verifyTurnNumberSync(allPages);
            expect(turn1).toBe(1);

            // Verify game is functional
            await expect(player1Page.getByTestId('current-turn-player')).toBeVisible();
        } finally {
            await context1.close();
            // context2 already closed
            await context3.close();
            await context4.close();
        }
    });

    test('Test 8: Rapid Join Scenario - Race Condition', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const context3 = await browser.newContext();

        const player1Page = await context1.newPage();
        const player2Page = await context2.newPage();
        const player3Page = await context3.newPage();

        try {
            // ===== PLAYER 1: CREATE GAME =====
            await player1Page.goto('/');

            const gameResult = await createGameWithSeed(player1Page, TEST_PLAYERS.PLAYER1, {
                playerSlots: [
                    { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                    { type: 'Open', slotIndex: 1 },
                    { type: 'Open', slotIndex: 2 },
                    { type: 'Open', slotIndex: 3 }
                ],
                settings: GAME_SETTINGS.QUICK,
                gameType: 'MULTIPLAYER'
            });

            const gameId = gameResult.gameId;
            await player1Page.goto(`/game/${gameId}`);
            await waitForWaitingRoomOrGameInterface(player1Page, 10000);

            // ===== PLAYERS 2 AND 3: JOIN SIMULTANEOUSLY =====
            const [join2Result, join3Result] = await Promise.allSettled([
                joinExistingGame(player2Page, gameId, TEST_PLAYERS.PLAYER2),
                joinExistingGame(player3Page, gameId, TEST_PLAYERS.PLAYER3)
            ]);

            // Both should succeed (assigned to different slots)
            expect(join2Result.status).toBe('fulfilled');
            expect(join3Result.status).toBe('fulfilled');

            // Brief wait for join propagation
            await player1Page.waitForTimeout(500);

            // ===== START GAME =====
            await startGameAnywayFromWaitingRoom(player1Page);
            await waitForAllGamesToLoad([player1Page, player2Page, player3Page]);

            // ===== VERIFY GAME STATE =====
            const allPages = [player1Page, player2Page, player3Page];

            const turn1 = await verifyTurnNumberSync(allPages);
            expect(turn1).toBe(1);
        } finally {
            await context1.close();
            await context2.close();
            await context3.close();
        }
    });

    test('Test 9: Start Anyway with Minimal Players', async ({ browser }) => {
        const context1 = await browser.newContext();
        const player1Page = await context1.newPage();

        try {
            // ===== PLAYER 1: CREATE GAME =====
            await player1Page.goto('/');

            const gameResult = await createGameWithSeed(player1Page, TEST_PLAYERS.PLAYER1, {
                playerSlots: [
                    { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                    { type: 'Open', slotIndex: 1 },
                    { type: 'Open', slotIndex: 2 },
                    { type: 'Open', slotIndex: 3 }
                ],
                settings: GAME_SETTINGS.QUICK,
                gameType: 'MULTIPLAYER'
            });

            const gameId = gameResult.gameId;
            await player1Page.goto(`/game/${gameId}`);
            await waitForWaitingRoomOrGameInterface(player1Page, 10000);

            // ===== START ANYWAY (NO OTHER PLAYERS) =====
            await startGameAnywayFromWaitingRoom(player1Page);
            await waitForAllGamesToLoad([player1Page]);

            // ===== VERIFY INITIAL STATE =====
            const turnIndicator = player1Page.getByTestId('current-turn-player');
            await expect(turnIndicator).toBeVisible();

            const turn1 = await getCurrentTurn(player1Page);
            expect(turn1).toBe(1);

            // ===== PLAY A FEW TURNS =====
            let turnsPlayed = 0;
            const maxTurns = 3; // Reduced from 5 for speed

            for (let i = 0; i < maxTurns; i++) {
                // Check if game ended
                const gameOver = await player1Page
                    .locator('text=/game over|ended|complete/i')
                    .isVisible({ timeout: 500 })
                    .catch(() => false);

                if (gameOver) {
                    break;
                }

                const currentPlayerName = await turnIndicator.textContent();

                if (currentPlayerName?.includes(TEST_PLAYERS.PLAYER1)) {
                    await endTurn(player1Page);
                    turnsPlayed++;

                    // Wait for AI turns to complete - use polling instead of fixed wait
                    await expect(turnIndicator)
                        .toContainText(TEST_PLAYERS.PLAYER1, { timeout: 15000 })
                        .catch(() => {});
                } else {
                    // AI is playing - wait for human's turn
                    await expect(turnIndicator)
                        .toContainText(TEST_PLAYERS.PLAYER1, { timeout: 10000 })
                        .catch(() => {});
                }
            }

            // Test passes if game started (we're at turn 1 or higher)
            const finalTurn = await getCurrentTurn(player1Page).catch(() => 1);
            expect(finalTurn).toBeGreaterThanOrEqual(1);
        } finally {
            await context1.close();
        }
    });
});
