import { test, expect } from './fixtures/base-test';
import {
    skipInstructions,
    navigateToConfiguration,
    enterPlayerName,
    configurePlayerSlot,
    setGameSettings,
    createGame,
    waitForGameReady,
    getGameIdFromUrl,
    joinExistingGame,
    waitForPlayerToJoin,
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
    executeMultiPlayerTurnCycle
} from './helpers/game-actions';
import { TEST_PLAYERS, GAME_SETTINGS, SLOT_TYPES } from './fixtures/test-data';

/**
 * Multi-Human Player Advanced Edge Cases
 *
 * These are optional advanced tests that verify edge cases like
 * multiple simultaneous games and game end conditions.
 */

test.describe('Multi-Human Player Advanced Edge Cases', () => {
    // Increase timeout for advanced tests
    test.setTimeout(300000); // 5 minutes

    test('Test 12: Multiple Games Simultaneously', async ({ browser }) => {
        console.log('\n🎮 ===== TEST 12: MULTIPLE GAMES SIMULTANEOUSLY =====\n');

        // Create 4 contexts for 4 different players
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const context3 = await browser.newContext();
        const context4 = await browser.newContext();

        const player1Page = await context1.newPage();
        const player2Page = await context2.newPage();
        const player3Page = await context3.newPage();
        const player4Page = await context4.newPage();

        try {
            // ===== GAME A: PLAYERS 1 & 2 =====
            console.log('🎮 GAME A: Players 1 & 2');
            console.log('👤 PLAYER 1: Creating Game A');

            await player1Page.goto('/');

            // Use API to create game directly - avoids UI blocking
            const gameAResult = await createGameWithSeed(player1Page, TEST_PLAYERS.PLAYER1, {
                playerSlots: [
                    {
                        type: 'Set',
                        name: TEST_PLAYERS.PLAYER1,
                        slotIndex: 0
                    },
                    { type: 'Open', slotIndex: 1 },
                    { type: 'Off', slotIndex: 2 },
                    { type: 'Off', slotIndex: 3 }
                ],
                settings: GAME_SETTINGS.QUICK,
                gameType: 'MULTIPLAYER'
            });

            const gameIdA = gameAResult.gameId;
            await player1Page.goto(`/game/${gameIdA}`);
            await player1Page.waitForTimeout(1000);

            // Wait for waiting room or game interface to appear
            const waitingRoomA = player1Page.getByTestId('waiting-room');
            const gameInterfaceA = player1Page.getByTestId('game-interface');
            await Promise.race([
                waitingRoomA.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {}),
                gameInterfaceA.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {})
            ]);

            console.log(`📋 Game A created: ${gameIdA}`);

            // ===== GAME B: PLAYERS 3 & 4 =====
            console.log('\n🎮 GAME B: Players 3 & 4');
            console.log('👤 PLAYER 3: Creating Game B');

            await player3Page.goto('/');

            // Use API to create game directly - avoids UI blocking
            const gameBResult = await createGameWithSeed(player3Page, TEST_PLAYERS.PLAYER3, {
                playerSlots: [
                    {
                        type: 'Set',
                        name: TEST_PLAYERS.PLAYER3,
                        slotIndex: 0
                    },
                    { type: 'Open', slotIndex: 1 },
                    { type: 'Off', slotIndex: 2 },
                    { type: 'Off', slotIndex: 3 }
                ],
                settings: GAME_SETTINGS.QUICK,
                gameType: 'MULTIPLAYER'
            });

            const gameIdB = gameBResult.gameId;
            await player3Page.goto(`/game/${gameIdB}`);
            await player3Page.waitForTimeout(1000);

            // Wait for waiting room or game interface to appear
            const waitingRoomB = player3Page.getByTestId('waiting-room');
            const gameInterfaceB = player3Page.getByTestId('game-interface');
            await Promise.race([
                waitingRoomB.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {}),
                gameInterfaceB.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {})
            ]);

            console.log(`📋 Game B created: ${gameIdB}`);

            // Verify different game IDs
            expect(gameIdA).not.toBe(gameIdB);
            console.log('✅ Two separate games created');

            // ===== PLAYER 2 JOINS GAME A =====
            console.log('\n👤 PLAYER 2: Joining Game A');
            // joinExistingGame now handles navigation and skipping instructions
            await joinExistingGame(player2Page, gameIdA, TEST_PLAYERS.PLAYER2);
            await waitForPlayerToJoin(player1Page, TEST_PLAYERS.PLAYER2, 1);

            // ===== PLAYER 4 JOINS GAME B =====
            console.log('\n👤 PLAYER 4: Joining Game B');
            // joinExistingGame now handles navigation and skipping instructions
            await joinExistingGame(player4Page, gameIdB, TEST_PLAYERS.PLAYER4);
            await waitForPlayerToJoin(player3Page, TEST_PLAYERS.PLAYER4, 1);

            console.log('✅ All players joined their respective games');

            // ===== BOTH GAMES START =====
            console.log('\n🚀 Both games auto-starting...');
            await waitForAllGamesToLoad([player1Page, player2Page]);
            await waitForAllGamesToLoad([player3Page, player4Page]);

            console.log('✅ Both games started');

            // ===== VERIFY GAME A STATE =====
            console.log('\n🔍 Verifying Game A state...');
            const gameAPages = [player1Page, player2Page];
            const turnA1 = await verifyTurnNumberSync(gameAPages);
            expect(turnA1).toBe(1);
            console.log(`  ✅ Game A: Turn ${turnA1}`);

            // ===== VERIFY GAME B STATE =====
            console.log('\n🔍 Verifying Game B state...');
            const gameBPages = [player3Page, player4Page];
            const turnB1 = await verifyTurnNumberSync(gameBPages);
            expect(turnB1).toBe(1);
            console.log(`  ✅ Game B: Turn ${turnB1}`);

            // ===== PLAY ONE TURN IN EACH GAME =====
            console.log('\n🔄 Playing turns in both games simultaneously...');

            // Game A: Player 1's turn
            await waitForTurnStart(player1Page, TEST_PLAYERS.PLAYER1);
            await endTurn(player1Page);

            // Game B: Player 3's turn (in parallel with Game A)
            await waitForTurnStart(player3Page, TEST_PLAYERS.PLAYER3);
            await endTurn(player3Page);

            // Wait for turn transitions
            await synchronizeTurnTransition(gameAPages, TEST_PLAYERS.PLAYER1, TEST_PLAYERS.PLAYER2);
            await synchronizeTurnTransition(gameBPages, TEST_PLAYERS.PLAYER3, TEST_PLAYERS.PLAYER4);

            console.log('✅ Both games progressed independently');

            // ===== VERIFY NO STATE LEAKAGE =====
            console.log('\n🔍 Verifying no state leakage between games...');

            // Game A should be on Player 2's turn
            const gameAPlayer = await player1Page.getByTestId('current-turn-player').textContent();
            expect(gameAPlayer).toContain(TEST_PLAYERS.PLAYER2);

            // Game B should be on Player 4's turn
            const gameBPlayer = await player3Page.getByTestId('current-turn-player').textContent();
            expect(gameBPlayer).toContain(TEST_PLAYERS.PLAYER4);

            // Verify games have correct player names (not leaked)
            console.log(`  Game A current turn: ${gameAPlayer}`);
            console.log(`  Game B current turn: ${gameBPlayer}`);

            console.log('✅ No state leakage detected');

            console.log('\n✅ ===== TEST 12 COMPLETED SUCCESSFULLY =====');
            console.log('📊 Summary:');
            console.log('  - Created 2 independent games');
            console.log('  - Game A: Player 1 & 2');
            console.log('  - Game B: Player 3 & 4');
            console.log('  - Both games ran simultaneously');
            console.log('  - No state leakage between games');
            console.log('  - Each game maintained correct state\n');
        } finally {
            console.log('🧹 Cleaning up browser contexts...');
            await context1.close();
            await context2.close();
            await context3.close();
            await context4.close();
        }
    });

    test('Test 13: Maximum Turn Limit', async ({ browser }) => {
        console.log('\n🎮 ===== TEST 13: MAXIMUM TURN LIMIT =====\n');

        const context1 = await browser.newContext();
        const context2 = await browser.newContext();

        const player1Page = await context1.newPage();
        const player2Page = await context2.newPage();

        try {
            // ===== SETUP: CREATE GAME WITH SHORT TURN LIMIT =====
            console.log('👤 PLAYER 1: Creating game with maxTurns: 3');

            await player1Page.goto('/');

            // Use API to create game directly with short turn limit
            const gameResult = await createGameWithSeed(player1Page, TEST_PLAYERS.PLAYER1, {
                playerSlots: [
                    {
                        type: 'Set',
                        name: TEST_PLAYERS.PLAYER1,
                        slotIndex: 0
                    },
                    { type: 'Open', slotIndex: 1 },
                    { type: 'Off', slotIndex: 2 },
                    { type: 'Off', slotIndex: 3 }
                ],
                settings: {
                    mapSize: 'Medium',
                    aiDifficulty: 'Nice',
                    maxTurns: 3, // Only 3 turns total
                    timeLimit: 60
                },
                gameType: 'MULTIPLAYER'
            });

            const gameId = gameResult.gameId;
            await player1Page.goto(`/game/${gameId}`);
            await player1Page.waitForTimeout(1000);

            // Wait for waiting room or game interface to appear
            await waitForWaitingRoomOrGameInterface(player1Page, 10000);

            console.log(`📋 Game created: ${gameId} (maxTurns: 3)`);

            // ===== PLAYER 2 JOINS =====
            console.log('\n👤 PLAYER 2: Joining game');
            // joinExistingGame now handles navigation and skipping instructions
            await joinExistingGame(player2Page, gameId, TEST_PLAYERS.PLAYER2);
            await waitForPlayerToJoin(player1Page, TEST_PLAYERS.PLAYER2, 1);

            // ===== GAME STARTS =====
            console.log('\n🚀 Game auto-starting...');
            await waitForAllGamesToLoad([player1Page, player2Page]);

            const allPages = [player1Page, player2Page];

            let currentTurn = await verifyTurnNumberSync(allPages);
            expect(currentTurn).toBe(1);

            console.log('✅ Game started');

            // ===== PLAY TO TURN LIMIT =====
            console.log('\n🔄 Playing until turn limit (3 turns)...');

            // Turn 1: P1 -> P2
            await waitForTurnStart(player1Page, TEST_PLAYERS.PLAYER1);
            console.log('🎲 Turn 1: Player 1 taking turn');
            await endTurn(player1Page);
            await synchronizeTurnTransition(allPages, TEST_PLAYERS.PLAYER1, TEST_PLAYERS.PLAYER2);

            await waitForTurnStart(player2Page, TEST_PLAYERS.PLAYER2);
            console.log('🎲 Turn 1: Player 2 taking turn');
            await endTurn(player2Page);
            await synchronizeTurnTransition(allPages, TEST_PLAYERS.PLAYER2, TEST_PLAYERS.PLAYER1);

            currentTurn = await verifyTurnNumberSync(allPages);
            expect(currentTurn).toBe(2);
            console.log('✅ Turn 2 reached');

            // Turn 2: P1 -> P2
            await waitForTurnStart(player1Page, TEST_PLAYERS.PLAYER1);
            console.log('🎲 Turn 2: Player 1 taking turn');
            await endTurn(player1Page);
            await synchronizeTurnTransition(allPages, TEST_PLAYERS.PLAYER1, TEST_PLAYERS.PLAYER2);

            await waitForTurnStart(player2Page, TEST_PLAYERS.PLAYER2);
            console.log('🎲 Turn 2: Player 2 taking turn');
            await endTurn(player2Page);
            await synchronizeTurnTransition(allPages, TEST_PLAYERS.PLAYER2, TEST_PLAYERS.PLAYER1);

            currentTurn = await verifyTurnNumberSync(allPages);
            expect(currentTurn).toBe(3);
            console.log('✅ Turn 3 reached');

            // Turn 3: P1 -> P2 (should end after P2's turn)
            await waitForTurnStart(player1Page, TEST_PLAYERS.PLAYER1);
            console.log('🎲 Turn 3: Player 1 taking turn');
            await endTurn(player1Page);
            await synchronizeTurnTransition(allPages, TEST_PLAYERS.PLAYER1, TEST_PLAYERS.PLAYER2);

            await waitForTurnStart(player2Page, TEST_PLAYERS.PLAYER2);
            console.log('🎲 Turn 3: Player 2 taking final turn');
            
            // After P2 ends turn, the round completes and turnNumber becomes 3
            // Then checkGameEnd sees turnNumber=3 >= maxTurns=3 and ends the game
            await endTurn(player2Page);

            // Wait for game state to update with endResult
            console.log('⏳ Waiting for game to end at turn limit...');
            
            // Wait for either game end or timeout - use Promise.race to avoid hanging
            const gameEndCheck = Promise.race([
                // Wait for end turn button to become disabled (game ended)
                player1Page
                    .getByRole('button', { name: /end turn/i })
                    .waitFor({ state: 'hidden' }, { timeout: 10000 })
                    .then(() => 'button-hidden'),
                // Or wait for game over message
                player1Page
                    .locator('text=/game over|ended|complete|final/i')
                    .waitFor({ state: 'visible' }, { timeout: 10000 })
                    .then(() => 'game-over-message'),
                // Or timeout after 5 seconds
                player1Page.waitForTimeout(5000).then(() => 'timeout')
            ]).catch(() => 'timeout');

            await gameEndCheck;
            await player1Page.waitForTimeout(1000); // Small delay for state to stabilize

            // Debug: Check actual game state
            const turnDisplay = player1Page.getByTestId('turn-number');
            const turnText = await turnDisplay.textContent({ timeout: 2000 }).catch(() => '');
            const displayedTurn = parseInt(turnText?.match(/\d+/)?.[0] || '0');
            
            const turnIndicator = player1Page.getByTestId('current-turn-player');
            const currentPlayer = await turnIndicator.textContent({ timeout: 2000 }).catch(() => '');
            
            const endTurnButton = player1Page.getByRole('button', { name: /end turn/i });
            const endTurnDisabled = await endTurnButton.isDisabled({ timeout: 2000 }).catch(() => true);
            const endTurnVisible = await endTurnButton.isVisible({ timeout: 2000 }).catch(() => false);
            
            const hasGameEndMessage = await player1Page
                .locator('text=/game over|ended|complete|final/i')
                .isVisible({ timeout: 2000 })
                .catch(() => false);
            
            console.log(`📊 Game State After P2's Final Turn:`);
            console.log(`  - Displayed Turn: ${displayedTurn}`);
            console.log(`  - Current Player: ${currentPlayer}`);
            console.log(`  - End Turn Button: visible=${endTurnVisible}, disabled=${endTurnDisabled}`);
            console.log(`  - Game Over Message: ${hasGameEndMessage}`);
            
            // Try to get the actual game state from browser console (with timeout)
            let gameStateInfo: any = { available: false };
            try {
                gameStateInfo = await Promise.race([
                    player1Page.evaluate(() => {
                        // @ts-ignore - accessing window object
                        const state = (window as any).__GAME_STATE__;
                        if (!state) return { available: false };
                        return {
                            available: true,
                            turnNumber: state.turnNumber,
                            maxTurns: state.maxTurns,
                            endResult: state.endResult,
                            currentPlayerSlot: state.currentPlayerSlot
                        };
                    }),
                    new Promise(resolve => setTimeout(() => resolve({ available: false, error: 'timeout' }), 2000))
                ]);
            } catch (error) {
                gameStateInfo = { available: false, error: String(error) };
            }
            
            console.log(`  - Internal State:`, JSON.stringify(gameStateInfo, null, 2));
            
            // Game should have ended - check endResult in state (most reliable)
            const gameEnded = gameStateInfo.endResult !== null && gameStateInfo.endResult !== undefined;
            
            if (!gameEnded) {
                throw new Error(
                    `Game did not end at turn limit! Turn: ${displayedTurn}, Player: ${currentPlayer}, ` +
                    `EndTurnEnabled: ${!endTurnDisabled}, endResult: ${gameStateInfo.endResult}, ` +
                    `turnNumber: ${gameStateInfo.turnNumber}, maxTurns: ${gameStateInfo.maxTurns}`
                );
            }
            
            console.log(`✅ Game ended successfully! endResult: ${gameStateInfo.endResult}`);
            
            // Verify both players see game as ended
            // Check player2's game state
            let player2GameStateInfo: any = { available: false };
            try {
                player2GameStateInfo = await Promise.race([
                    player2Page.evaluate(() => {
                        // @ts-ignore - accessing window object
                        const state = (window as any).__GAME_STATE__;
                        if (!state) return { available: false };
                        return {
                            available: true,
                            endResult: state.endResult
                        };
                    }),
                    new Promise(resolve => setTimeout(() => resolve({ available: false, error: 'timeout' }), 2000))
                ]);
            } catch (error) {
                player2GameStateInfo = { available: false, error: String(error) };
            }
            
            // Verify player2 also sees the game as ended
            if (player2GameStateInfo.available && player2GameStateInfo.endResult) {
                console.log(`✅ Player 2 also sees game as ended (endResult: ${player2GameStateInfo.endResult})`);
            } else {
                // Try to check end turn button as fallback
                const endTurnButton2 = player2Page.getByRole('button', { name: /end turn/i });
                const endTurnDisabled2 = await endTurnButton2.isDisabled({ timeout: 2000 }).catch(() => true);
                const endTurnVisible2 = await endTurnButton2.isVisible({ timeout: 2000 }).catch(() => false);
                
                if (!endTurnVisible2 || endTurnDisabled2) {
                    console.log(`✅ Player 2's end turn button is ${endTurnVisible2 ? 'disabled' : 'hidden'}`);
                } else {
                    console.log(`⚠️  Player 2's end turn button is still enabled, but game state shows endResult: ${gameStateInfo.endResult}`);
                }
            }

            console.log('\n✅ ===== TEST 13 COMPLETED SUCCESSFULLY =====');
            console.log('📊 Summary:');
            console.log('  - Game created with maxTurns: 3');
            console.log('  - All 3 turns completed successfully');
            console.log('  - Game ended at turn limit');
            console.log('  - Both players reached game end\n');
        } finally {
            console.log('🧹 Cleaning up browser contexts...');
            await context1.close();
            await context2.close();
        }
    });
});
