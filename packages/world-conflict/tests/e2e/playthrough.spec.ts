import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { createGameWithSeed, navigateToGame, startGameFromWaitingRoom } from './helpers/game-setup';
import { waitForGameLoad } from './helpers/game-actions';
import { TEST_PLAYERS } from './fixtures/test-data';

async function playHumanTurnThenEnd(page: import('@playwright/test').Page): Promise<boolean> {
    const playAgain = page.getByTestId('play-again-btn');
    if (await playAgain.isVisible().catch(() => false)) {
        return false;
    }

    const endTurn = page.getByTestId('end-turn-btn');
    const reconnect = endTurn.filter({ hasText: /Reconnect/i });
    if (await reconnect.isVisible().catch(() => false)) {
        await reconnect.click();
    }
    await page.waitForFunction(
        () => {
            if (document.querySelector('[data-testid="play-again-btn"]')) return true;
            const btn = document.querySelector('[data-testid="end-turn-btn"]') as HTMLButtonElement | null;
            return !!btn && !btn.disabled && /END TURN/i.test(btn.textContent ?? '');
        },
        undefined,
        { timeout: 45000 }
    );
    if (await playAgain.isVisible().catch(() => false)) {
        return false;
    }

    const map = page.getByTestId('game-map');
    const box = await map.boundingBox();
    if (box) {
        await page.mouse.click(box.x + box.width * 0.42, box.y + box.height * 0.45);
        await page.waitForTimeout(250);
        await page.mouse.click(box.x + box.width * 0.58, box.y + box.height * 0.52);
    }

    if (await playAgain.isVisible().catch(() => false)) {
        return false;
    }

    const toggle = page.getByTestId('side-panel-toggle');
    if ((await toggle.isVisible().catch(() => false)) && !(await endTurn.isVisible().catch(() => false))) {
        await toggle.click();
    }

    await expect(endTurn).toBeVisible({ timeout: 10000 });
    await expect(endTurn).toHaveText(/END TURN/i);
    await expect(endTurn).toBeEnabled();

    const turnBefore = (await page.getByTestId('turn-number').textContent()) ?? '';
    const playerBefore = (await page.getByTestId('current-turn-player').textContent()) ?? '';
    await endTurn.click();

    await page.waitForFunction(
        ({ turn, player }) => {
            if (document.querySelector('[data-testid="play-again-btn"]')) return true;
            const t = document.querySelector('[data-testid="turn-number"]')?.textContent ?? '';
            const p = document.querySelector('[data-testid="current-turn-player"]')?.textContent ?? '';
            return t !== turn || p !== player;
        },
        { turn: turnBefore, player: playerBefore },
        { timeout: 30000 }
    );
    return true;
}

test.describe('Playthrough @prod-playthrough', () => {
    test.setTimeout(180000);

    test('3-turn human vs AI game reaches Game Over', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const gameResult = await createGameWithSeed(page, TEST_PLAYERS.PLAYER1, {
            playerSlots: [
                { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                { type: 'AI', slotIndex: 1 },
                { type: 'Off', slotIndex: 2 },
                { type: 'Off', slotIndex: 3 }
            ],
            settings: {
                mapSize: 'Small',
                aiDifficulty: 'Nice',
                maxTurns: 3,
                timeLimit: 60
            },
            gameType: 'SINGLEPLAYER'
        });

        await navigateToGame(page, gameResult.gameId);
        if (
            await page
                .getByTestId('waiting-room')
                .isVisible()
                .catch(() => false)
        ) {
            await startGameFromWaitingRoom(page);
        }

        await waitForGameLoad(page);

        const playAgain = page.getByTestId('play-again-btn');
        for (let i = 0; i < 10; i++) {
            if (await playAgain.isVisible().catch(() => false)) break;
            const stillPlaying = await playHumanTurnThenEnd(page);
            if (!stillPlaying) break;
        }

        await expect(playAgain).toBeVisible({ timeout: 60000 });
        await expect(page.getByText('Game Over')).toBeVisible();
    });
});
