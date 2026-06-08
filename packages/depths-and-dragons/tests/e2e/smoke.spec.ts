import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import {
    createDepthsGame,
    joinDepthsGame,
    navigateToGame,
    waitForSessionReady,
    sendChatMessage
} from './helpers/game-setup';
import { TEST_PLAYERS } from './fixtures/test-data';

test.describe('Smoke @smoke', () => {
    test.setTimeout(180000);

    test('authenticated host creates solo game and can send chat', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createDepthsGame(page, TEST_PLAYERS.PLAYER1, { maxPlayers: 1 });
        await navigateToGame(page, gameId);
        await waitForSessionReady(page);
        await sendChatMessage(page, 'I look around the room.');
    });

    test('two players join and reach playing interface', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const page1 = await context1.newPage();
        const page2 = await context2.newPage();

        try {
            const { gameId } = await createDepthsGame(page1, TEST_PLAYERS.PLAYER1, { withOpenSlot: true });
            await navigateToGame(page1, gameId);
            await joinDepthsGame(page2, gameId, TEST_PLAYERS.PLAYER2);

            await waitForSessionReady(page1);
            await waitForSessionReady(page2);
        } finally {
            await context1.close();
            await context2.close();
        }
    });
});
