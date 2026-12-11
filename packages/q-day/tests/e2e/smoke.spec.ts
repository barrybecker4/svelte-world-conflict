import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { createQDayGame, joinQDayGame, navigateToGame } from './helpers/game-setup';
import { TEST_PLAYERS } from './fixtures/test-data';

test.describe('Smoke @smoke', () => {
    test.setTimeout(120000);

    test('home screen loads', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);
        const nameGate = page.getByTestId('name-gate-screen');
        if (await nameGate.isVisible({ timeout: 5000 }).catch(() => false)) {
            await expect(nameGate).toHaveAttribute('data-hydrated', 'true', { timeout: 30000 });
            await page.getByTestId('player-name-input').fill(TEST_PLAYERS.PLAYER1);
            await page.getByTestId('player-name-submit').click();
        }
        await expect(page.getByTestId('home-screen')).toBeVisible({ timeout: 30000 });
        await expect(page.getByTestId('home-toy-banner')).toBeVisible();
        await expect(page.getByTestId('home-modes-blurb')).toBeVisible();
        await page.getByTestId('configure-new-game-btn').click();
        await expect(page.getByTestId('play-mode-config')).toBeVisible();
        await expect(page.getByTestId('mode-campaign')).toBeVisible();
        await expect(page.getByTestId('mode-practice')).toBeVisible();
        await expect(page.getByTestId('mode-lab')).toBeVisible();
        await expect(page.getByTestId('mode-coop')).toBeVisible();
    });

    test('lab how-to-play opens mode tutorial', async ({ page }) => {
        await page.goto('/lab');
        await expect(page.getByTestId('lab-page')).toBeVisible({ timeout: 30000 });
        await expect(page.getByTestId('lab-mode-chrome')).toBeVisible();
        await page.getByTestId('how-to-play-btn').click();
        await expect(page.getByTestId('instructions-modal')).toBeVisible();
        await expect(page.getByText('What the Lab is')).toBeVisible();
    });

    test('host creates game and waits in waiting room', async ({ page }) => {
        const { gameId } = await createQDayGame(page, TEST_PLAYERS.PLAYER1);
        await navigateToGame(page, gameId);
        await expect(page.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });
    });

    test('two humans join and reach game interface', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const page1 = await context1.newPage();
        const page2 = await context2.newPage();

        try {
            const { gameId } = await createQDayGame(page1, TEST_PLAYERS.PLAYER1);
            await navigateToGame(page1, gameId);
            await joinQDayGame(page2, gameId, TEST_PLAYERS.PLAYER2);

            await expect(page1.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });
            await page1.getByTestId('start-game-btn').click();

            await expect(page1.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
            await expect(page2.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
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

    test('new game id uses qd- prefix', async ({ request }) => {
        const response = await request.post('/api/game/new', {
            data: { playerName: 'ApiHost', maxPlayers: 2 }
        });
        expect(response.ok()).toBeTruthy();
        const body = (await response.json()) as { gameId?: string };
        expect(body.gameId).toMatch(/^qd-[a-f0-9]{12}$/);
    });
});
