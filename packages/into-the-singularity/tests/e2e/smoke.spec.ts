import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import {
    createSingularityGame,
    joinSingularityGame,
    navigateToGame,
    ensureSingularityGameStarted
} from './helpers/game-setup';
import { TEST_PLAYERS } from './fixtures/test-data';

test.describe('Smoke @smoke', () => {
    test.setTimeout(180000);

    test('creates human vs AI game and shows game shell', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createSingularityGame(page, TEST_PLAYERS.PLAYER1);
        await navigateToGame(page, gameId);
        await ensureSingularityGameStarted(page);

        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 60000 });
    });

    test('two players join and reach game interface', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const page1 = await context1.newPage();
        const page2 = await context2.newPage();

        try {
            const { gameId } = await createSingularityGame(page1, TEST_PLAYERS.PLAYER1, { withOpenSlot: true });
            await navigateToGame(page1, gameId);
            await joinSingularityGame(page2, gameId, TEST_PLAYERS.PLAYER2);

            await ensureSingularityGameStarted(page1);
            await ensureSingularityGameStarted(page2);

            await expect(page1.getByTestId('game-interface')).toBeVisible({ timeout: 60000 });
            await expect(page2.getByTestId('game-interface')).toBeVisible({ timeout: 60000 });
        } finally {
            await context1.close();
            await context2.close();
        }
    });

    test('time_vote action succeeds after game started', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId, playerId } = await createSingularityGame(page, TEST_PLAYERS.PLAYER1);
        await navigateToGame(page, gameId);
        await ensureSingularityGameStarted(page);
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 60000 });

        const response = await page.request.post(`/api/game/${gameId}/action`, {
            data: {
                action: 'time_vote',
                playerId,
                data: { rate: 2 }
            },
            timeout: 30000
        });

        expect(response.ok()).toBe(true);
        const json = (await response.json()) as { error?: string };
        expect(json.error).toBeUndefined();
    });
});
