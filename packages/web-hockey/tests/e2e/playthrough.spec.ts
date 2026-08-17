import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { dragOnLocator } from 'e2e-shared/helpers/arenaCanvas';
import { createWebHockeySoloViaApi, navigateToGame } from './helpers/game-setup';

test.describe('Playthrough @prod-playthrough', () => {
    test.setTimeout(90000);

    test('human vs AI play reaches result overlay', async ({ page }) => {
        const { gameId } = await createWebHockeySoloViaApi(page, 'TestPilot', { scoreTo: 3 });
        await skipInstructions(page);
        await navigateToGame(page, gameId);
        await expect(page.getByTestId('web-hockey-game')).toBeVisible({ timeout: 30000 });

        const canvas = page.getByTestId('arena-canvas');
        await expect(canvas).toBeVisible();
        await canvas.click();
        await page.waitForTimeout(4500);

        const overlay = page.getByTestId('result-overlay');
        for (let i = 0; i < 8; i++) {
            if (await overlay.isVisible().catch(() => false)) break;
            await dragOnLocator(page, canvas, 2);
        }

        if (!(await overlay.isVisible().catch(() => false))) {
            const resign = page.getByTestId('resign-button');
            await expect(resign).toBeVisible({ timeout: 10000 });
            await resign.click();
            await page.getByRole('dialog').getByRole('button', { name: 'Resign' }).click();
        }

        await expect(overlay).toBeVisible({ timeout: 15000 });
        await expect(overlay).toContainText(/wins!|idle|Match over|no players/i);
    });
});
