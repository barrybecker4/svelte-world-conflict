import { test, expect } from './fixtures/base-test';
import { TEST_PLAYERS } from './fixtures/test-data';
import { createEthicsCheckGame, joinEthicsCheckGame, navigateToGame } from './helpers/game-setup';

test.describe('Ethics Check smoke', () => {
    test.setTimeout(120_000);

    test('create game reaches waiting room', async ({ page }) => {
        const { gameId } = await createEthicsCheckGame(page, TEST_PLAYERS.PLAYER1, { maxPlayers: 4 });
        await navigateToGame(page, gameId);
        await expect(page.getByTestId('waiting-room')).toBeVisible({ timeout: 15_000 });
    });

    test('three humans can start and reach game interface', async ({ browser }) => {
        const page1 = await browser.newPage();
        const page2 = await browser.newPage();
        const page3 = await browser.newPage();
        try {
            const { gameId } = await createEthicsCheckGame(page1, TEST_PLAYERS.PLAYER1, { maxPlayers: 3 });
            await navigateToGame(page1, gameId);
            await joinEthicsCheckGame(page2, gameId, TEST_PLAYERS.PLAYER2);
            await joinEthicsCheckGame(page3, gameId, TEST_PLAYERS.PLAYER3);

            await expect(page1.getByTestId('game-interface')).toBeVisible({ timeout: 30_000 });
            await expect(page2.getByTestId('game-interface')).toBeVisible({ timeout: 30_000 });
            await expect(page3.getByTestId('game-interface')).toBeVisible({ timeout: 30_000 });
        } finally {
            await page1.close();
            await page2.close();
            await page3.close();
        }
    });

    test('two humans can start with the AI judge seated in the sidebar', async ({ browser }) => {
        const page1 = await browser.newPage();
        const page2 = await browser.newPage();
        try {
            const { gameId } = await createEthicsCheckGame(page1, TEST_PLAYERS.PLAYER1, { maxPlayers: 2 });
            await navigateToGame(page1, gameId);
            await joinEthicsCheckGame(page2, gameId, TEST_PLAYERS.PLAYER2);

            await expect(page1.getByTestId('game-interface')).toBeVisible({ timeout: 30_000 });
            await expect(page2.getByTestId('game-interface')).toBeVisible({ timeout: 30_000 });
            await expect(page1.getByTestId('sidebar-judge')).toBeVisible();
            await expect(page1.getByTestId('hand-card')).toHaveCount(5);
        } finally {
            await page1.close();
            await page2.close();
        }
    });
});
