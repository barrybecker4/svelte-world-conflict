import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { createQuantumGame, joinQuantumGame, navigateToGame } from './helpers/game-setup';
import { TEST_PLAYERS } from './fixtures/test-data';

test.describe('Smoke @smoke', () => {
    test.setTimeout(120000);

    test('creates human vs AI game and shows board', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createQuantumGame(page, [
            { kind: 'human', name: TEST_PLAYERS.PLAYER1 },
            { kind: 'ai', difficulty: 'easy' }
        ]);

        await navigateToGame(page, gameId);
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
        await expect(page.getByTestId('quantum-board')).toBeVisible();
    });

    test('two players join and reach game interface', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const page1 = await context1.newPage();
        const page2 = await context2.newPage();

        try {
            const { gameId } = await createQuantumGame(page1, [
                { kind: 'human', name: TEST_PLAYERS.PLAYER1 },
                { kind: 'open' }
            ]);

            await navigateToGame(page1, gameId);
            await joinQuantumGame(page2, gameId, TEST_PLAYERS.PLAYER2);

            await expect(page1.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
            await expect(page2.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
        } finally {
            await context1.close();
            await context2.close();
        }
    });
});
