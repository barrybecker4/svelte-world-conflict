import { test, expect } from './fixtures/base-test';
import {
    createGameWithSeed,
    joinExistingGame,
    startGameFromWaitingRoom,
    waitForAllGamesToLoad,
    startGameAnywayFromWaitingRoom,
    waitForWaitingRoomOrGameInterface,
    navigateToGame
} from './helpers/game-setup';
import { waitForStateSync } from './helpers/game-actions';
import { TEST_PLAYERS, GAME_SETTINGS, TIMEOUTS } from './fixtures/test-data';

test.describe('Multi-Player Tests', () => {
    test.setTimeout(180000);

    test('Test 1: Two players can join the same game', async ({ browser }) => {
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

            await expect(page1.getByTestId('waiting-room')).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });

            await joinExistingGame(page2, gameId, TEST_PLAYERS.PLAYER2);

            await page1.waitForTimeout(3000);
            await page2.waitForTimeout(3000);

            const gameInterface1 = page1.getByTestId('game-interface');
            const gameInterface2 = page2.getByTestId('game-interface');
            const gameStarted1 = await gameInterface1.isVisible({ timeout: 5000 }).catch(() => false);
            const gameStarted2 = await gameInterface2.isVisible({ timeout: 5000 }).catch(() => false);

            if (gameStarted1 || gameStarted2) {
                await waitForAllGamesToLoad([page1, page2]);
            } else {
                await startGameFromWaitingRoom(page1);
                await waitForAllGamesToLoad([page1, page2]);
            }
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

            const board1 = page1.getByTestId('game-board');
            const board2 = page2.getByTestId('game-board');
            await expect(board1).toBeVisible();
            await expect(board2).toBeVisible();
        } finally {
            await context1.close();
            await context2.close();
        }
    });

    test('Test 3: Three human players joining and playing', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const context3 = await browser.newContext();
        const page1 = await context1.newPage();
        const page2 = await context2.newPage();
        const page3 = await context3.newPage();

        try {
            await page1.goto('/');

            const gameResult = await createGameWithSeed(page1, TEST_PLAYERS.PLAYER1, {
                playerSlots: [
                    { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                    { type: 'Open', slotIndex: 1 },
                    { type: 'Open', slotIndex: 2 },
                    { type: 'Disabled', slotIndex: 3 }
                ],
                settings: GAME_SETTINGS.QUICK
            });

            const gameId = gameResult.gameId;
            await navigateToGame(page1, gameId);
            await waitForWaitingRoomOrGameInterface(page1, TIMEOUTS.GAME_LOAD);

            await joinExistingGame(page2, gameId, TEST_PLAYERS.PLAYER2);
            await page1.waitForTimeout(1000);
            await joinExistingGame(page3, gameId, TEST_PLAYERS.PLAYER3);

            const gameInterface1 = page1.getByTestId('game-interface');
            const gameStarted = await gameInterface1.isVisible({ timeout: 2000 }).catch(() => false);

            if (!gameStarted) {
                await startGameFromWaitingRoom(page1);
            }
            await waitForAllGamesToLoad([page1, page2, page3]);

            for (const page of [page1, page2, page3]) {
                await expect(page.getByTestId('game-board')).toBeVisible();
            }
        } finally {
            await context1.close();
            await context2.close();
            await context3.close();
        }
    });

    test('Test 4: Four human players - full game', async ({ browser }) => {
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

            const gameResult = await createGameWithSeed(page1, TEST_PLAYERS.PLAYER1, {
                playerSlots: [
                    { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                    { type: 'Open', slotIndex: 1 },
                    { type: 'Open', slotIndex: 2 },
                    { type: 'Open', slotIndex: 3 }
                ],
                settings: GAME_SETTINGS.QUICK
            });

            const gameId = gameResult.gameId;
            await navigateToGame(page1, gameId);
            await waitForWaitingRoomOrGameInterface(page1, TIMEOUTS.GAME_LOAD);

            await joinExistingGame(page2, gameId, TEST_PLAYERS.PLAYER2);
            await joinExistingGame(page3, gameId, TEST_PLAYERS.PLAYER3);
            await joinExistingGame(page4, gameId, TEST_PLAYERS.PLAYER4);

            await Promise.all([
                page1.waitForTimeout(3000),
                page2.waitForTimeout(3000),
                page3.waitForTimeout(3000),
                page4.waitForTimeout(3000)
            ]);

            const gameInterface1 = page1.getByTestId('game-interface');
            const waitingRoom1 = page1.getByTestId('waiting-room');
            const isInGame = await gameInterface1.isVisible({ timeout: 5000 }).catch(() => false);
            const isInWaitingRoom = await waitingRoom1.isVisible({ timeout: 2000 }).catch(() => false);

            if (isInGame) {
                await waitForAllGamesToLoad([page1, page2, page3, page4]);
            } else if (isInWaitingRoom) {
                await startGameFromWaitingRoom(page1);
                await waitForAllGamesToLoad([page1, page2, page3, page4]);
            } else {
                await waitForAllGamesToLoad([page1, page2, page3, page4]);
            }

            for (const page of [page1, page2, page3, page4]) {
                await expect(page.getByTestId('game-board')).toBeVisible();
            }
        } finally {
            await context1.close();
            await context2.close();
            await context3.close();
            await context4.close();
        }
    });

    test('Test 5: Mixed human/AI (2 humans + 2 AI)', async ({ browser }) => {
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
                    { type: 'AI', slotIndex: 2 },
                    { type: 'AI', slotIndex: 3 }
                ],
                settings: GAME_SETTINGS.QUICK
            });

            const gameId = gameResult.gameId;
            await navigateToGame(page1, gameId);
            await waitForWaitingRoomOrGameInterface(page1, TIMEOUTS.GAME_LOAD);

            await joinExistingGame(page2, gameId, TEST_PLAYERS.PLAYER2);

            const gameInterface1 = page1.getByTestId('game-interface');
            if (!(await gameInterface1.isVisible({ timeout: 2000 }).catch(() => false))) {
                await startGameFromWaitingRoom(page1);
            }
            await waitForAllGamesToLoad([page1, page2]);

            await expect(page1.getByTestId('game-board')).toBeVisible();
            await expect(page2.getByTestId('game-board')).toBeVisible();
        } finally {
            await context1.close();
            await context2.close();
        }
    });

    test('Test 6: Late joiner prevention (game already started)', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const context3 = await browser.newContext();
        const page1 = await context1.newPage();
        const page2 = await context2.newPage();
        const page3 = await context3.newPage();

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

            await startGameFromWaitingRoom(page1);
            await waitForAllGamesToLoad([page1, page2]);
            await waitForStateSync([page1, page2]);

            await expect(page1.getByTestId('game-board')).toBeVisible({ timeout: 5000 });

            let joinFailed = false;
            try {
                await joinExistingGame(page3, gameId, TEST_PLAYERS.PLAYER3);
            } catch {
                joinFailed = true;
            }

            expect(joinFailed).toBe(true);

            await expect(page1.getByTestId('game-board')).toBeVisible();
            await expect(page2.getByTestId('game-board')).toBeVisible();
        } finally {
            await context1.close();
            await context2.close();
            await context3.close();
        }
    });

    test('Test 7: Player leaves waiting room then start anyway', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const context3 = await browser.newContext();
        const page1 = await context1.newPage();
        const page2 = await context2.newPage();
        const page3 = await context3.newPage();

        try {
            await page1.goto('/');

            const gameResult = await createGameWithSeed(page1, TEST_PLAYERS.PLAYER1, {
                playerSlots: [
                    { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                    { type: 'Open', slotIndex: 1 },
                    { type: 'Open', slotIndex: 2 },
                    { type: 'Open', slotIndex: 3 }
                ],
                settings: GAME_SETTINGS.QUICK
            });

            const gameId = gameResult.gameId;
            await navigateToGame(page1, gameId);
            await waitForWaitingRoomOrGameInterface(page1, TIMEOUTS.GAME_LOAD);

            await joinExistingGame(page2, gameId, TEST_PLAYERS.PLAYER2);
            await joinExistingGame(page3, gameId, TEST_PLAYERS.PLAYER3);

            await expect(page1.getByTestId('waiting-room')).toBeVisible({ timeout: 5000 });

            await context2.close();
            await page1.waitForTimeout(3000);

            await expect(page1.getByTestId('waiting-room')).toBeVisible({ timeout: 5000 });

            await startGameAnywayFromWaitingRoom(page1);
            await waitForAllGamesToLoad([page1, page3]);

            await expect(page1.getByTestId('game-board')).toBeVisible();
            await expect(page3.getByTestId('game-board')).toBeVisible();
        } finally {
            await context1.close();
            await context3.close();
        }
    });

    test('Test 8: Rapid join (two players, different slots)', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const context3 = await browser.newContext();
        const page1 = await context1.newPage();
        const page2 = await context2.newPage();
        const page3 = await context3.newPage();

        try {
            await page1.goto('/');

            const gameResult = await createGameWithSeed(page1, TEST_PLAYERS.PLAYER1, {
                playerSlots: [
                    { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                    { type: 'Open', slotIndex: 1 },
                    { type: 'Open', slotIndex: 2 },
                    { type: 'Disabled', slotIndex: 3 }
                ],
                settings: GAME_SETTINGS.QUICK
            });

            const gameId = gameResult.gameId;
            await navigateToGame(page1, gameId);
            await waitForWaitingRoomOrGameInterface(page1, TIMEOUTS.GAME_LOAD);

            const join2Promise = joinExistingGame(page2, gameId, TEST_PLAYERS.PLAYER2);
            await page1.waitForTimeout(500);
            const join3Promise = joinExistingGame(page3, gameId, TEST_PLAYERS.PLAYER3);

            const [r2, r3] = await Promise.allSettled([join2Promise, join3Promise]);
            expect(r2.status).toBe('fulfilled');
            expect(r3.status).toBe('fulfilled');

            await waitForStateSync([page1, page2, page3]);
            await startGameFromWaitingRoom(page1);
            await waitForAllGamesToLoad([page1, page2, page3]);

            for (const page of [page1, page2, page3]) {
                await expect(page.getByTestId('game-board')).toBeVisible();
            }
        } finally {
            await context1.close();
            await context2.close();
            await context3.close();
        }
    });

    test('Test 9: Start anyway with minimal players (2 players)', async ({ browser }) => {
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
            await waitForWaitingRoomOrGameInterface(page1, TIMEOUTS.GAME_LOAD);

            await joinExistingGame(page2, gameId, TEST_PLAYERS.PLAYER2);

            const gameInterface1 = page1.getByTestId('game-interface');
            if (!(await gameInterface1.isVisible({ timeout: 3000 }).catch(() => false))) {
                await startGameAnywayFromWaitingRoom(page1);
            }
            await waitForAllGamesToLoad([page1, page2]);

            await expect(page1.getByTestId('game-board')).toBeVisible();
            await expect(page2.getByTestId('game-board')).toBeVisible();
        } finally {
            await context1.close();
            await context2.close();
        }
    });
});
