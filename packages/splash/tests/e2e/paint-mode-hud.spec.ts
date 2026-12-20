import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { createSplashSoloViaApi, navigateToGame } from './helpers/game-setup';

test.describe('Paint mode HUD', () => {
    test.setTimeout(120000);

    test('phone viewport can switch Build/Destroy without opening the side panel', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });

        const { gameId } = await createSplashSoloViaApi(page, 'HudPilot', { matchMinutes: 1 });
        await skipInstructions(page);
        await navigateToGame(page, gameId);
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
        await expect(page.getByTestId('side-panel-toggle')).toBeVisible();

        const panelToggle = page.getByTestId('paint-mode-toggle');
        await expect(panelToggle).not.toBeInViewport();

        const hudToggle = page.getByTestId('hud-paint-mode-toggle');
        await expect(hudToggle).toBeVisible();
        await expect(hudToggle).toBeInViewport();
        await expect(page.getByTestId('hud-paint-mode-build')).toHaveAttribute('aria-pressed', 'true');

        const destroy = page.getByTestId('hud-paint-mode-destroy');
        await expect(destroy).toBeEnabled({ timeout: 10000 });
        await destroy.click();

        await expect(destroy).toHaveAttribute('aria-pressed', 'true');
        await expect(page.getByTestId('hud-paint-mode-build')).toHaveAttribute('aria-pressed', 'false');
        await expect(panelToggle).not.toBeInViewport();
    });
});
