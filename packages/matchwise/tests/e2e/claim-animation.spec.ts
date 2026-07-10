import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import {
    createMatchwiseGame,
    navigateToGame,
    startMatchwiseGame
} from './helpers/game-setup';
import { TEST_PLAYERS, GAME_SETTINGS } from './fixtures/test-data';
import { findFirstMatch } from '../../src/lib/game/logic';
import type { GameRecord } from '../../src/lib/game/types';

async function fetchGame(page: import('@playwright/test').Page, gameId: string, slot = 0): Promise<GameRecord> {
    const response = await page.request.get(`/api/game/${gameId}?playerSlotIndex=${slot}`);
    expect(response.ok()).toBeTruthy();
    return (await response.json()) as GameRecord;
}

async function clickTriad(page: import('@playwright/test').Page, cardIds: string[]) {
    for (const id of cardIds) {
        await page.getByTestId(`matchwise-card-${id}`).click();
    }
}

test.describe('Claim animations', () => {
    test.setTimeout(120000);

    test('locks board during a valid claim animation', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createMatchwiseGame(page, TEST_PLAYERS.PLAYER1, GAME_SETTINGS.SOLO);
        await navigateToGame(page, gameId);
        await startMatchwiseGame(page, gameId);
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });

        const game = await fetchGame(page, gameId);
        const match = findFirstMatch(game.matchwise);
        expect(match).not.toBeNull();

        await page.getByTestId(`matchwise-card-${match![0]}`).click();
        await page.getByTestId(`matchwise-card-${match![1]}`).click();
        await page.getByTestId(`matchwise-card-${match![2]}`).click();

        await expect(page.getByTestId('matchwise-board')).toHaveAttribute('data-board-locked', 'true', {
            timeout: 5000
        });
        await expect(page.getByTestId('matchwise-board')).toHaveAttribute('data-board-locked', 'false', {
            timeout: 10000
        });
        await expect(page.getByTestId('scoreboard')).toContainText('1');
    });

    test('shows invalid claim feedback without changing score from zero', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createMatchwiseGame(page, TEST_PLAYERS.PLAYER1, GAME_SETTINGS.SOLO);
        await navigateToGame(page, gameId);
        await startMatchwiseGame(page, gameId);
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });

        const game = await fetchGame(page, gameId);
        const visible = game.matchwise.visibleCardIds.filter((id): id is string => id !== null);
        const wrong = visible.slice(0, 3);

        await clickTriad(page, wrong);

        const explanation = page.getByTestId('invalid-claim-explanation');
        await expect(explanation).toBeVisible({ timeout: 10000 });
        await expect(explanation).toContainText(/count|shape|color|fill/i);
        await expect(page.getByTestId('scoreboard')).toContainText('0');

        await expect(page.getByTestId('matchwise-board')).toHaveAttribute('data-board-locked', 'false', {
            timeout: 10000
        });

        await page.getByTestId(`matchwise-card-${visible[3] ?? visible[0]}`).click();
        await expect(explanation).not.toBeVisible();
    });

    test('opens match history dialog from player name', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createMatchwiseGame(page, TEST_PLAYERS.PLAYER1, GAME_SETTINGS.SOLO);
        await navigateToGame(page, gameId);
        await startMatchwiseGame(page, gameId);
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });

        const game = await fetchGame(page, gameId);
        const match = findFirstMatch(game.matchwise);
        expect(match).not.toBeNull();

        await clickTriad(page, match!);

        await expect(page.getByTestId('matchwise-board')).toHaveAttribute('data-board-locked', 'false', {
            timeout: 10000
        });

        await page.getByTestId('side-panel-toggle').click();
        await page.getByTestId('scoreboard-player-name-0').click();
        const dialog = page.getByTestId('match-history-dialog');
        await expect(dialog).toBeVisible();
        await expect(dialog.getByTestId(/^matchwise-card-/)).toHaveCount(3);
    });
});
