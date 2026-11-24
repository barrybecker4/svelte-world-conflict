import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { createCodeCrackerGame, joinCodeCrackerGame, navigateToGame } from './helpers/game-setup';
import {
    DEFAULT_SECRET,
    lockSecretViaUi,
    resignViaUi,
    scorePendingViaUi,
    submitGuessViaUi
} from './helpers/play';
import { TEST_PLAYERS } from './fixtures/test-data';

const FAST_OPTIONS = {
    autoScoreSeconds: 3,
    aiThinkDelaySeconds: 1
} as const;

test.describe('Playthrough @prod-playthrough', () => {
    test.setTimeout(120000);

    test('human Master + AI Guesser progresses after lock', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createCodeCrackerGame(page, TEST_PLAYERS.PLAYER1, {
            withAiGuesser: true,
            options: FAST_OPTIONS
        });
        await navigateToGame(page, gameId);
        await expect(page.getByTestId('game-play')).toBeVisible({ timeout: 30000 });

        await lockSecretViaUi(page);
        await expect(page.getByTestId('score-black').or(page.getByTestId('pending-guess')).first()).toBeVisible({
            timeout: 45000
        });
    });

    test('Master resign ends match with rematch available', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createCodeCrackerGame(page, TEST_PLAYERS.PLAYER1, {
            withAiGuesser: true,
            options: FAST_OPTIONS
        });
        await navigateToGame(page, gameId);
        await expect(page.getByTestId('game-play')).toBeVisible({ timeout: 30000 });

        await resignViaUi(page);
        await expect(page.getByTestId('rematch')).toBeVisible({ timeout: 20000 });
        await expect(page.getByTestId('result-dialog')).toHaveCount(0);
    });

    test('rematch after resign starts a new active match', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createCodeCrackerGame(page, TEST_PLAYERS.PLAYER1, {
            withAiGuesser: true,
            options: FAST_OPTIONS
        });
        await navigateToGame(page, gameId);
        await expect(page.getByTestId('game-play')).toBeVisible({ timeout: 30000 });

        await resignViaUi(page);
        await expect(page.getByTestId('rematch')).toBeVisible({ timeout: 20000 });
        await page.getByTestId('rematch').click();

        await expect(page.getByTestId('game-play')).toBeVisible({ timeout: 30000 });
        await expect(page.getByTestId('setup-notice')).toBeVisible({ timeout: 15000 });
        await expect(page).not.toHaveURL(new RegExp(`/game/${gameId}$`));
    });

    test('two humans: Guesser cracks secret', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const page1 = await context1.newPage();
        const page2 = await context2.newPage();

        try {
            await page1.goto('/');
            await skipInstructions(page1);
            const { gameId } = await createCodeCrackerGame(page1, TEST_PLAYERS.PLAYER1, {
                withAiGuesser: false,
                options: FAST_OPTIONS
            });
            await navigateToGame(page1, gameId);
            await expect(page1.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });

            await joinCodeCrackerGame(page2, gameId, TEST_PLAYERS.PLAYER2);
            await expect(page1.getByTestId('game-play')).toBeVisible({ timeout: 30000 });
            await expect(page2.getByTestId('game-play')).toBeVisible({ timeout: 30000 });

            await lockSecretViaUi(page1, DEFAULT_SECRET);
            await expect(page2.getByTestId('nav-secret-status')).toContainText(/Locked/i, {
                timeout: 15000
            });

            await submitGuessViaUi(page2, DEFAULT_SECRET);
            await scorePendingViaUi(page1);

            await expect(page2.getByTestId('result-dialog')).toBeVisible({ timeout: 20000 });
            await expect(page2.getByTestId('result-outcome')).toBeVisible();
            await expect(page1.getByTestId('result-dialog')).toBeVisible({ timeout: 20000 });
        } finally {
            await context1.close();
            await context2.close();
        }
    });

    test('easy scoring shows peg border marks', async ({ browser }) => {
        const context1 = await browser.newContext();
        const context2 = await browser.newContext();
        const page1 = await context1.newPage();
        const page2 = await context2.newPage();

        try {
            await page1.goto('/');
            await skipInstructions(page1);
            const { gameId } = await createCodeCrackerGame(page1, TEST_PLAYERS.PLAYER1, {
                withAiGuesser: false,
                options: { ...FAST_OPTIONS, scoringMode: 'easy' }
            });
            await navigateToGame(page1, gameId);
            await expect(page1.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });

            await joinCodeCrackerGame(page2, gameId, TEST_PLAYERS.PLAYER2);
            await expect(page1.getByTestId('game-play')).toBeVisible({ timeout: 30000 });
            await expect(page2.getByTestId('game-play')).toBeVisible({ timeout: 30000 });

            await lockSecretViaUi(page1, DEFAULT_SECRET);
            // One exact peg (black) + wrong colors → easy mode draws border marks.
            await submitGuessViaUi(page2, [0, 0, 0, 0]);
            await scorePendingViaUi(page1);

            await expect(page2.locator('[data-testid="peg-row"] .peg.black').first()).toBeVisible({
                timeout: 15000
            });
        } finally {
            await context1.close();
            await context2.close();
        }
    });

    test('Master sees two AI guesser columns', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const { gameId } = await createCodeCrackerGame(page, TEST_PLAYERS.PLAYER1, {
            seats: [
                { kind: 'human', name: TEST_PLAYERS.PLAYER1 },
                { kind: 'ai', difficulty: 'easy' },
                { kind: 'ai', difficulty: 'easy' }
            ],
            options: FAST_OPTIONS
        });
        await navigateToGame(page, gameId);
        await expect(page.getByTestId('game-play')).toBeVisible({ timeout: 30000 });
        await expect(page.getByTestId('master-columns')).toBeVisible();
        await expect(page.getByTestId('master-col-1')).toBeVisible();
        await expect(page.getByTestId('master-col-2')).toBeVisible();
    });
});
