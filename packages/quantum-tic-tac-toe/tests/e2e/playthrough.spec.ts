import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { createQuantumGame, navigateToGame } from './helpers/game-setup';
import { TEST_PLAYERS } from './fixtures/test-data';

test.describe('Playthrough @prod-playthrough', () => {
    test.setTimeout(60000);

    test('human vs easy AI resigns to a finished result', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createQuantumGame(page, [
            { kind: 'human', name: TEST_PLAYERS.PLAYER1 },
            { kind: 'ai', difficulty: 'easy' }
        ]);
        await navigateToGame(page, gameId);
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });

        await page.getByTestId('resign-btn').click();
        await page.getByRole('dialog').getByRole('button', { name: 'Resign' }).click();

        await expect(page.locator('.g-status .result')).toBeVisible({ timeout: 15000 });
        await expect(page.locator('.g-status .result')).toHaveText(/won|Draw|wins|lose/i);
    });
});
