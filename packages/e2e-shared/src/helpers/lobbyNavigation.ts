import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { TIMEOUTS } from '../constants/test-players.js';
import { skipInstructions } from './instructions.js';

export function gameCardLocator(page: Page, gameId: string) {
    return page.locator('.game-card').filter({
        has: page.locator('code.game-id-chip', { hasText: gameId })
    });
}

async function waitForClientReady(page: Page): Promise<void> {
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
}

async function submitPlayerNameIfVisible(page: Page, playerName: string): Promise<boolean> {
    const nameInput = page.getByTestId('player-name-input');
    if (!(await nameInput.isVisible({ timeout: 3000 }).catch(() => false))) {
        return false;
    }
    await nameInput.fill(playerName);
    await page.getByTestId('player-name-submit').click();
    await waitForClientReady(page);
    return true;
}

/** Enter the open-games lobby after setting a player name (shared Home + Lobby flow). */
export async function enterLobbyWithName(page: Page, playerName: string): Promise<void> {
    await page.goto('/');
    await waitForClientReady(page);
    await skipInstructions(page);

    // Some games (e.g. space-war) collect the name before home; most collect it in the lobby overlay.
    if (await submitPlayerNameIfVisible(page, playerName)) {
        await page.getByTestId('home-screen').waitFor({ state: 'visible', timeout: TIMEOUTS.ELEMENT_LOAD });
        await waitForClientReady(page);
    }

    await expect(page.getByTestId('home-screen')).toBeVisible({ timeout: TIMEOUTS.ELEMENT_LOAD });
    await page.getByTestId('browse-open-games-btn').click();

    await expect(
        page.getByTestId('player-name-input').or(page.getByTestId('lobby-screen'))
    ).toBeVisible({ timeout: TIMEOUTS.ELEMENT_LOAD });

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
            (response) => response.url().includes('/api/games/open') && response.request().method() === 'GET' && response.ok(),
            { timeout: 15000 }
        )
        .catch(() => {});
    await page.waitForTimeout(750);
}

/** Force a fresh open-games fetch when WebSocket push is slow or missed. */
export async function reloadLobbyOpenGames(page: Page): Promise<void> {
    const leaveButton = page.getByRole('button', { name: /leave/i });
    if (!(await leaveButton.isVisible({ timeout: 2000 }).catch(() => false))) {
        return;
    }
    await leaveButton.click();
    await expect(page.getByTestId('home-screen')).toBeVisible({ timeout: TIMEOUTS.ELEMENT_LOAD });
    await page.getByTestId('browse-open-games-btn').click();
    await expect(page.getByTestId('lobby-screen')).toBeVisible({ timeout: TIMEOUTS.ELEMENT_LOAD });
    await waitForLobbySubscriptionReady(page);
}

export async function countOpenJoinButtonsForGame(page: Page, gameId: string): Promise<number> {
    const card = gameCardLocator(page, gameId);
    await expect(card).toBeVisible({ timeout: 15000 });
    return card.getByRole('button', { name: 'Join', exact: true }).count();
}

export async function expectLobbyRosterIncludes(
    page: Page,
    gameId: string,
    playerName: string,
    timeoutMs = 2000
): Promise<void> {
    const card = gameCardLocator(page, gameId);
    await expect(card).toBeVisible({ timeout: timeoutMs });
    await expect(card.getByText(playerName, { exact: true })).toBeVisible({ timeout: timeoutMs });
}
