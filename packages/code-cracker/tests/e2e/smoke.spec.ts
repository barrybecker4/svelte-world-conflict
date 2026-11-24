import type { Page } from '@playwright/test';
import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { createCodeCrackerGame, joinCodeCrackerGame, navigateToGame } from './helpers/game-setup';
import { TEST_PLAYERS } from './fixtures/test-data';

async function lockSecretViaUi(page: Page, positions = 4): Promise<void> {
    for (let i = 0; i < positions; i++) {
        await page.getByTestId(`secret-slot-${i}`).click();
        await page.getByTestId(`palette-${i % 4}`).click();
    }
    await page.getByTestId('lock-secret').click();
}

test.describe('Smoke @smoke', () => {
    test.setTimeout(120000);

    test('host creates game and waits in waiting room', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createCodeCrackerGame(page, TEST_PLAYERS.PLAYER1, {
            withAiGuesser: false
        });
        await navigateToGame(page, gameId);
        await expect(page.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });
        await expect(page.getByTestId('start-game-btn')).toBeVisible();
    });

    test('host+AI create auto-starts into play view', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createCodeCrackerGame(page, TEST_PLAYERS.PLAYER1, {
            withAiGuesser: true
        });
        await navigateToGame(page, gameId);
        await expect(page.getByTestId('game-play')).toBeVisible({ timeout: 30000 });
        await expect(page.getByTestId('secret-bar')).toBeVisible();
        await expect(page.getByTestId('setup-notice')).toBeVisible();
        await expect(page.getByTestId('play-headline')).toHaveText('Master');
        await expect(page.getByTestId('nav-secret-status')).toHaveCount(0);

        await lockSecretViaUi(page);
        await expect(page.getByTestId('setup-notice')).toHaveCount(0);
        await expect(page.getByTestId('secret-locked')).toBeVisible();
    });

    test('host start anyway fills open seat with AI', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createCodeCrackerGame(page, TEST_PLAYERS.PLAYER1, {
            withAiGuesser: false
        });
        await navigateToGame(page, gameId);
        await expect(page.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });
        await page.getByTestId('start-game-btn').click();
        await expect(page.getByTestId('game-play')).toBeVisible({ timeout: 30000 });
        await expect(page.getByTestId('secret-bar')).toBeVisible();
        await expect(page.getByTestId('setup-notice')).toBeVisible();
        await expect(page.getByTestId('play-headline')).toHaveText('Master');
        await expect(page.getByTestId('nav-secret-status')).toHaveCount(0);
    });

    test('two humans fill lobby and auto-start', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const page1 = await context1.newPage();
        const page2 = await context2.newPage();

        try {
            await page1.goto('/');
            await skipInstructions(page1);
            const { gameId } = await createCodeCrackerGame(page1, TEST_PLAYERS.PLAYER1, {
                withAiGuesser: false
            });
            await navigateToGame(page1, gameId);
            await expect(page1.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });

            await joinCodeCrackerGame(page2, gameId, TEST_PLAYERS.PLAYER2);

            await expect(page1.getByTestId('game-play')).toBeVisible({ timeout: 30000 });
            await expect(page2.getByTestId('game-play')).toBeVisible({ timeout: 30000 });

            // Host is Master: secret editor above columns
            await expect(page1.getByTestId('secret-bar')).toBeVisible();
            await expect(page1.getByTestId('setup-notice')).toBeVisible();
            await expect(page1.getByTestId('play-headline')).toHaveText('Master');
            await expect(page1.getByTestId('nav-secret-status')).toHaveCount(0);

            // Joiner is Guesser: status in nav, no secret-bar / setup-notice
            await expect(page2.getByTestId('secret-bar')).toHaveCount(0);
            await expect(page2.getByTestId('setup-notice')).toHaveCount(0);
            await expect(page2.getByTestId('play-headline')).toHaveText('Guesser');
            await expect(page2.getByTestId('nav-secret-status')).toBeVisible();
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

    test('new game id uses cc- prefix', async ({ request }) => {
        const response = await request.post('/api/game/new', {
            data: {
                seats: [
                    { kind: 'human', name: 'ApiHost' },
                    { kind: 'ai', difficulty: 'easy' }
                ],
                masterSlotIndex: 0
            }
        });
        expect(response.ok()).toBeTruthy();
        const body = (await response.json()) as { gameId?: string };
        expect(body.gameId).toMatch(/^cc-[a-f0-9]{12}$/);
    });
});
