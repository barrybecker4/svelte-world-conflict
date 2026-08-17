import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { createCapablancaGame, navigateToGame } from './helpers/game-setup';
import { TEST_PLAYERS } from './fixtures/test-data';

test.describe('Playthrough @prod-playthrough', () => {
    test.setTimeout(90000);

    test('human vs easy AI resigns to a finished result', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createCapablancaGame(page, [
            { kind: 'human', name: TEST_PLAYERS.PLAYER1 },
            { kind: 'ai', difficulty: 'easy' }
        ]);
        await navigateToGame(page, gameId);
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });

        const squares = page.locator('button.square');
        await expect(squares).toHaveCount(80, { timeout: 15000 });
        // White (slot 0) is flipped: pawns sit on the second row from the bottom.
        await squares.nth(64).click();
        await page.waitForTimeout(250);
        await squares.nth(54).click();
        await page.waitForTimeout(2000);

        await page.getByTestId('resign-btn').click();
        await page.getByRole('dialog').getByRole('button', { name: 'Resign' }).click();

        const overlay = page.getByRole('button', { name: 'Dismiss result' });
        await expect(overlay).toBeVisible({ timeout: 15000 });
        await expect(overlay).toContainText(/White wins!|Black wins!|Draw!/);
    });
});
