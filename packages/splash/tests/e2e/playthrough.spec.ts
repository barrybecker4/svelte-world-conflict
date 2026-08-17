import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { createSplashSoloViaApi, navigateToGame } from './helpers/game-setup';

test.describe('Playthrough @prod-playthrough', () => {
    test.setTimeout(120000);

    test('human vs AI play reaches result overlay', async ({ page }) => {
        const { gameId } = await createSplashSoloViaApi(page, 'TestPilot', { matchMinutes: 1 });
        await skipInstructions(page);
        await navigateToGame(page, gameId);
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });

        const canvas = page.getByTestId('arena-canvas');
        await expect(canvas).toBeVisible({ timeout: 15000 });

        const box = await canvas.boundingBox();
        if (box) {
            for (let i = 0; i < 8; i++) {
                const x0 = box.x + box.width * (0.35 + i * 0.03);
                const y0 = box.y + box.height * 0.45;
                await page.mouse.move(x0, y0);
                await page.mouse.down();
                await page.mouse.move(x0 + 40, y0 + 30, { steps: 4 });
                await page.mouse.up();
                await page.waitForTimeout(200);
            }
        }

        await expect(page.getByTestId('result-overlay')).toBeVisible({ timeout: 90000 });
        await expect(page.getByTestId('winner-banner')).toBeVisible();
    });
});
