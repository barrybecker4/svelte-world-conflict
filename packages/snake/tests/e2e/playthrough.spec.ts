import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { tapKey } from 'e2e-shared/helpers/arenaCanvas';
import { createSnakeSoloViaApi, navigateToGame } from './helpers/game-setup';

test.describe('Playthrough @prod-playthrough', () => {
    test.setTimeout(90000);

    test('human vs AI play reaches match result', async ({ page }) => {
        const { gameId } = await createSnakeSoloViaApi(page, 'TestPilot', {
            speed: 30,
            totalRounds: 1
        });
        await skipInstructions(page);
        await navigateToGame(page, gameId);
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });

        const canvas = page.getByTestId('arena-canvas');
        await expect(canvas).toBeVisible();
        await canvas.click();
        await tapKey(page, 'ArrowLeft', 3, 220);
        await tapKey(page, 'ArrowUp', 2, 220);
        await tapKey(page, 'ArrowRight', 3, 220);

        await expect(page.getByTestId('match-result-dialog')).toBeVisible({ timeout: 50000 });
    });
});
