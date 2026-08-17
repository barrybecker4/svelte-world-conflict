import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { holdKeys, tapKey } from 'e2e-shared/helpers/arenaCanvas';
import { createSpaceWarSoloViaApi, navigateToGame } from './helpers/game-setup';

test.describe('Playthrough @prod-playthrough', () => {
    test.setTimeout(120000);

    test('human vs AI play reaches result overlay', async ({ page }) => {
        const { gameId } = await createSpaceWarSoloViaApi(page, 'TestPilot', { matchMinutes: 1 });
        await skipInstructions(page);
        await navigateToGame(page, gameId);
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });

        const canvas = page.getByLabel('Space War arena');
        await expect(canvas).toBeVisible({ timeout: 15000 });
        await canvas.click();

        await holdKeys(page, ['a'], 400);
        await holdKeys(page, ['s'], 1500);
        await tapKey(page, 'q', 6, 180);
        await holdKeys(page, ['d', 's'], 1500);
        await tapKey(page, 'e', 3, 220);
        await holdKeys(page, ['s'], 800);

        await expect(page.getByTestId('result-overlay')).toBeVisible({ timeout: 90000 });
        await expect(page.getByTestId('winner-banner')).toBeVisible();
    });
});
