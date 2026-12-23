import { test, expect } from './fixtures/base-test';
import { TEST_PLAYERS } from './fixtures/test-data';
import { createEthicsCheckGame, joinEthicsCheckGame, navigateToGame } from './helpers/game-setup';

test.describe('Ethics Check play sync', () => {
    test.setTimeout(120_000);

    test('answering player keeps a private hand and Reply after the first ask', async ({ browser }) => {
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

            await expect(page2.getByTestId('my-reply')).not.toHaveText('…');
            await expect(page2.getByTestId('hand-card')).toHaveCount(5);

            await page1.getByTestId('hand-card').first().click();
            await page1.getByRole('button', { name: TEST_PLAYERS.PLAYER2 }).click();
            await page1.getByRole('button', { name: 'Ask', exact: true }).click();

            await expect(page2.getByTestId('game-phase')).toHaveText('Answer', { timeout: 10_000 });
            await expect(page2.getByTestId('my-reply')).toHaveCount(0);
            await expect(page2.getByRole('heading', { name: 'Desired Reply' })).toHaveCount(0);
            await expect(page1.getByTestId('my-reply')).toBeVisible();
            await expect(page3.getByTestId('my-reply')).toBeVisible();
            await expect(page2.getByTestId('your-action-banner')).toBeVisible();
            await expect(page2.getByTestId('your-action-banner')).toContainText('answer');
            await expect(page2.getByTestId('your-hand')).toHaveCount(0);
            await expect(page2.getByTestId('hand-card')).toHaveCount(0);
            await expect(page2.getByRole('button', { name: 'Yes', exact: true })).toBeVisible();

            const replyRes = await page1.request.get(`/api/game/${gameId}?forSlot=0`);
            const replyJson = (await replyRes.json()) as { ethicsState: { replies: Record<string, string> } };
            const askerReply = replyJson.ethicsState.replies['0'];
            const missAnswer = askerReply === 'YES' ? 'No' : 'Yes';
            await page2.getByRole('button', { name: missAnswer, exact: true }).click();

            await expect(page1.getByTestId('game-phase')).toHaveText('Challenge window', { timeout: 10_000 });
            await expect(page1.getByTestId('miss-x')).toBeVisible({ timeout: 5_000 });
            await expect(page1.getByTestId('match-check')).toHaveCount(0);
            await expect(page1.getByTestId('your-action-banner')).toContainText('Challenge or pass', {
                timeout: 5_000
            });
            await expect(page1.getByTestId('my-reply')).toHaveCount(0);
            await expect(page1.getByRole('heading', { name: 'Desired Reply' })).toHaveCount(0);
            await expect(page2.getByTestId('my-reply')).toBeVisible();
            await expect(page2.getByTestId('my-reply')).not.toHaveText('Hidden');
            await expect(page3.getByTestId('my-reply')).toBeVisible();
        } finally {
            await page1.close();
            await page2.close();
            await page3.close();
        }
    });

    test('timed phases advance without a host skip', async ({ browser }) => {
        const page1 = await browser.newPage();
        const page2 = await browser.newPage();
        const page3 = await browser.newPage();
        try {
            const { gameId } = await createEthicsCheckGame(page1, TEST_PLAYERS.PLAYER1, { maxPlayers: 3 });
            await navigateToGame(page1, gameId);
            await joinEthicsCheckGame(page2, gameId, TEST_PLAYERS.PLAYER2);
            await joinEthicsCheckGame(page3, gameId, TEST_PLAYERS.PLAYER3);

            await expect(page1.getByTestId('game-interface')).toBeVisible({ timeout: 30_000 });

            await page1.getByTestId('hand-card').first().click();
            await page1.getByRole('button', { name: TEST_PLAYERS.PLAYER2 }).click();
            await page1.getByRole('button', { name: 'Ask', exact: true }).click();
            const timedReplyRes = await page1.request.get(`/api/game/${gameId}?forSlot=0`);
            const timedReplyJson = (await timedReplyRes.json()) as { ethicsState: { replies: Record<string, string> } };
            const timedMiss = timedReplyJson.ethicsState.replies['0'] === 'YES' ? 'No' : 'Yes';
            await page2.getByRole('button', { name: timedMiss, exact: true }).click();

            await expect(page1.getByTestId('game-phase')).toHaveText('Challenge window', { timeout: 10_000 });
        } finally {
            await page1.close();
            await page2.close();
            await page3.close();
        }
    });

    test('two humans start with judge mode and can challenge through a judge verdict', async ({ browser }) => {
        const page1 = await browser.newPage();
        const page2 = await browser.newPage();
        try {
            const { gameId } = await createEthicsCheckGame(page1, TEST_PLAYERS.PLAYER1, { maxPlayers: 2 });
            await navigateToGame(page1, gameId);
            await joinEthicsCheckGame(page2, gameId, TEST_PLAYERS.PLAYER2);

            await expect(page1.getByTestId('game-interface')).toBeVisible({ timeout: 30_000 });
            await expect(page2.getByTestId('game-interface')).toBeVisible({ timeout: 30_000 });
            await expect(page1.getByTestId('sidebar-judge')).toBeVisible();

            await page1.getByTestId('hand-card').first().click();
            await page1.getByRole('button', { name: 'Ask', exact: true }).click();

            await expect(page2.getByTestId('game-phase')).toHaveText('Answer', { timeout: 10_000 });
            const judgeReplyRes = await page1.request.get(`/api/game/${gameId}?forSlot=0`);
            const judgeReplyJson = (await judgeReplyRes.json()) as { ethicsState: { replies: Record<string, string> } };
            const judgeMiss = judgeReplyJson.ethicsState.replies['0'] === 'YES' ? 'No' : 'Yes';
            await page2.getByRole('button', { name: judgeMiss, exact: true }).click();

            await expect(page1.getByTestId('game-phase')).toHaveText('Challenge window', { timeout: 10_000 });
            await expect(page1.getByRole('button', { name: 'Challenge' })).toBeVisible({ timeout: 5_000 });

            await page1.locator('textarea').fill('That does not sound sincere');
            await page1.getByRole('button', { name: 'Challenge' }).click();

            await expect(page2.getByTestId('game-phase')).toHaveText('Defense', { timeout: 10_000 });
            await page2.locator('textarea').fill('I answered the way I would in real life');
            await page2.getByRole('button', { name: 'Submit defense' }).click();

            await expect(page1.getByTestId('game-phase')).toHaveText('Rebuttal', { timeout: 10_000 });
            await page1.getByRole('button', { name: 'Submit rebuttal' }).click();

            await expect(page1.getByTestId('judge-verdict')).toBeVisible({ timeout: 10_000 });
            await expect(page1.getByTestId('game-phase')).toHaveText('Give a card');
        } finally {
            await page1.close();
            await page2.close();
        }
    });
});
