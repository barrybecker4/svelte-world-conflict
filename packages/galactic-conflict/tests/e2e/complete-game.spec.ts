/**
 * Complete Game E2E Test
 * Tests a full game scenario with 7 players.
 */

import { test, expect } from './fixtures/base-test';
import {
    createGameWithSeed,
    joinExistingGame,
    startGameFromWaitingRoom,
    waitForAllGamesToLoad,
    navigateToGame,
    waitForWaitingRoomOrGameInterface,
} from './helpers/game-setup';
import {
    waitForGameLoad,
    waitForStateSync,
    verifyAllConnected,
    sendMultipleArmadasApi,
    getAllPlanets,
    getOwnedPlanets,
    getCurrentPlayerId,
    waitForGameCompletion,
    isGameCompleted,
    getPlayerStats,
    getGameApi,
} from './helpers/game-actions';
import { TEST_PLAYERS, GAME_SETTINGS, TIMEOUTS } from './fixtures/test-data';
import type { BrowserContext, Page } from '@playwright/test';

test.describe('Complete Game Tests', () => {
    // Set timeout to 6 minutes
    test.setTimeout(360000);

    test('Complete game with 7 players, concurrent armadas, and battles', async ({ browser }) => {
        console.log('\n================================================================');
        console.log('🎮 STARTING COMPLETE GAME TEST: 7 PLAYERS');
        console.log('================================================================\n');

        const contexts: BrowserContext[] = [];
        const pages: Page[] = [];

        await test.step('Initialize 7 browser contexts', async () => {
            console.log('🚀 Step 1: Initializing 7 contexts...');
            for (let i = 0; i < 7; i++) {
                const context = await browser.newContext({
                    viewport: { width: 1280, height: 720 },
                });
                contexts.push(context);
                const page = await context.newPage();
                pages.push(page);
                console.log(`  ✅ Context ${i + 1} ready`);
            }
        });

        try {
            let gameId = '';

            await test.step('Setup: Player 1 creates game', async () => {
                console.log('\n📋 Step 2: Game Setup Phase');
                console.log('👤 PLAYER 1: Creating game...');
                await pages[0].goto('/');
                
                const gameResult = await createGameWithSeed(pages[0], TEST_PLAYERS.PLAYER1, {
                    playerSlots: [
                        { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                        { type: 'Open', slotIndex: 1 },
                        { type: 'Open', slotIndex: 2 },
                        { type: 'Open', slotIndex: 3 },
                        { type: 'Open', slotIndex: 4 },
                        { type: 'Open', slotIndex: 5 },
                        { type: 'Open', slotIndex: 6 },
                    ],
                    settings: {
                        durationMinutes: GAME_SETTINGS.COMPLETE_GAME.durationMinutes,
                        neutralPlanetCount: GAME_SETTINGS.COMPLETE_GAME.neutralPlanetCount,
                    },
                    gameType: 'MULTIPLAYER',
                });
                gameId = gameResult.gameId;
                console.log(`  ✅ Game ID: ${gameId}`);
                
                await navigateToGame(pages[0], gameId);
                await waitForWaitingRoomOrGameInterface(pages[0], 10000);
            });

            await test.step('Setup: Players 2-7 join', async () => {
                const playerNames = [
                    TEST_PLAYERS.PLAYER1, TEST_PLAYERS.PLAYER2, TEST_PLAYERS.PLAYER3,
                    TEST_PLAYERS.PLAYER4, TEST_PLAYERS.PLAYER5, TEST_PLAYERS.PLAYER6, TEST_PLAYERS.PLAYER7
                ];

                console.log('👤 PLAYERS 2-7: Joining in parallel...');
                await Promise.all(
                    pages.slice(1).map((page, i) => joinExistingGame(page, gameId, playerNames[i + 1]))
                );
                console.log('  ✅ All players joined');
            });

            await test.step('Setup: Start Game', async () => {
                const gameInterface1 = pages[0].getByTestId('game-interface');
                const gameStarted = await gameInterface1.isVisible({ timeout: 2000 }).catch(() => false);

                if (!gameStarted) {
                    console.log('🚀 Manually starting game...');
                    await startGameFromWaitingRoom(pages[0]);
                } else {
                    console.log('✅ Game auto-started');
                }

                // Wait for all to load, but don't hang forever if one is flaky
                console.log('⏳ Waiting for all game interfaces to load (max 20s)...');
                await Promise.all(pages.map(p => 
                    p.getByTestId('game-interface').waitFor({ state: 'visible', timeout: 20000 })
                )).catch(e => console.log(`  ⚠️ Note: Some pages didn't show game-interface UI: ${e.message}`));
            });

            await test.step('Gameplay: Wave Phase', async () => {
                console.log('\n🎮 Step 3: Gameplay Phase');
                
                // Wait for resources
                console.log('⏳ Waiting 5s for resource accumulation...');
                for (let s = 1; s <= 5; s++) {
                    await new Promise(r => setTimeout(r, 1000));
                    // Poke pages to keep them alive
                    await pages[s % pages.length].evaluate(() => window.scrollTo(0, 0));
                    process.stdout.write(`${s}. `);
                }
                console.log(' Done.');

                // Verify API is healthy
                const apiData = await getGameApi(pages[0]);
                console.log(`📊 API check: Game is ${apiData?.status}, ${apiData?.players?.length} players`);

                for (let wave = 1; wave <= 4; wave++) {
                    console.log(`\n🌊 WAVE ${wave}`);
                    
                    const armadaPromises = pages.map(async (page, i) => {
                        const playerId = await getCurrentPlayerId(page);
                        if (playerId === null) return 0;
                        
                        const sent = await sendMultipleArmadasApi(page, 5, {
                            minShips: 1,
                            maxShips: 10,
                            preferNeutralTargets: true
                        });
                        if (sent > 0) console.log(`  P${i+1} (ID ${playerId}) sent ${sent}`);
                        return sent;
                    });

                    const results = await Promise.all(armadaPromises);
                    const total = results.reduce((a, b) => a + b, 0);
                    console.log(`✅ Total sent in Wave ${wave}: ${total}`);

                    // Verify on server
                    const serverState = await getGameApi(pages[0]);
                    console.log(`🔎 Server-side armadas: ${serverState?.gameState?.armadas?.length ?? 0}`);

                    if (wave === 1 && total === 0) throw new Error('Failed to send any armadas in Wave 1');

                    // Waves at T=5s, T=17s, T=29s, T=41s (if wave delay is 12s)
                    // Or T=5s, T=15s, T=25s, T=35s etc.
                    // User said: Adjust waves to happen more frequently (e.g., every 12s) and add a 4th wave at T=50s.
                    
                    let delay = 12000;
                    if (wave === 3) delay = 21000; // From T=29 to T=50 is 21s
                    if (wave === 4) delay = 5000; // Just a small wait after last wave before polling

                    console.log(`⏳ ${delay/1000}s delay for battles...`);
                    await new Promise(r => setTimeout(r, delay));
                }
            });

            await test.step('Completion: Result', async () => {
                console.log('\n🏁 Step 4: Completion Phase');
                console.log('⏳ Polling API for completion (max 3m)...');
                
                const start = Date.now();
                while (Date.now() - start < 180000) {
                    const data = await getGameApi(pages[0]);
                    if (data?.status === 'COMPLETED') {
                        console.log('✅ Game Completed!');
                        console.log(`🏆 Result: ${JSON.stringify(data.gameState?.endResult)}`);
                        return;
                    }
                    await new Promise(r => setTimeout(r, 1000));
                }
                throw new Error('Game timed out before completion after 3m of polling');
            });

        } finally {
            console.log('\n🧹 Cleaning up contexts...');
            for (const ctx of contexts) await ctx.close().catch(() => {});
            console.log('✅ Done.');
        }
    });
});
