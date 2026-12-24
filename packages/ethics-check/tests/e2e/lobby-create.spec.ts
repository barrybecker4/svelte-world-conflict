import { test, expect } from './fixtures/base-test';
import { TEST_PLAYERS } from './fixtures/test-data';

test.describe('Ethics Check lobby create', () => {
    test('empty lobby Create game opens a clickable new-game dialog', async ({ page }) => {
        await page.addInitScript(name => {
            localStorage.setItem('echeck_player_name', name);
        }, TEST_PLAYERS.PLAYER1);
        await page.route('**/api/games/open', async route => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({ games: [] })
            });
        });

        await page.goto('/?view=lobby');
        await expect(page.getByText('No games available')).toBeVisible({ timeout: 15_000 });
        await expect(page.getByRole('button', { name: TEST_PLAYERS.PLAYER1 })).toBeVisible();
        await page.getByRole('button', { name: 'Create game', exact: true }).click();

        const dialog = page.getByTestId('new-game-dialog');
        await expect(dialog).toBeVisible();
        await expect(page.getByTestId('new-game-rating-everyone')).toBeChecked();
        await expect(page.getByTestId('new-game-rating-teen')).toBeChecked();
        await expect(page.getByTestId('new-game-rating-mature')).toBeChecked();
        await expect(page.getByTestId('new-game-rating-risque')).not.toBeChecked();
        const hittable = await dialog.evaluate(el => {
            const rect = el.getBoundingClientRect();
            const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
            return !!top && (el === top || el.contains(top));
        });
        expect(hittable).toBe(true);

        await page.getByTestId('preview-cards-button').click();
        const preview = page.getByTestId('dilemma-preview-dialog');
        await expect(preview).toBeVisible();
        const previewHittable = await preview.evaluate(el => {
            const rect = el.getBoundingClientRect();
            const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
            return !!top && (el === top || el.contains(top));
        });
        expect(previewHittable).toBe(true);
    });
});
