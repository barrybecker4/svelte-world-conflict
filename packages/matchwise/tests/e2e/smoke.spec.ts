import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import {
    enterLobbyWithName,
    expectLobbyRosterIncludes,
    gameCardLocator,
    waitForGameInLobby,
    waitForLobbySubscriptionReady
} from 'e2e-shared/helpers/lobbyNavigation';
import {
    createMatchwiseGame,
    joinMatchwiseGame,
    navigateToGame,
    startMatchwiseGame
} from './helpers/game-setup';
import { TEST_PLAYERS, GAME_SETTINGS } from './fixtures/test-data';

test.describe('Smoke @smoke', () => {
    test.setTimeout(120000);

    test('creates solo game and shows board', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createMatchwiseGame(page, TEST_PLAYERS.PLAYER1, GAME_SETTINGS.SOLO);
        await navigateToGame(page, gameId);

        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
        await expect(page.getByTestId('matchwise-board')).toBeVisible();
        await expect(page.getByTestId('scoreboard')).toBeVisible();
    });

    test('two players auto-start when lobby fills', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const page1 = await context1.newPage();
        const page2 = await context2.newPage();

        try {
            const { gameId } = await createMatchwiseGame(page1, TEST_PLAYERS.PLAYER1, GAME_SETTINGS.DUO);
            await navigateToGame(page1, gameId);
            await expect(page1.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });

            await joinMatchwiseGame(page2, gameId, TEST_PLAYERS.PLAYER2);

            await expect(page1.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
            await expect(page2.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
            await expect(page1.getByTestId('matchwise-board')).toBeVisible();
        } finally {
            await context1.close();
            await context2.close();
        }
    });

    test('host can start before lobby fills', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const page1 = await context1.newPage();
        const page2 = await context2.newPage();

        try {
            const { gameId } = await createMatchwiseGame(page1, TEST_PLAYERS.PLAYER1, { maxPlayers: 3 });
            await navigateToGame(page1, gameId);
            await joinMatchwiseGame(page2, gameId, TEST_PLAYERS.PLAYER2);
            await startMatchwiseGame(page1, gameId);

            await expect(page1.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
            await expect(page2.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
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
            const { gameId } = await createMatchwiseGame(page1, TEST_PLAYERS.PLAYER1, GAME_SETTINGS.DUO);
            await navigateToGame(page1, gameId);
            await enterLobbyWithName(page2, TEST_PLAYERS.PLAYER2);
            await waitForGameInLobby(page2, gameId);
            await waitForLobbySubscriptionReady(page2);
            await expectLobbyRosterIncludes(page2, gameId, TEST_PLAYERS.PLAYER1, 30000);
            await expect(gameCardLocator(page2, gameId).getByTestId('lobby-join-button')).toBeVisible();
            await joinMatchwiseGame(page2, gameId, TEST_PLAYERS.PLAYER2);
        } finally {
            await context1.close();
            await context2.close();
        }
    });

    test('open games returns { games } envelope', async ({ request }) => {
        const response = await request.get('/api/games/open');
        expect(response.ok()).toBeTruthy();
        const body = (await response.json()) as { games?: unknown };
        expect(body).toHaveProperty('games');
        expect(Array.isArray(body.games)).toBe(true);
    });

    test('new game id uses matchwise- prefix', async ({ request }) => {
        const response = await request.post('/api/game/new', {
            data: { playerName: 'ApiHost', maxPlayers: 2 }
        });
        expect(response.ok()).toBeTruthy();
        const body = (await response.json()) as { gameId?: string };
        expect(body.gameId).toMatch(/^matchwise-[a-f0-9]{12}$/);
    });

    test('solo create returns ACTIVE game', async ({ request }) => {
        const response = await request.post('/api/game/new', {
            data: { playerName: 'SoloHost', maxPlayers: 1 }
        });
        expect(response.ok()).toBeTruthy();
        const body = (await response.json()) as { game?: { status?: string } };
        expect(body.game?.status).toBe('ACTIVE');
    });
});
