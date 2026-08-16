import { test, expect } from './fixtures/base-test';
import { createWebHockeySoloViaApi, navigateToGame } from './helpers/game-setup';
import { expectArenaCanvasLaidOut } from 'e2e-shared/helpers/arenaCanvas';

test.describe('Smoke @smoke', () => {
    test.setTimeout(120000);

    test('creates human vs AI game and shows arena', async ({ page }) => {
        const { gameId } = await createWebHockeySoloViaApi(page, 'TestPilot');
        await navigateToGame(page, gameId);

        await expect(page.getByTestId('web-hockey-game')).toBeVisible({ timeout: 30000 });
        await expectArenaCanvasLaidOut(page);
    });
});
