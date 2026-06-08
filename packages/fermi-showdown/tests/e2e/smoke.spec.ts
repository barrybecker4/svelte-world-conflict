import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { createFermiGame, joinFermiGame, navigateToGame } from './helpers/game-setup';
import { TEST_PLAYERS, GAME_SETTINGS } from './fixtures/test-data';

test.describe('Smoke @smoke', () => {
    test.setTimeout(120000);

    test('creates solo game and shows playing interface', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createFermiGame(page, TEST_PLAYERS.PLAYER1, GAME_SETTINGS.SOLO);
        await navigateToGame(page, gameId);

        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
    });

    test('two players join and reach game interface', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const page1 = await context1.newPage();
        const page2 = await context2.newPage();

        try {
            const { gameId } = await createFermiGame(page1, TEST_PLAYERS.PLAYER1, GAME_SETTINGS.DUO);
            await navigateToGame(page1, gameId);
            await joinFermiGame(page2, gameId, TEST_PLAYERS.PLAYER2);

            await expect(page1.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
            await expect(page2.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
        } finally {
            await context1.close();
            await context2.close();
        }
    });
});
