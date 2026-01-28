import { expect } from '../fixtures/base-test';
import type { Page } from '@playwright/test';
import { TIMEOUTS } from '../fixtures/test-data';

/**
 * Wait for game to load: game-interface and game-board visible
 */
export async function waitForGameLoad(page: Page): Promise<void> {
    const gameInterface = page.getByTestId('game-interface');
    await expect(gameInterface).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
    const gameBoard = page.getByTestId('game-board');
    await expect(gameBoard).toBeVisible({ timeout: TIMEOUTS.ELEMENT_LOAD });
}

/**
 * Get game ID from current page URL
 */
function getGameIdFromPage(page: Page): string | null {
    const match = page.url().match(/\/game\/([a-zA-Z0-9_-]+)/);
    return match ? match[1] : null;
}

/**
 * Fetch game record via API
 */
export async function getGameApi(page: Page): Promise<Record<string, unknown>> {
    const gameId = getGameIdFromPage(page);
    if (!gameId) throw new Error('Could not extract game ID from URL');
    const response = await page.request.get(`/api/game/${gameId}`, { timeout: 10000 });
    if (!response.ok()) throw new Error(`Failed to fetch game: ${response.status()}`);
    return (await response.json()) as Record<string, unknown>;
}

/**
 * Wait for state to synchronize across pages (e.g. after WebSocket updates)
 */
export async function waitForStateSync(pages: Page[]): Promise<void> {
    await Promise.all(pages.map((p) => p.waitForTimeout(TIMEOUTS.STATE_SYNC)));
}
