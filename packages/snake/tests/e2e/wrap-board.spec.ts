import { test, expect } from './fixtures/base-test';
import { createSnakeSoloViaApi, navigateToGame } from './helpers/game-setup';
import { skipInstructions } from 'e2e-shared/helpers/instructions';

test.describe('Wrap board', () => {
    test.setTimeout(120000);

    test('API wrapBoard shows Wrap badge and wrap-board arena class', async ({ page }) => {
        const { gameId } = await createSnakeSoloViaApi(page, 'WrapPilot', { wrapBoard: true });
        await navigateToGame(page, gameId);

        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
        await expect(page.getByTestId('game-interface')).toHaveAttribute('data-wrap-board', 'true');
        await expect(page.getByTestId('wrap-mode-badge')).toBeVisible();
        await expect(page.getByTestId('arena-canvas')).toHaveClass(/wrap-board/);
    });

    test('UI wrap checkbox creates a wrap game', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const nameInput = page.getByTestId('player-name-input');
        if (await nameInput.isVisible({ timeout: 3000 }).catch(() => false)) {
            await nameInput.fill('WrapUI');
            await page.getByTestId('player-name-submit').click();
            await page.getByTestId('home-screen').waitFor({ state: 'visible', timeout: 10000 });
        }

        await page.getByTestId('configure-new-game-btn').click();

        await page.getByTestId('arena-settings').locator('summary').click();
        const wrap = page.getByTestId('wrap-checkbox');
        await expect(wrap).toBeVisible();
        await wrap.check();
        await expect(wrap).toBeChecked();

        // Ensure at least one AI so the match starts ACTIVE immediately.
        const playerHeading = page.getByRole('heading', { name: /Players \(\d+\/6\)/i });
        const headingText = (await playerHeading.textContent()) ?? '';
        const count = Number(/Players \((\d+)\//.exec(headingText)?.[1] ?? '1');
        if (count < 2) {
            await page.getByRole('button', { name: /\+ AI Snake/i }).click();
        }

        await page.getByTestId('create-game-button').click();
        const createName = page.getByTestId('player-name-input');
        if (await createName.isVisible({ timeout: 3000 }).catch(() => false)) {
            await createName.fill('WrapHost');
            await page.getByTestId('player-name-submit').click();
        }
        await page.waitForURL(/\/(game|play)\/.+/);

        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
        await expect(page.getByTestId('game-interface')).toHaveAttribute('data-wrap-board', 'true');
        await expect(page.getByTestId('wrap-mode-badge')).toBeVisible();
    });
});
