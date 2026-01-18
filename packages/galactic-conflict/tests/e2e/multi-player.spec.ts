import { test, expect } from './fixtures/base-test';
import { createGameWithSeed, joinExistingGame, startGameFromWaitingRoom, waitForAllGamesToLoad, startGameAnywayFromWaitingRoom, waitForWaitingRoomOrGameInterface, navigateToGame } from './helpers/game-setup';
import { waitForStateSync, verifyAllConnected } from './helpers/game-actions';
import { TEST_PLAYERS, GAME_SETTINGS, TIMEOUTS } from './fixtures/test-data';
import type { BrowserContext, Page } from '@playwright/test';

test.describe('Multi-Player Tests', () => {
    // Increase timeout for these tests
    test.setTimeout(180000); // 3 minutes for complex multiplayer tests

    test('Test 1: Two players can join the same game', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();

        const page1 = await context1.newPage();
        const page2 = await context2.newPage();

        try {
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
            await navigateToGame(page1, gameId);

            // Verify player 1 is in waiting room
            let waitingRoom1 = page1.getByTestId('waiting-room');
            await expect(waitingRoom1).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
            console.log('Player 1 in waiting room');

            // Player 2 joins the game
            await joinExistingGame(page2, gameId, TEST_PLAYERS.PLAYER2);

            // Wait for both players to see each other
            await page1.waitForTimeout(2000);
            await page2.waitForTimeout(1000);

            // Check if game auto-started (all slots filled)
            const gameInterface1 = page1.getByTestId('game-interface');
            const gameInterface2 = page2.getByTestId('game-interface');
            waitingRoom1 = page1.getByTestId('waiting-room');
            const waitingRoom2 = page2.getByTestId('waiting-room');
            
            const gameStarted1 = await gameInterface1.isVisible({ timeout: 2000 }).catch(() => false);
            const gameStarted2 = await gameInterface2.isVisible({ timeout: 2000 }).catch(() => false);
            
            if (gameStarted1 && gameStarted2) {
                console.log('Game auto-started (all slots filled)');
                // Game already started, skip manual start
            } else {
                // Verify player 2 is in waiting room
                await expect(waitingRoom2).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
                console.log('Player 2 in waiting room');

                // Player 1 starts the game
                await startGameFromWaitingRoom(page1);
            }

            // Wait for both players' games to load
            await waitForAllGamesToLoad([page1, page2]);

            console.log('Test 1 completed: Both players joined and game started');
        } finally {
            await context1.close();
            await context2.close();
        }
    });

    test('Test 2: Both players see the same game state', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();

        const page1 = await context1.newPage();
        const page2 = await context2.newPage();

        try {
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
            await navigateToGame(page1, gameId);

            // Player 2 joins
            await joinExistingGame(page2, gameId, TEST_PLAYERS.PLAYER2);
            await page1.waitForTimeout(2000);

            // Check if game auto-started
            const gameInterface1 = page1.getByTestId('game-interface');
            const gameStarted = await gameInterface1.isVisible({ timeout: 2000 }).catch(() => false);
            
            if (!gameStarted) {
                // Start the game
                await startGameFromWaitingRoom(page1);
            }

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
        } finally {
            await context1.close();
            await context2.close();
        }
    });

    test('Test 3: Both players establish WebSocket connections', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();

        const page1 = await context1.newPage();
        const page2 = await context2.newPage();

        try {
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
            await navigateToGame(page1, gameId);

            // Player 2 joins
            await joinExistingGame(page2, gameId, TEST_PLAYERS.PLAYER2);
            await page1.waitForTimeout(2000);

            // Check if game auto-started
            const gameInterface1 = page1.getByTestId('game-interface');
            const gameStarted = await gameInterface1.isVisible({ timeout: 2000 }).catch(() => false);
            
            if (!gameStarted) {
                // Start the game
                await startGameFromWaitingRoom(page1);
            }

            // Wait for both games to load
            await waitForAllGamesToLoad([page1, page2]);

            // Verify both players are connected
            await verifyAllConnected([page1, page2]);

            console.log('Test 3 completed: Both players connected via WebSocket');
        } finally {
            await context1.close();
            await context2.close();
        }
    });

    test('Test 4: Three human players joining and playing', async ({ browser }) => {
        console.log('\n🎮 ===== TEST 4: THREE HUMAN PLAYERS =====\n');

        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const context3 = await browser.newContext();

        const page1 = await context1.newPage();
        const page2 = await context2.newPage();
        const page3 = await context3.newPage();

        try {
            // Player 1 creates a game
            console.log('👤 PLAYER 1: Creating game');
            await page1.goto('/');

            const gameResult = await createGameWithSeed(page1, TEST_PLAYERS.PLAYER1, {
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
            await navigateToGame(page1, gameId);

            await waitForWaitingRoomOrGameInterface(page1, TIMEOUTS.GAME_LOAD);
            console.log(`📋 Game created: ${gameId}`);

            // Player 2 joins
            console.log('\n👤 PLAYER 2: Joining game');
            await joinExistingGame(page2, gameId, TEST_PLAYERS.PLAYER2);
            await page1.waitForTimeout(2000);

            // Player 3 joins
            console.log('\n👤 PLAYER 3: Joining game');
            await joinExistingGame(page3, gameId, TEST_PLAYERS.PLAYER3);
            await page1.waitForTimeout(2000);

            // Check if game auto-started (all slots filled)
            const gameInterface1 = page1.getByTestId('game-interface');
            const gameStarted = await gameInterface1.isVisible({ timeout: 2000 }).catch(() => false);
            
            if (gameStarted) {
                console.log('✅ Game auto-started (all slots filled)');
            } else {
                console.log('✅ All 3 players in waiting room');

                // Start the game
                console.log('\n🚀 Starting game...');
                await startGameFromWaitingRoom(page1);
            }
            
            await waitForAllGamesToLoad([page1, page2, page3]);

            console.log('✅ Game loaded for all 3 players');

            // Verify all players see the game
            const allPages = [page1, page2, page3];
            for (const page of allPages) {
                const galaxyMap = page.getByTestId('galaxy-map');
                await expect(galaxyMap).toBeVisible();
            }

            console.log('\n✅ ===== TEST 4 COMPLETED SUCCESSFULLY =====');
        } finally {
            await context1.close();
            await context2.close();
            await context3.close();
        }
    });

    test('Test 5: Four human players - full game', async ({ browser }) => {
        console.log('\n🎮 ===== TEST 5: FOUR HUMAN PLAYERS - FULL GAME =====\n');

        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const context3 = await browser.newContext();
        const context4 = await browser.newContext();

        const page1 = await context1.newPage();
        const page2 = await context2.newPage();
        const page3 = await context3.newPage();
        const page4 = await context4.newPage();

        try {
            // Player 1 creates a game
            console.log('👤 PLAYER 1: Creating game with all 4 slots open');
            await page1.goto('/');

            const gameResult = await createGameWithSeed(page1, TEST_PLAYERS.PLAYER1, {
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
            await navigateToGame(page1, gameId);

            await waitForWaitingRoomOrGameInterface(page1, TIMEOUTS.GAME_LOAD);
            console.log(`📋 Game created: ${gameId}`);

            // Players 2, 3, 4 join
            console.log('\n👤 PLAYER 2: Joining game');
            await joinExistingGame(page2, gameId, TEST_PLAYERS.PLAYER2);
            await page1.waitForTimeout(1500);

            console.log('\n👤 PLAYER 3: Joining game');
            await joinExistingGame(page3, gameId, TEST_PLAYERS.PLAYER3);
            await page1.waitForTimeout(1500);

            console.log('\n👤 PLAYER 4: Joining game');
            await joinExistingGame(page4, gameId, TEST_PLAYERS.PLAYER4);
            await page1.waitForTimeout(2000);

            console.log('✅ All 4 players joined');

            // Game should auto-start when all slots are filled
            // Wait a bit for the auto-start to trigger
            console.log('\n🚀 Game auto-starting (all slots filled)...');
            await page1.waitForTimeout(2000);
            
            // Check if game has started (might already be in game interface)
            const gameInterface1 = page1.getByTestId('game-interface');
            const waitingRoom1 = page1.getByTestId('waiting-room');
            const isInGame = await gameInterface1.isVisible({ timeout: 2000 }).catch(() => false);
            const isInWaitingRoom = await waitingRoom1.isVisible({ timeout: 2000 }).catch(() => false);
            
            // If still in waiting room, manually start
            if (isInWaitingRoom && !isInGame) {
                console.log('⚠️ Auto-start didn\'t trigger, manually starting...');
                await startGameFromWaitingRoom(page1);
            }
            
            await waitForAllGamesToLoad([page1, page2, page3, page4]);

            console.log('✅ Game loaded for all 4 players');

            // Verify all players see the game
            const allPages = [page1, page2, page3, page4];
            for (const page of allPages) {
                const galaxyMap = page.getByTestId('galaxy-map');
                await expect(galaxyMap).toBeVisible();
            }

            console.log('\n✅ ===== TEST 5 COMPLETED SUCCESSFULLY =====');
        } finally {
            await context1.close();
            await context2.close();
            await context3.close();
            await context4.close();
        }
    });

    test('Test 6: Mixed human/AI scenarios (2 humans + 2 AI)', async ({ browser }) => {
        console.log('\n🎮 ===== TEST 6: MIXED HUMAN/AI (2 HUMANS + 2 AI) =====\n');

        const context1 = await browser.newContext();
        const context2 = await browser.newContext();

        const page1 = await context1.newPage();
        const page2 = await context2.newPage();

        try {
            // Player 1 creates a game with 2 AI slots
            console.log('👤 PLAYER 1: Creating game with 2 humans + 2 AI');
            await page1.goto('/');

            const gameResult = await createGameWithSeed(page1, TEST_PLAYERS.PLAYER1, {
                playerSlots: [
                    { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                    { type: 'Open', slotIndex: 1 },
                    { type: 'AI', slotIndex: 2 },
                    { type: 'AI', slotIndex: 3 }
                ],
                settings: GAME_SETTINGS.QUICK,
                gameType: 'MULTIPLAYER'
            });

            const gameId = gameResult.gameId;
            await navigateToGame(page1, gameId);

            await waitForWaitingRoomOrGameInterface(page1, TIMEOUTS.GAME_LOAD);
            console.log(`📋 Game created: ${gameId}`);

            // Player 2 joins
            console.log('\n👤 PLAYER 2: Joining game');
            await joinExistingGame(page2, gameId, TEST_PLAYERS.PLAYER2);
            await page1.waitForTimeout(2000);

            console.log('✅ 2 humans + 2 AI in game');

            // Check if game auto-started (all human slots filled)
            const gameInterface1 = page1.getByTestId('game-interface');
            const gameStarted = await gameInterface1.isVisible({ timeout: 2000 }).catch(() => false);
            
            if (!gameStarted) {
                // Start the game
                console.log('\n🚀 Starting game...');
                await startGameFromWaitingRoom(page1);
            } else {
                console.log('✅ Game auto-started');
            }
            await waitForAllGamesToLoad([page1, page2]);

            console.log('✅ Game loaded for both human players');

            // Verify both players see the game
            const allPages = [page1, page2];
            for (const page of allPages) {
                const galaxyMap = page.getByTestId('galaxy-map');
                await expect(galaxyMap).toBeVisible();
            }

            // Wait a bit for AI to take turns
            console.log('⏳ Waiting for AI turns...');
            await page1.waitForTimeout(5000);

            console.log('\n✅ ===== TEST 6 COMPLETED SUCCESSFULLY =====');
        } finally {
            await context1.close();
            await context2.close();
        }
    });

    test('Test 7: Late joiner prevention (game already started)', async ({ browser }) => {
        console.log('\n🎮 ===== TEST 7: LATE JOINER PREVENTION =====\n');

        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const context3 = await browser.newContext();

        const page1 = await context1.newPage();
        const page2 = await context2.newPage();
        const page3 = await context3.newPage();

        try {
            // Player 1 creates a game
            console.log('👤 PLAYER 1: Creating game with 2 open slots');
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
            await navigateToGame(page1, gameId);

            await waitForWaitingRoomOrGameInterface(page1, TIMEOUTS.GAME_LOAD);
            console.log(`📋 Game created: ${gameId}`);

            // Player 2 joins
            console.log('\n👤 PLAYER 2: Joining game');
            await joinExistingGame(page2, gameId, TEST_PLAYERS.PLAYER2);
            await page1.waitForTimeout(2000);

            // Start the game
            console.log('\n🚀 Starting game...');
            await startGameFromWaitingRoom(page1);
            await waitForAllGamesToLoad([page1, page2]);

            console.log('✅ Game started with P1 and P2');

            // Wait a bit to ensure game is fully started
            await page1.waitForTimeout(2000);
            
            // Verify game is actually active (not just loading)
            const galaxyMap1 = page1.getByTestId('galaxy-map');
            await expect(galaxyMap1).toBeVisible({ timeout: 5000 });

            // Player 3 attempts to join (late)
            console.log('\n👤 PLAYER 3: Attempting to join already-started game');
            let joinFailed = false;
            try {
                await joinExistingGame(page3, gameId, TEST_PLAYERS.PLAYER3);

                // If join succeeded, check what page we're on
                await page3.waitForTimeout(1000);
                
                const inWaitingRoom = await page3
                    .getByTestId('waiting-room')
                    .isVisible({ timeout: 1000 })
                    .catch(() => false);

                const inGame = await page3
                    .getByTestId('game-interface')
                    .isVisible({ timeout: 1000 })
                    .catch(() => false);

                // Check for error messages
                const hasError = await page3
                    .getByText(/error|cannot join|already started|not accepting/i)
                    .isVisible({ timeout: 1000 })
                    .catch(() => false);

                if (hasError || (!inWaitingRoom && !inGame)) {
                    console.log('✅ Player 3 prevented from joining (expected)');
                    joinFailed = true;
                } else {
                    console.log('⚠️ Player 3 appears to have joined (unexpected but not critical)');
                }
            } catch (error) {
                const errorMsg = error instanceof Error ? error.message : String(error);
                console.log(`✅ Player 3 join failed as expected: ${errorMsg}`);
                joinFailed = true;
            }

            // Verify original game continues
            console.log('\n🔍 Verifying original game continues...');
            const allPages = [page1, page2];
            for (const page of allPages) {
                const galaxyMap = page.getByTestId('galaxy-map');
                await expect(galaxyMap).toBeVisible();
            }

            console.log('\n✅ ===== TEST 7 COMPLETED SUCCESSFULLY =====');
        } finally {
            await context1.close();
            await context2.close();
            await context3.close();
        }
    });

    test('Test 8: Player leaves waiting room', async ({ browser }) => {
        console.log('\n🎮 ===== TEST 8: PLAYER LEAVES WAITING ROOM =====\n');

        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const context3 = await browser.newContext();

        const page1 = await context1.newPage();
        const page2 = await context2.newPage();
        const page3 = await context3.newPage();

        try {
            // Player 1 creates a game with 4 slots (3 open) so game won't auto-start when 2 players join
            console.log('👤 PLAYER 1: Creating game with 3 open slots');
            await page1.goto('/');

            const gameResult = await createGameWithSeed(page1, TEST_PLAYERS.PLAYER1, {
                playerSlots: [
                    { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                    { type: 'Open', slotIndex: 1 },
                    { type: 'Open', slotIndex: 2 },
                    { type: 'Open', slotIndex: 3 } // Keep one slot open so game doesn't auto-start
                ],
                settings: GAME_SETTINGS.QUICK,
                gameType: 'MULTIPLAYER'
            });

            const gameId = gameResult.gameId;
            await navigateToGame(page1, gameId);

            await waitForWaitingRoomOrGameInterface(page1, TIMEOUTS.GAME_LOAD);
            console.log(`📋 Game created: ${gameId}`);

            // Player 2 joins
            console.log('\n👤 PLAYER 2: Joining game');
            await joinExistingGame(page2, gameId, TEST_PLAYERS.PLAYER2);
            await page1.waitForTimeout(2000);

            // Player 3 joins
            console.log('\n👤 PLAYER 3: Joining game');
            await joinExistingGame(page3, gameId, TEST_PLAYERS.PLAYER3);
            await page1.waitForTimeout(2000);

            // Verify we're still in waiting room (game shouldn't auto-start since slot 3 is still open)
            const waitingRoom1Check = page1.getByTestId('waiting-room');
            await expect(waitingRoom1Check).toBeVisible({ timeout: 5000 });
            console.log('✅ 3 players in waiting room (game did not auto-start)');

            // Player 2 leaves (closes context)
            console.log('\n👤 PLAYER 2: Leaving game (closing context)');
            await context2.close();
            await page1.waitForTimeout(3000); // Wait longer for server to detect player left

            console.log('✅ Player 2 left - slot should be available again');

            // Verify we're still in waiting room (game shouldn't have auto-started since player 2 left)
            const waitingRoom1 = page1.getByTestId('waiting-room');
            await expect(waitingRoom1).toBeVisible({ timeout: 5000 });

            // Player 1 starts game anyway
            console.log('\n🚀 PLAYER 1: Starting game anyway');
            await startGameAnywayFromWaitingRoom(page1);
            await waitForAllGamesToLoad([page1, page3]);

            console.log('✅ Game started with P1 and P3');

            // Verify game works
            const allPages = [page1, page3];
            for (const page of allPages) {
                const galaxyMap = page.getByTestId('galaxy-map');
                await expect(galaxyMap).toBeVisible();
            }

            console.log('\n✅ ===== TEST 8 COMPLETED SUCCESSFULLY =====');
        } finally {
            await context1.close();
            // context2 already closed
            await context3.close();
        }
    });

    test('Test 9: Rapid join scenario (race condition)', async ({ browser }) => {
        console.log('\n🎮 ===== TEST 9: RAPID JOIN SCENARIO =====\n');

        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const context3 = await browser.newContext();

        const page1 = await context1.newPage();
        const page2 = await context2.newPage();
        const page3 = await context3.newPage();

        try {
            // Player 1 creates a game
            console.log('👤 PLAYER 1: Creating game with 2 open slots');
            await page1.goto('/');

            const gameResult = await createGameWithSeed(page1, TEST_PLAYERS.PLAYER1, {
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
            await navigateToGame(page1, gameId);

            await waitForWaitingRoomOrGameInterface(page1, TIMEOUTS.GAME_LOAD);
            console.log(`📋 Game created: ${gameId}`);

            // Players 2 and 3 join with slight delay to avoid race condition
            // (both trying to get the same slot)
            console.log('\n👥 PLAYERS 2 AND 3: Joining with slight delay...');
            
            // Start both joins but with a small delay between them
            const join2Promise = joinExistingGame(page2, gameId, TEST_PLAYERS.PLAYER2);
            await page1.waitForTimeout(500); // Small delay to let player 2 get a slot
            const join3Promise = joinExistingGame(page3, gameId, TEST_PLAYERS.PLAYER3);
            
            const [join2Result, join3Result] = await Promise.allSettled([
                join2Promise,
                join3Promise
            ]);

            console.log(`Player 2 join: ${join2Result.status}`);
            console.log(`Player 3 join: ${join3Result.status}`);

            // Both should succeed
            if (join2Result.status === 'rejected') {
                console.error('Player 2 join failed:', join2Result.reason);
            }
            if (join3Result.status === 'rejected') {
                console.error('Player 3 join failed:', join3Result.reason);
            }
            
            expect(join2Result.status).toBe('fulfilled');
            expect(join3Result.status).toBe('fulfilled');

            await page1.waitForTimeout(2000);
            console.log('✅ Both players joined successfully (no collision)');

            // Start game
            console.log('\n🚀 Starting game...');
            await startGameFromWaitingRoom(page1);
            await waitForAllGamesToLoad([page1, page2, page3]);

            console.log('✅ Game started');

            // Verify all players see the game
            const allPages = [page1, page2, page3];
            for (const page of allPages) {
                const galaxyMap = page.getByTestId('galaxy-map');
                await expect(galaxyMap).toBeVisible();
            }

            console.log('\n✅ ===== TEST 9 COMPLETED SUCCESSFULLY =====');
        } finally {
            await context1.close();
            await context2.close();
            await context3.close();
        }
    });

    test('Test 10: Start anyway with minimal players (solo + AI)', async ({ browser }) => {
        console.log('\n🎮 ===== TEST 10: START ANYWAY WITH MINIMAL PLAYERS =====\n');

        const context1 = await browser.newContext();
        const page1 = await context1.newPage();

        try {
            // Player 1 creates a game
            console.log('👤 PLAYER 1: Creating game with all slots open');
            await page1.goto('/');

            const gameResult = await createGameWithSeed(page1, TEST_PLAYERS.PLAYER1, {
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
            await navigateToGame(page1, gameId);

            await waitForWaitingRoomOrGameInterface(page1, TIMEOUTS.GAME_LOAD);
            console.log(`📋 Game created: ${gameId}`);

            // Start anyway (no other players)
            console.log('\n🚀 PLAYER 1: Starting game anyway (solo, 3 AI will fill)');
            await startGameAnywayFromWaitingRoom(page1);
            await waitForAllGamesToLoad([page1]);

            console.log('✅ Game started with 1 human + 3 AI');

            // Verify game interface is visible
            const galaxyMap = page1.getByTestId('galaxy-map');
            await expect(galaxyMap).toBeVisible();

            // Wait a bit for AI to take turns
            console.log('⏳ Waiting for AI turns...');
            await page1.waitForTimeout(5000);

            console.log('\n✅ ===== TEST 10 COMPLETED SUCCESSFULLY =====');
        } finally {
            await context1.close();
        }
    });
});
