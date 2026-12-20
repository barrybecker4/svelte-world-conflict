import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { createBarricadeGame, joinBarricadeGame, navigateToGame } from './helpers/game-setup';
import { moveFirstPawnForward, placeFirstWall, resignViaUi } from './helpers/play';
import { TEST_PLAYERS } from './fixtures/test-data';

test.describe('Smoke @smoke', () => {
    test.setTimeout(120000);

    test('host creates game and waits in waiting room', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createBarricadeGame(page, [
            { kind: 'human', name: TEST_PLAYERS.PLAYER1 },
            { kind: 'open' }
        ]);
        await navigateToGame(page, gameId);
        await expect(page.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });
        await expect(page.getByTestId('room-code')).toHaveText(/^[A-HJ-NP-Z2-9]{4}$/);
    });

    test('human vs AI auto-starts into the board', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createBarricadeGame(page, [
            { kind: 'human', name: TEST_PLAYERS.PLAYER1 },
            { kind: 'ai', difficulty: 'easy' }
        ]);
        await navigateToGame(page, gameId);
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
        await expect(page.getByTestId('board')).toBeVisible();
        await expect(page.getByTestId('pawn-0-0')).toBeVisible();
    });

    test('two humans join and reach game interface', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const page1 = await context1.newPage();
        const page2 = await context2.newPage();

        try {
            await page1.goto('/');
            await skipInstructions(page1);
            const { gameId } = await createBarricadeGame(page1, [
                { kind: 'human', name: TEST_PLAYERS.PLAYER1 },
                { kind: 'open' }
            ]);
            await navigateToGame(page1, gameId);
            await expect(page1.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });

            await joinBarricadeGame(page2, gameId, TEST_PLAYERS.PLAYER2);

            await expect(page1.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
            await expect(page2.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
        } finally {
            await context1.close();
            await context2.close();
        }
    });

    test('move pawn, place wall, resign, and rematch vs AI', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createBarricadeGame(page, [
            { kind: 'human', name: TEST_PLAYERS.PLAYER1 },
            { kind: 'ai', difficulty: 'easy' }
        ]);
        await navigateToGame(page, gameId);
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });

        await moveFirstPawnForward(page);
        await placeFirstWall(page);
        await expect(page.getByTestId('turn-status')).not.toContainText(/places a wall/i, {
            timeout: 15000
        });

        await resignViaUi(page);
        const result = page.getByTestId('result-overlay');
        await expect(result.getByTestId('result-winner')).toBeVisible();
        const rematch = result.getByTestId('game-summary-rematch');
        await expect(rematch).toBeVisible();

        await rematch.click();
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
        await expect(page).not.toHaveURL(new RegExp(`/game/${gameId}$`));
        await expect(page.getByTestId('board')).toBeVisible();
        await expect(page.getByTestId('pawn-0-0')).toBeVisible();
    });

    test('open games returns { games } envelope', async ({ request }) => {
        const response = await request.get('/api/games/open');
        expect(response.ok()).toBeTruthy();
        const body = (await response.json()) as { games?: unknown };
        expect(body).toHaveProperty('games');
        expect(Array.isArray(body.games)).toBe(true);
    });

    test('new game id uses bar- prefix', async ({ request }) => {
        const response = await request.post('/api/game/new', {
            data: {
                seats: [
                    { kind: 'human', name: 'ApiHost' },
                    { kind: 'ai', difficulty: 'easy' }
                ]
            }
        });
        expect(response.ok()).toBeTruthy();
        const body = (await response.json()) as { gameId?: string };
        expect(body.gameId).toMatch(/^bar-[a-f0-9]{12}$/);
    });
});
