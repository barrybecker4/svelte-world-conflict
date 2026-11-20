import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { holdKeys, tapKey } from 'e2e-shared/helpers/arenaCanvas';
import { createTankBattleSoloViaApi, navigateToGame } from './helpers/game-setup';
import type { Page } from '@playwright/test';

async function openSidePanelIfNeeded(page: Page): Promise<void> {
    const resign = page.getByTestId('resign-btn');
    if (await resign.isVisible().catch(() => false)) {
        return;
    }
    const toggle = page.getByTestId('side-panel-toggle');
    if (await toggle.isVisible().catch(() => false)) {
        await toggle.click();
        await page.waitForTimeout(400);
    }
}

test.describe('Playthrough @prod-playthrough', () => {
    test.setTimeout(90000);

    test('human vs AI play reaches result overlay', async ({ page }) => {
        const { gameId } = await createTankBattleSoloViaApi(page, 'TestPilot');
        await skipInstructions(page);
        await navigateToGame(page, gameId);
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });

        const canvas = page.getByTestId('arena-canvas');
        await expect(canvas).toBeVisible();
        await canvas.click();
        await page.waitForTimeout(3500);

        await holdKeys(page, ['ArrowUp', 'ArrowLeft'], 1200);
        await tapKey(page, ' ', 4, 180);
        await holdKeys(page, ['ArrowUp', 'ArrowRight'], 1200);
        await tapKey(page, ' ', 4, 180);

        const overlay = page.getByRole('button', { name: 'Dismiss result' });
        if (!(await overlay.isVisible().catch(() => false))) {
            await openSidePanelIfNeeded(page);
            const resign = page.getByTestId('resign-btn');
            if (await resign.isVisible().catch(() => false)) {
                await resign.click();
                await page.getByRole('dialog').getByRole('button', { name: 'Resign', exact: true }).click();
            } else {
                await page.request.post(`/api/game/${gameId}/resign`, {
                    data: { slotIndex: 0 }
                });
            }
        }

        await expect(overlay).toBeVisible({ timeout: 15000 });
        await expect(overlay).toContainText(/wins!|Draw!|idle/i);
    });
});
