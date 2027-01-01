import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { createFermiGame, navigateToGame } from './helpers/game-setup';
import { TEST_PLAYERS, GAME_SETTINGS } from './fixtures/test-data';

test.describe('Playthrough @prod-playthrough', () => {
    test.setTimeout(120000);

    test('solo one-round game reaches Game over', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createFermiGame(page, TEST_PLAYERS.PLAYER1, GAME_SETTINGS.SOLO);
        await navigateToGame(page, gameId);
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
        await expect(page.getByRole('button', { name: 'Submit estimate' })).toBeVisible({ timeout: 15000 });

        await page.getByRole('button', { name: 'Submit estimate' }).click();

        const ready = page.getByRole('button', { name: 'Ready to Reveal' });
        const dwell = page.getByRole('button', { name: 'Ready to Continue' });
        const winner = page.locator('.game-over-winner');
        await expect(ready.or(dwell).or(winner)).toBeVisible({ timeout: 15000 });
        if (await ready.isVisible()) {
            await ready.click();
        }
        await expect(dwell.or(winner)).toBeVisible({ timeout: 15000 });
        if (await dwell.isVisible()) {
            await dwell.click();
        }

        await expect(winner).toBeVisible({ timeout: 15000 });
        await expect(winner).toContainText(/wins!|tie for the win!/);
    });
});
