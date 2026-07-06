import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import {
    enterLobbyWithName,
    expectLobbyRosterIncludes,
    gameCardLocator,
    waitForGameInLobby,
    waitForLobbySubscriptionReady
} from 'e2e-shared/helpers/lobbyNavigation';
import { createBoggleGame, joinBoggleGame, navigateToGame, startBoggleGame } from './helpers/game-setup';
import { TEST_PLAYERS, GAME_SETTINGS } from './fixtures/test-data';

test.describe('Smoke @smoke', () => {
    test.setTimeout(120000);

    test('creates solo game and shows board', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createBoggleGame(page, TEST_PLAYERS.PLAYER1, GAME_SETTINGS.SOLO);
        await navigateToGame(page, gameId);

        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
        await expect(page.getByTestId('boggle-board')).toBeVisible();
    });

    test('two players join, host starts, board visible', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const page1 = await context1.newPage();
        const page2 = await context2.newPage();

        try {
            const { gameId } = await createBoggleGame(page1, TEST_PLAYERS.PLAYER1, GAME_SETTINGS.DUO);
            await navigateToGame(page1, gameId);
            await joinBoggleGame(page2, gameId, TEST_PLAYERS.PLAYER2);
            await startBoggleGame(page1, gameId);

            await expect(page1.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
            await expect(page2.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
            await expect(page1.getByTestId('boggle-board')).toBeVisible();
        } finally {
            await context1.close();
            await context2.close();
        }
    });

    test('lobby lists a game created by another player', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const page1 = await context1.newPage();
        const page2 = await context2.newPage();

        try {
            const { gameId } = await createBoggleGame(page1, TEST_PLAYERS.PLAYER1, GAME_SETTINGS.DUO);
            await navigateToGame(page1, gameId);
            await enterLobbyWithName(page2, TEST_PLAYERS.PLAYER2);
            await waitForGameInLobby(page2, gameId);
            await waitForLobbySubscriptionReady(page2);
            await expectLobbyRosterIncludes(page2, gameId, TEST_PLAYERS.PLAYER1, 30000);
            await expect(gameCardLocator(page2, gameId).getByTestId('lobby-join-button')).toBeVisible();
            await joinBoggleGame(page2, gameId, TEST_PLAYERS.PLAYER2);
        } finally {
            await context1.close();
            await context2.close();
        }
    });

    test('two players auto-start when lobby fills, both leave waiting room', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const page1 = await context1.newPage();
        const page2 = await context2.newPage();

        try {
            const { gameId } = await createBoggleGame(page1, TEST_PLAYERS.PLAYER1, GAME_SETTINGS.DUO);
            await navigateToGame(page1, gameId);
            await expect(page1.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });

            await joinBoggleGame(page2, gameId, TEST_PLAYERS.PLAYER2);

            await expect(page1.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
            await expect(page2.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
            await expect(page1.getByTestId('boggle-board')).toBeVisible();
            await expect(page2.getByTestId('boggle-board')).toBeVisible();
        } finally {
            await context1.close();
            await context2.close();
        }
    });
});
