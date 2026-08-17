import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { createMatchwiseGame, navigateToGame } from './helpers/game-setup';
import { TEST_PLAYERS } from './fixtures/test-data';
import { findFirstMatch } from '../../src/lib/game/logic';
import type { GameRecord } from '../../src/lib/game/types';

async function fetchGame(page: import('@playwright/test').Page, gameId: string): Promise<GameRecord> {
    const response = await page.request.get(`/api/game/${gameId}?playerSlotIndex=0`);
    expect(response.ok()).toBeTruthy();
    return (await response.json()) as GameRecord;
}

test.describe('Playthrough @prod-playthrough', () => {
    test.setTimeout(120000);

    test('first-to-3 solo game reaches game over', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createMatchwiseGame(page, TEST_PLAYERS.PLAYER1, {
            maxPlayers: 1,
            endCondition: 'firstToN',
            firstToN: 3,
            hintLevel: 'reveal'
        });
        await navigateToGame(page, gameId);
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });

        for (let i = 0; i < 3; i++) {
            await expect(page.getByTestId('matchwise-board')).toHaveAttribute('data-board-locked', 'false', {
                timeout: 15000
            });
            await expect(page.locator('[data-testid^="matchwise-card-"]:not([disabled])').first()).toBeEnabled({
                timeout: 15000
            });
            const game = await fetchGame(page, gameId);
            const match = findFirstMatch(game.matchwise);
            expect(match).not.toBeNull();
            for (const id of match!) {
                const card = page.getByTestId(`matchwise-card-${id}`);
                await expect(card).toBeEnabled({ timeout: 10000 });
                await card.click();
            }
        }

        await expect(page.getByTestId('game-over')).toBeVisible({ timeout: 20000 });
    });
});
