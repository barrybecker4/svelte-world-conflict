import { test, expect } from './fixtures/base-test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { createGameWithSeed, navigateToGame, startGameFromWaitingRoom } from './helpers/game-setup';
import { waitForGameLoad } from './helpers/game-actions';
import { TEST_PLAYERS, GAME_SETTINGS } from './fixtures/test-data';
import type { Locator, Page } from '@playwright/test';

function dialog(page: Page): Locator {
    return page.getByRole('dialog');
}

function anyRollButton(page: Page): Locator {
    return page.getByRole('button', { name: /^(Roll Dice|You had double .+ Roll again|Try to Roll Doubles)$/ });
}

function endTurnButton(page: Page): Locator {
    return page.getByRole('button', { name: 'End Turn', exact: true });
}

async function clickDialogButton(page: Page, name: string | RegExp, exact = false): Promise<boolean> {
    const btn =
        typeof name === 'string'
            ? dialog(page).getByRole('button', { name, exact })
            : dialog(page).getByRole('button', { name });
    if (
        !(await btn
            .first()
            .isVisible()
            .catch(() => false))
    ) {
        return false;
    }
    await btn.first().evaluate((el: HTMLButtonElement) => el.click());
    await page.waitForTimeout(400);
    return true;
}

async function auctionOpen(page: Page): Promise<boolean> {
    return dialog(page)
        .getByRole('heading', { name: 'Auction', exact: true })
        .isVisible()
        .catch(() => false);
}

async function skipTurnBanner(page: Page): Promise<void> {
    const dismiss = page.getByRole('button', { name: 'Dismiss turn banner' });
    if (
        await dismiss
            .first()
            .isVisible()
            .catch(() => false)
    ) {
        await dismiss
            .first()
            .click()
            .catch(() => undefined);
        await page.waitForTimeout(300);
        return;
    }
    // Legacy fallback (older banner used role=button on the strip itself)
    const banner = page.getByRole('button', { name: /it is your turn to roll dice|is taking their turn/i });
    if (
        await banner
            .first()
            .isVisible()
            .catch(() => false)
    ) {
        await banner
            .first()
            .click({ force: true })
            .catch(() => undefined);
        await page.waitForTimeout(300);
    }
}

async function resolveDialogs(page: Page): Promise<void> {
    if (await auctionOpen(page)) {
        await clickDialogButton(page, 'Pass', true);
        return;
    }
    await clickDialogButton(page, 'Buy', true);
    await clickDialogButton(page, 'Pay', true);
    await clickDialogButton(page, 'OK', true);
    await clickDialogButton(page, /^Collect /);
    await clickDialogButton(page, /^Move to /);
    await clickDialogButton(page, /^Go to /);

    const close = dialog(page).getByRole('button', { name: 'Close', exact: true });
    if (
        (await close.isVisible().catch(() => false)) &&
        !(await dialog(page)
            .getByRole('heading', { name: 'Buy Property' })
            .isVisible()
            .catch(() => false))
    ) {
        await close.click().catch(() => undefined);
        await page.waitForTimeout(200);
    }
}

async function waitUntilRollReady(page: Page, timeoutMs: number): Promise<boolean> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        if (
            await page
                .getByRole('heading', { name: /VICTORY!|GAME OVER/ })
                .isVisible()
                .catch(() => false)
        ) {
            return false;
        }
        await skipTurnBanner(page);
        await resolveDialogs(page);
        if (
            (await anyRollButton(page)
                .first()
                .isVisible()
                .catch(() => false)) &&
            !(await auctionOpen(page))
        ) {
            return true;
        }
        await page.waitForTimeout(400);
    }
    return false;
}

async function clickRollAndResolve(page: Page, gameId: string): Promise<boolean> {
    const roll = anyRollButton(page);
    if (
        !(await roll
            .first()
            .isVisible()
            .catch(() => false))
    ) {
        return false;
    }
    await roll.first().evaluate((el: HTMLButtonElement) => el.click());
    await page.waitForTimeout(2200);
    await resolveDialogs(page);
    await page.waitForTimeout(500);

    if (
        !(await page
            .locator('.event-row', { hasText: /rolled/ })
            .first()
            .isVisible()
            .catch(() => false))
    ) {
        const response = await page.request.post(`/api/game/${gameId}/roll`, { data: { playerId: '0' } });
        if (response.ok()) {
            await page.waitForTimeout(2200);
            await resolveDialogs(page);
        }
    }
    return true;
}

async function takeHumanTurn(page: Page, gameId: string): Promise<boolean> {
    if (!(await waitUntilRollReady(page, 40000))) {
        return false;
    }

    for (let extra = 0; extra < 3; extra++) {
        const rolled = await clickRollAndResolve(page, gameId);
        if (!rolled) break;
        if (
            !(await anyRollButton(page)
                .first()
                .isVisible()
                .catch(() => false))
        ) {
            break;
        }
    }

    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
        await resolveDialogs(page);
        if (
            await anyRollButton(page)
                .first()
                .isVisible()
                .catch(() => false)
        ) {
            await clickRollAndResolve(page, gameId);
            continue;
        }
        const endTurn = endTurnButton(page);
        if ((await endTurn.isEnabled().catch(() => false)) && !(await auctionOpen(page))) {
            await endTurn.evaluate((el: HTMLButtonElement) => el.click());
            await page.waitForTimeout(1500);
            return true;
        }
        await page.waitForTimeout(400);
    }
    return true;
}

test.describe('Playthrough @prod-playthrough', () => {
    test.setTimeout(120000);

    test('human vs AI bankruptcy reaches GAME OVER', async ({ page }) => {
        await page.goto('/');
        await skipInstructions(page);

        const gameResult = await createGameWithSeed(page, TEST_PLAYERS.PLAYER1, {
            playerSlots: [
                { type: 'Set', name: TEST_PLAYERS.PLAYER1, slotIndex: 0 },
                { type: 'AI', slotIndex: 1, difficulty: 'hard' },
                { type: 'Disabled', slotIndex: 2 },
                { type: 'Disabled', slotIndex: 3 }
            ],
            settings: {
                ...GAME_SETTINGS.QUICK,
                randomTurnOrder: false
            }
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

        for (let turn = 0; turn < 3; turn++) {
            const continued = await takeHumanTurn(page, gameResult.gameId);
            if (!continued) break;
        }

        await skipTurnBanner(page);
        await resolveDialogs(page);

        const resign = page.getByTestId('resign-btn');
        await expect(resign).toBeVisible({ timeout: 15000 });
        await expect(resign).toBeEnabled({ timeout: 20000 });
        await resign.click();
        await page.getByRole('button', { name: 'Declare Bankruptcy', exact: true }).click();

        await expect(page.getByRole('heading', { name: /VICTORY!|GAME OVER/ })).toBeVisible({
            timeout: 30000
        });
    });
});
