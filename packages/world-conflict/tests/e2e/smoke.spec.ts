import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { createGameWithSeed, navigateToGame, joinExistingGame, startGameFromWaitingRoom } from './helpers/game-setup';
import { waitForGameLoad } from './helpers/game-actions';
import { TEST_PLAYERS, GAME_SETTINGS } from './fixtures/test-data';

test.describe('Smoke @smoke', () => {
    test.setTimeout(120000);

    test('creates human vs AI game and shows map', async ({ page }) => {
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

        const waitingRoom = page.getByTestId('waiting-room');
        if (await waitingRoom.isVisible().catch(() => false)) {
            await startGameFromWaitingRoom(page);
        }

        await waitForGameLoad(page);
        await expect(page.getByTestId('game-map')).toBeVisible();
    });

    test('two players join and reach game interface', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const page1 = await context1.newPage();
        const page2 = await context2.newPage();

        try {
            await page1.goto('/');
            await skipInstructions(page1);

            const gameResult = await createGameWithSeed(page1, TEST_PLAYERS.PLAYER1, {
                playerSlots: [
                    { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                    { type: 'Open', slotIndex: 1 },
                    { type: 'Off', slotIndex: 2 },
                    { type: 'Off', slotIndex: 3 }
                ],
                settings: GAME_SETTINGS.QUICK,
                gameType: 'MULTIPLAYER'
            });

            await navigateToGame(page1, gameResult.gameId);
            await joinExistingGame(page2, gameResult.gameId, TEST_PLAYERS.PLAYER2);

            await expect(page1.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
            await expect(page2.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
        } finally {
            await context1.close();
            await context2.close();
        }
    });
});
