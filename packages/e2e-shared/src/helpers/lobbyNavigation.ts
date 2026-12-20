import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { TIMEOUTS } from '../constants/test-players.js';
import { skipInstructions } from './instructions.js';

export function gameCardLocator(page: Page, gameId: string) {
    const byDataAttr = page.locator(`.game-card[data-game-id="${gameId}"]`);
    const withPlainId = page.locator('.game-card').filter({ hasText: gameId });
    return byDataAttr.or(withPlainId);
}

async function waitForClientReady(page: Page): Promise<void> {
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
}

async function submitPlayerNameIfVisible(page: Page, playerName: string): Promise<boolean> {
    const nameInput = page.getByTestId('player-name-input');
    if (!(await nameInput.isVisible({ timeout: 3000 }).catch(() => false))) {
        return false;
    }
    const nameForm = page.getByTestId('name-input');
    if (await nameForm.isVisible({ timeout: 500 }).catch(() => false)) {
        await expect(nameForm).toHaveAttribute('data-hydrated', 'true', { timeout: 30000 });
    }
    await nameInput.fill(playerName);
    await page.getByTestId('player-name-submit').click();
    await waitForClientReady(page);
    return true;
}

/** Games like boggle/sudoku/fermi gate home behind a plain name form (no shared test ids). */
async function submitLegacyNameGateIfVisible(page: Page, playerName: string): Promise<boolean> {
    const legacyNameInput = page.locator('input[name="name"]');
    if (!(await legacyNameInput.isVisible({ timeout: 2000 }).catch(() => false))) {
        return false;
    }
    await legacyNameInput.fill(playerName);
    const continueButton = page.getByRole('button', { name: /continue/i });
    if (await continueButton.isVisible({ timeout: 1000 }).catch(() => false)) {
        await continueButton.click();
    } else {
        await page.locator('form.name-form button[type="submit"]').first().click();
    }
    await waitForClientReady(page);
    return true;
}

async function ensureHomeScreen(page: Page, playerName: string): Promise<void> {
    if (
        await page
            .getByTestId('home-screen')
            .isVisible({ timeout: 2000 })
            .catch(() => false)
    ) {
        return;
    }

    await submitPlayerNameIfVisible(page, playerName);
    if (
        await page
            .getByTestId('home-screen')
            .isVisible({ timeout: 2000 })
            .catch(() => false)
    ) {
        return;
    }

    await submitLegacyNameGateIfVisible(page, playerName);
    await expect(page.getByTestId('home-screen')).toBeVisible({ timeout: TIMEOUTS.ELEMENT_LOAD });
}

async function navigateFromLobbyToHome(page: Page): Promise<void> {
    const leaveButton = page.getByRole('button', { name: /leave/i });
    if (await leaveButton.isVisible({ timeout: 2000 }).catch(() => false)) {
        await leaveButton.click();
        await expect(page.getByTestId('home-screen')).toBeVisible({ timeout: TIMEOUTS.ELEMENT_LOAD });
        return;
    }

    const homeButton = page.getByRole('button', { name: /^home$/i });
    if (await homeButton.isVisible({ timeout: 2000 }).catch(() => false)) {
        await homeButton.click();
        await expect(page.getByTestId('home-screen')).toBeVisible({ timeout: TIMEOUTS.ELEMENT_LOAD });
        return;
    }

    const backButton = page.getByRole('button', { name: /^back$/i });
    if (await backButton.isVisible({ timeout: 2000 }).catch(() => false)) {
        await backButton.click();
        await expect(page.getByTestId('home-screen')).toBeVisible({ timeout: TIMEOUTS.ELEMENT_LOAD });
        return;
    }

    await page.goto('/');
    await waitForClientReady(page);
    await expect(page.getByTestId('home-screen')).toBeVisible({ timeout: TIMEOUTS.ELEMENT_LOAD });
}

/** Enter the open-games lobby after setting a player name (shared Home + Lobby flow). */
export async function enterLobbyWithName(page: Page, playerName: string): Promise<void> {
    await page.goto('/');
    await waitForClientReady(page);
    await skipInstructions(page);
    await ensureHomeScreen(page, playerName);

    const browseBtn = page.getByTestId('browse-open-games-btn');
    await expect(browseBtn).toBeEnabled({ timeout: TIMEOUTS.GAME_LOAD });
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
    await browseBtn.click();

    await expect(page.getByTestId('player-name-input').or(page.getByTestId('lobby-screen'))).toBeVisible({
        timeout: TIMEOUTS.ELEMENT_LOAD
    });

    await submitPlayerNameIfVisible(page, playerName);

    await expect(page.getByTestId('lobby-screen')).toBeVisible({ timeout: TIMEOUTS.ELEMENT_LOAD });
}

export async function waitForGameInLobby(page: Page, gameId: string, timeoutMs = 15000): Promise<void> {
    await expect(gameCardLocator(page, gameId)).toBeVisible({ timeout: timeoutMs });
}

/** Wait for lobby HTTP list + brief WS subscribe window before asserting realtime roster sync. */
export async function waitForLobbySubscriptionReady(page: Page): Promise<void> {
    await expect(page.getByTestId('lobby-screen')).toBeVisible({ timeout: TIMEOUTS.ELEMENT_LOAD });
    await page
        .waitForResponse(
            response =>
                response.url().includes('/api/games/open') && response.request().method() === 'GET' && response.ok(),
            { timeout: 15000 }
        )
        .catch(() => {});
    await page.waitForTimeout(750);
}

/** Force a fresh open-games fetch when WebSocket push is slow or missed. */
export async function reloadLobbyOpenGames(page: Page, playerName = ''): Promise<void> {
    await navigateFromLobbyToHome(page);
    const browseBtn = page.getByTestId('browse-open-games-btn');
    await expect(browseBtn).toBeEnabled({ timeout: TIMEOUTS.GAME_LOAD });
    await browseBtn.click();
    await expect(page.getByTestId('lobby-screen')).toBeVisible({ timeout: TIMEOUTS.ELEMENT_LOAD });
    if (playerName) {
        await submitPlayerNameIfVisible(page, playerName);
    }
    await waitForLobbySubscriptionReady(page);
}

export async function countOpenJoinButtonsForGame(page: Page, gameId: string): Promise<number> {
    const card = gameCardLocator(page, gameId);
    await expect(card).toBeVisible({ timeout: 15000 });
    return card.getByRole('button', { name: /Join game|Choose seat|^Join$/ }).count();
}

/** Click Join on a lobby game card (single header button or first open slot). */
export async function clickJoinOnGameCard(card: Locator): Promise<void> {
    const singleJoin = card.getByTestId('lobby-join-button');
    if (await singleJoin.isVisible({ timeout: 1000 }).catch(() => false)) {
        await singleJoin.click();
        return;
    }

    const slotJoin = card.getByRole('button', { name: 'Join', exact: true }).first();
    await expect(slotJoin).toBeVisible({ timeout: 5000 });
    await slotJoin.click();
}

async function confirmWaitingRoomJoin(page: Page, playerName: string): Promise<void> {
    const waitingRoom = page.getByTestId('waiting-room');
    const gameInterface = page.getByTestId('game-interface');
    const nameInput = page.getByTestId('player-name-input');
    await expect
        .poll(
            async () => {
                if (await gameInterface.isVisible().catch(() => false)) return 'game';
                if (await waitingRoom.isVisible().catch(() => false)) return 'waiting';
                if (await nameInput.isVisible().catch(() => false)) return 'name';
                return 'pending';
            },
            { timeout: 30000 }
        )
        .not.toBe('pending');
    if (await gameInterface.isVisible().catch(() => false)) return;

    if (await nameInput.isVisible().catch(() => false)) {
        await submitPlayerNameIfVisible(page, playerName);
    }

    await expect(waitingRoom.or(gameInterface)).toBeVisible({ timeout: 30000 });
    if (await gameInterface.isVisible().catch(() => false)) return;

    const claimSeat = page.locator('[data-testid^="claim-seat-"]').first();
    if (await claimSeat.isVisible().catch(() => false)) {
        await claimSeat.click();
    }

    const joinBtn = page.getByTestId('join-game-btn');
    if (await joinBtn.isVisible().catch(() => false)) {
        await joinBtn.click();
        const lastSeat = page.getByText('You are taking the last open seat');
        if (await lastSeat.isVisible().catch(() => false)) {
            await page.getByRole('button', { name: 'Join game', exact: true }).last().click();
        }
    }

    await expect(waitingRoom.or(gameInterface)).toBeVisible({ timeout: 30000 });
}

/** Join an open game from the lobby UI (Browse open games → Join / Choose seat). */
export async function joinGameViaLobby(page: Page, gameId: string, playerName: string): Promise<void> {
    await enterLobbyWithName(page, playerName);
    await waitForGameInLobby(page, gameId);
    await waitForLobbySubscriptionReady(page);

    const card = gameCardLocator(page, gameId);
    await clickJoinOnGameCard(card);
    await confirmWaitingRoomJoin(page, playerName);
}

export async function expectLobbyRosterIncludes(
    page: Page,
    gameId: string,
    playerName: string,
    timeoutMs = 2000
): Promise<void> {
    const card = gameCardLocator(page, gameId);
    await expect(card).toBeVisible({ timeout: timeoutMs });
    await expect(card.getByText(playerName, { exact: true }).first()).toBeVisible({ timeout: timeoutMs });
}
