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

    test('create options accept timed and first-to-N settings', async ({ request }) => {
        const timed = await request.post('/api/game/new', {
            data: {
                playerName: 'TimedHost',
                maxPlayers: 1,
                endCondition: 'timed',
                timedSeconds: 180,
                hintLevel: 'pulse'
            }
        });
        expect(timed.ok()).toBeTruthy();
        const timedBody = (await timed.json()) as {
            game?: { matchwise?: { endsAt?: number | null; settings?: { endCondition?: string; hintLevel?: string } } };
        };
        expect(timedBody.game?.matchwise?.settings?.endCondition).toBe('timed');
        expect(timedBody.game?.matchwise?.settings?.hintLevel).toBe('pulse');
        expect(typeof timedBody.game?.matchwise?.endsAt).toBe('number');

        const first = await request.post('/api/game/new', {
            data: {
                playerName: 'RaceHost',
                maxPlayers: 1,
                endCondition: 'firstToN',
                firstToN: 3,
                hintLevel: 'partial'
            }
        });
        expect(first.ok()).toBeTruthy();
        const firstBody = (await first.json()) as {
            game?: { matchwise?: { targetMatches?: number | null; settings?: { firstToN?: number } } };
        };
        expect(firstBody.game?.matchwise?.targetMatches).toBe(3);
        expect(firstBody.game?.matchwise?.settings?.firstToN).toBe(3);
    });

    test('home configure dialog exposes end condition and hint controls', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const nameInput = page.getByTestId('player-name-input');
        await expect(nameInput).toBeVisible({ timeout: 15000 });
        await expect(page.getByTestId('name-gate-screen')).toHaveAttribute('data-hydrated', 'true', {
            timeout: 15000
        });
        await nameInput.fill(TEST_PLAYERS.PLAYER1);
        await expect(nameInput).toHaveValue(TEST_PLAYERS.PLAYER1);
        // type="button" Continue — avoids pre-hydration native GET to /?name=...
        await page.getByTestId('player-name-submit').click();

        await expect(page.getByTestId('home-screen')).toBeVisible({ timeout: 15000 });
        await page.getByTestId('configure-new-game-btn').click();
        await expect(page.getByTestId('end-condition-select')).toBeVisible();
        await expect(page.getByTestId('hint-level-select')).toBeVisible();
        await page.getByTestId('end-condition-select').selectOption('timed');
        await expect(page.getByTestId('timed-seconds-select')).toBeVisible();
        await page.getByTestId('end-condition-select').selectOption('firstToN');
        await expect(page.getByTestId('first-to-n-select')).toBeVisible();
    });
});
