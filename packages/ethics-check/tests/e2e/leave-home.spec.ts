import type { Page } from '@playwright/test';
import { test, expect } from './fixtures/base-test';
import { TEST_PLAYERS } from './fixtures/test-data';
import { createEthicsCheckGame, joinEthicsCheckGame, navigateToGame } from './helpers/game-setup';

type EthicsGameState = {
    status: string;
    players: { slotIndex: number; name: string }[];
    ethicsState: {
        phase: string;
        askingSlot: number;
        hands: Record<string, string[] | { count: number }>;
        replies: Record<string, string>;
        active: {
            answeringSlot: number | null;
            challengerSlot?: number | null;
        } | null;
        judgeMode?: boolean;
        judgeVerdict?: string | null;
        endedByLeave?: boolean;
    };
};

async function readGame(page: Page, gameId: string, slot: number): Promise<EthicsGameState> {
    const res = await page.request.get(`/api/game/${gameId}?forSlot=${slot}`);
    const json = (await res.json()) as EthicsGameState & { error?: string };
    if (!res.ok()) {
        throw new Error(`get game failed: ${JSON.stringify(json)}`);
    }
    return json;
}

async function postAction(page: Page, gameId: string, path: string, data: Record<string, unknown>): Promise<void> {
    const res = await page.request.post(`/api/game/${gameId}/${path}`, { data });
    if (!res.ok()) {
        throw new Error(`${path} failed: ${await res.text()}`);
    }
}

function otherNamedSlot(game: EthicsGameState, slot: number): number {
    const other = game.players.find(p => p.name.trim() && p.slotIndex !== slot);
    if (!other) throw new Error('missing opponent');
    return other.slotIndex;
}

async function finishGameByMatchingAnswers(page: Page, gameId: string): Promise<void> {
    for (let step = 0; step < 40; step++) {
        const game = await readGame(page, gameId, 0);
        const cs = game.ethicsState;
        if (game.status === 'COMPLETED' || cs.phase === 'GAME_OVER') return;

        if (cs.phase === 'ASK') {
            const asker = cs.askingSlot;
            const askerGame = asker === 0 ? game : await readGame(page, gameId, asker);
            const hand = askerGame.ethicsState.hands[String(asker)];
            if (!Array.isArray(hand) || hand.length === 0) {
                throw new Error('asking player has no dilemma cards');
            }
            await postAction(page, gameId, 'ask', {
                playerSlotIndex: asker,
                dilemmaId: hand[0],
                answeringSlot: otherNamedSlot(game, asker)
            });
            continue;
        }

        if (cs.phase === 'ANSWER') {
            const answeringSlot = cs.active?.answeringSlot;
            if (typeof answeringSlot !== 'number') throw new Error('missing answering slot');
            const askerGame = await readGame(page, gameId, cs.askingSlot);
            const reply = askerGame.ethicsState.replies[String(cs.askingSlot)];
            if (reply !== 'YES' && reply !== 'NO' && reply !== 'DEPENDS') {
                throw new Error(`unexpected reply ${reply}`);
            }
            await postAction(page, gameId, 'answer', {
                playerSlotIndex: answeringSlot,
                answer: reply,
                ...(reply === 'DEPENDS' ? { dependsReason: 'It depends on the situation' } : {})
            });
            continue;
        }

        if (cs.phase === 'REVEAL') {
            await postAction(page, gameId, 'continue', { playerSlotIndex: cs.askingSlot });
            continue;
        }

        if (cs.phase === 'CHALLENGE_WINDOW') {
            await postAction(page, gameId, 'pass-challenge', { playerSlotIndex: cs.askingSlot });
            const afterAsker = await readGame(page, gameId, 0);
            if (afterAsker.ethicsState.phase === 'CHALLENGE_WINDOW') {
                await postAction(page, gameId, 'pass-challenge', {
                    playerSlotIndex: otherNamedSlot(afterAsker, cs.askingSlot)
                });
            }
            continue;
        }

        throw new Error(`unexpected phase ${cs.phase}`);
    }
    throw new Error('game did not finish');
}

async function expectHomePage(page: Page): Promise<void> {
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId('game-interface')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Join a game/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Ethics Check Lobby' })).toHaveCount(0);
}

test.describe('Ethics Check leave destination', () => {
    test.setTimeout(120_000);

    test('confirming Leave returns to the home page and ends a two-player match', async ({ browser }) => {
        const page1 = await browser.newPage();
        const page2 = await browser.newPage();
        try {
            const { gameId } = await createEthicsCheckGame(page1, TEST_PLAYERS.PLAYER1, { maxPlayers: 2 });
            await navigateToGame(page1, gameId);
            await joinEthicsCheckGame(page2, gameId, TEST_PLAYERS.PLAYER2);

            await expect(page1.getByTestId('game-interface')).toBeVisible({ timeout: 30_000 });
            await page1.getByTestId('resign-btn').click();
            await expect(page1.getByRole('heading', { name: 'Leave game?' })).toBeVisible();
            await page1.getByRole('button', { name: 'Leave', exact: true }).click();

            await expectHomePage(page1);

            await expect(page2.getByTestId('game-summary-dialog')).toBeVisible({ timeout: 15_000 });
            await expect(page2.getByTestId('game-summary-winner')).toHaveText('Match ended');
            await page2.getByTestId('game-summary-close').click();
            await expect(page2.getByTestId('game-over-panel')).toBeVisible();
            await expect(page2.getByRole('heading', { name: 'Match ended' })).toBeVisible();
            const after = await readGame(page2, gameId, 1);
            expect(after.status).toBe('COMPLETED');
            expect(after.ethicsState.endedByLeave).toBe(true);
        } finally {
            await page1.close();
            await page2.close();
        }
    });

    test('three-player leave during a Challenge vote switches to the AI judge', async ({ browser }) => {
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

            let game = await readGame(page1, gameId, 0);
            expect(game.ethicsState.judgeMode).toBe(false);

            const asker = game.ethicsState.askingSlot;
            const askerGame = asker === 0 ? game : await readGame(page1, gameId, asker);
            const hand = askerGame.ethicsState.hands[String(asker)];
            if (!Array.isArray(hand) || !hand[0]) throw new Error('no dilemma');
            const answeringSlot = otherNamedSlot(game, asker);
            await postAction(page1, gameId, 'ask', {
                playerSlotIndex: asker,
                dilemmaId: hand[0],
                answeringSlot
            });

            const afterAsk = await readGame(page1, gameId, asker);
            const reply = afterAsk.ethicsState.replies[String(asker)];
            const miss = reply === 'YES' ? 'NO' : 'YES';
            await postAction(page1, gameId, 'answer', {
                playerSlotIndex: answeringSlot,
                answer: miss
            });

            await postAction(page1, gameId, 'challenge', {
                playerSlotIndex: asker,
                reason: 'That does not sound sincere'
            });
            await postAction(page1, gameId, 'defense', {
                playerSlotIndex: answeringSlot,
                text: 'I answered honestly about this'
            });
            await postAction(page1, gameId, 'rebuttal', {
                playerSlotIndex: asker,
                text: 'Still unconvinced'
            });

            game = await readGame(page1, gameId, 0);
            expect(game.ethicsState.phase).toBe('VOTE');

            const leaverSlot = game.players.find(
                p => p.name.trim() && p.slotIndex !== asker && p.slotIndex !== answeringSlot
            )?.slotIndex;
            if (typeof leaverSlot !== 'number') throw new Error('missing third player');

            const leaverPage = leaverSlot === 0 ? page1 : leaverSlot === 1 ? page2 : page3;
            const stayPage = leaverSlot === 0 ? page2 : page1;

            await leaverPage.getByTestId('resign-btn').click();
            await expect(leaverPage.getByRole('heading', { name: 'Leave game?' })).toBeVisible();
            await leaverPage.getByRole('button', { name: 'Leave', exact: true }).click();
            await expectHomePage(leaverPage);

            await expect(stayPage.getByTestId('sidebar-judge')).toBeVisible({ timeout: 15_000 });
            await expect(stayPage.getByTestId('judge-verdict')).toBeVisible({ timeout: 15_000 });

            const afterLeave = await readGame(stayPage, gameId, stayPage === page1 ? 0 : 1);
            expect(afterLeave.ethicsState.judgeMode).toBe(true);
            expect(afterLeave.ethicsState.judgeVerdict).toBeTruthy();
            expect(afterLeave.ethicsState.phase).toBe('GIVE_CARD');
            expect(afterLeave.players.filter(p => p.name.trim())).toHaveLength(2);
        } finally {
            await page1.close();
            await page2.close();
            await page3.close();
        }
    });

    test('Home after game over returns to the home page', async ({ browser }) => {
        const page1 = await browser.newPage();
        const page2 = await browser.newPage();
        try {
            const { gameId } = await createEthicsCheckGame(page1, TEST_PLAYERS.PLAYER1, { maxPlayers: 2 });
            await navigateToGame(page1, gameId);
            await joinEthicsCheckGame(page2, gameId, TEST_PLAYERS.PLAYER2);

            await expect(page1.getByTestId('game-interface')).toBeVisible({ timeout: 30_000 });
            await finishGameByMatchingAnswers(page1, gameId);
            await page1.reload();
            await expect(page1.getByTestId('game-phase')).toHaveText('Game over', { timeout: 15_000 });
            await expect(page1.getByTestId('game-summary-dialog')).toBeVisible({ timeout: 15_000 });
            await expect(page1.getByTestId('game-summary-winner')).toBeVisible();
            await page1.getByTestId('game-summary-home').click();

            await expectHomePage(page1);
        } finally {
            await page1.close();
            await page2.close();
        }
    });
});
