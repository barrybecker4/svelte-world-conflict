import { expect } from '../fixtures/base-test';
import type { Page } from '@playwright/test';
import { TIMEOUTS } from '../fixtures/test-data';

/**
 * Wait for game to load completely
 */
export async function waitForGameLoad(page: Page) {
    const gameInterface = page.getByTestId('game-interface');
    await expect(gameInterface).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });

    // Wait for galaxy map to be rendered
    const galaxyMap = page.getByTestId('galaxy-map');
    await expect(galaxyMap).toBeVisible();
}

/**
 * Get time remaining in the game (in seconds)
 */
export async function getTimeRemaining(page: Page): Promise<number> {
    const timerDisplay = page.getByTestId('time-remaining');
    const text = await timerDisplay.textContent();

    // Parse "M:SS" format
    const match = text?.match(/(\d+):(\d{2})/);
    if (!match) return 0;

    const minutes = parseInt(match[1]);
    const seconds = parseInt(match[2]);
    return minutes * 60 + seconds;
}

/**
 * Wait for game to complete (timer expires or winner determined)
 */
export async function waitForGameCompletion(page: Page, maxWaitMs?: number) {
    const timeout = maxWaitMs || TIMEOUTS.GAME_COMPLETION;

    // Wait for game over indicator
    const gameOverIndicator = page.locator('[data-testid="game-result"], text=/game over|winner|victory/i');

    await expect(gameOverIndicator.first()).toBeVisible({ timeout });
}

/**
 * Check if game has completed
 */
export async function isGameCompleted(page: Page): Promise<boolean> {
    const gameResult = page.getByTestId('game-result');
    return await gameResult.isVisible().catch(() => false);
}

/**
 * Get connection status
 */
export async function isConnected(page: Page): Promise<boolean> {
    const connectionStatus = page.getByTestId('connection-status');
    const text = await connectionStatus.textContent();
    return text?.toLowerCase().includes('connected') || false;
}

/**
 * Wait for WebSocket connection
 */
export async function waitForConnection(page: Page) {
    // Wait for connection status to show connected
    await page.waitForFunction(
        () => {
            const status = document.querySelector('[data-testid="connection-status"]');
            return status?.textContent?.toLowerCase().includes('connected');
        },
        { timeout: TIMEOUTS.WEBSOCKET_CONNECT }
    );
}

/**
 * Get player stats from the info panel
 */
export async function getPlayerStats(page: Page): Promise<{
    planets: number;
    ships: number;
    resources: number;
}> {
    // Default values if elements not found
    let planets = 0;
    let ships = 0;
    let resources = 0;

    try {
        const planetsEl = page.getByTestId('player-planets');
        const shipsEl = page.getByTestId('player-ships');
        const resourcesEl = page.getByTestId('player-resources');

        const planetsText = await planetsEl.textContent().catch(() => '0');
        const shipsText = await shipsEl.textContent().catch(() => '0');
        const resourcesText = await resourcesEl.textContent().catch(() => '0');

        planets = parseInt(planetsText?.match(/\d+/)?.[0] || '0');
        ships = parseInt(shipsText?.match(/\d+/)?.[0] || '0');
        resources = parseInt(resourcesText?.match(/\d+/)?.[0] || '0');
    } catch {
        // Elements may not exist yet
    }

    return { planets, ships, resources };
}

/**
 * Get leaderboard data
 */
export async function getLeaderboard(page: Page): Promise<Array<{
    name: string;
    planets: number;
    ships: number;
}>> {
    const leaderboard = page.getByTestId('leaderboard');
    await expect(leaderboard).toBeVisible();

    const entries = await leaderboard.locator('[data-testid^="leaderboard-entry-"]').all();

    const results: Array<{ name: string; planets: number; ships: number }> = [];

    for (const entry of entries) {
        const name = await entry.locator('[data-testid="player-name"]').textContent().catch(() => '');
        const planets = await entry.locator('[data-testid="player-planets"]').textContent().catch(() => '0');
        const ships = await entry.locator('[data-testid="player-ships"]').textContent().catch(() => '0');

        results.push({
            name: name?.trim() || '',
            planets: parseInt(planets?.match(/\d+/)?.[0] || '0'),
            ships: parseInt(ships?.match(/\d+/)?.[0] || '0')
        });
    }

    return results;
}

/**
 * Click on a planet by ID
 */
export async function clickPlanet(page: Page, planetId: number) {
    const planet = page.getByTestId(`planet-${planetId}`);
    await expect(planet).toBeVisible();
    await planet.click();
}

/**
 * Wait for state to synchronize across multiple player pages
 */
export async function waitForStateSync(pages: Page[]): Promise<void> {
    // Give time for WebSocket updates to propagate
    await Promise.all(
        pages.map(page => page.waitForTimeout(TIMEOUTS.STATE_SYNC))
    );
}

/**
 * Verify all players see the same connection status
 */
export async function verifyAllConnected(pages: Page[]): Promise<void> {
    console.log(`Verifying ${pages.length} players are connected...`);

    await Promise.all(
        pages.map(async (page, index) => {
            await waitForConnection(page);
            console.log(`Player ${index + 1} connected`);
        })
    );

    console.log('All players connected');
}

/**
 * Dismiss any open modals
 */
export async function dismissAnyModals(page: Page) {
    // Check for any modal close buttons
    const closeButton = page.locator('button:has-text("Cancel"), button:has-text("Close")').first();
    if (await closeButton.isVisible().catch(() => false)) {
        await closeButton.click();
        await page.waitForTimeout(200);
    }

    // Press Escape key to close any other modals
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
}
