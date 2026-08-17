import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { createGameWithSeed, navigateToGame, startGameFromWaitingRoom } from './helpers/game-setup';
import { dismissTutorialTooltips, sendArmada, waitForGameLoad, waitForGameCompletion } from './helpers/game-actions';
import { TEST_PLAYERS, GAME_SETTINGS } from './fixtures/test-data';

test.describe('Playthrough @prod-playthrough', () => {
    test.setTimeout(120000);

    test('1-minute human vs AI game reaches result', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const gameResult = await createGameWithSeed(page, TEST_PLAYERS.PLAYER1, {
            playerSlots: [
                { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                { type: 'AI', slotIndex: 1 },
                { type: 'Off', slotIndex: 2 },
                { type: 'Off', slotIndex: 3 }
            ],
            settings: GAME_SETTINGS.QUICK,
            gameType: 'SINGLEPLAYER'
        });

        await navigateToGame(page, gameResult.gameId);
        if (
            await page
                .getByTestId('waiting-room')
                .isVisible()
                .catch(() => false)
        ) {
            await startGameFromWaitingRoom(page);
        }

        await waitForGameLoad(page);
        await dismissTutorialTooltips(page);
        await sendArmada(page);
        await dismissTutorialTooltips(page);

        await waitForGameCompletion(page);
        await expect(page.getByTestId('game-result')).toBeVisible();
    });
});
