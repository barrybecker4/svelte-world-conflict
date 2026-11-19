import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { createCodeCrackerGame, joinCodeCrackerGame, navigateToGame } from './helpers/game-setup';
import { TEST_PLAYERS } from './fixtures/test-data';

test.describe('Waiting room sync @waiting-room', () => {
    test.setTimeout(120000);

    test('host sees joiner in waiting room', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const page1 = await context1.newPage();
        const page2 = await context2.newPage();

        try {
            await page1.goto('/');
            await skipInstructions(page1);
            const { gameId } = await createCodeCrackerGame(page1, TEST_PLAYERS.PLAYER1, {
                withAiGuesser: false
            });
            await navigateToGame(page1, gameId);
            await expect(page1.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });
            await joinCodeCrackerGame(page2, gameId, TEST_PLAYERS.PLAYER2);

            // Two humans fill the lobby and auto-start into play.
            await expect(page1.getByTestId('game-play')).toBeVisible({ timeout: 30000 });
            await expect(page2.getByTestId('game-play')).toBeVisible({ timeout: 30000 });
            // Host (master) roster shows the joiner; guesser UI may not surface the master's callsign.
            await expect(page1.getByText(TEST_PLAYERS.PLAYER2).first()).toBeVisible({ timeout: 15000 });
        } finally {
            await context1.close();
            await context2.close();
        }
    });
});
