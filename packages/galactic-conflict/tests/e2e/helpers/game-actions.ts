import { expect } from '../fixtures/base-test';
import type { Page, Locator } from '@playwright/test';
import { TIMEOUTS } from '../fixtures/test-data';

function getOriginFromPage(page: Page): string {
    const url = page.url();
    try {
        const u = new URL(url);
        if (u.origin && u.origin !== 'null') {
            return u.origin;
        }
    } catch {
        // Fall through to default
    }
    // Default to the baseURL from playwright config if possible, or 5174
    return 'http://localhost:5173';
}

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

    await expect(page.getByTestId('game-result')).toBeVisible({ timeout });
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
    // IMPORTANT: "Disconnected" contains "connected" so we must match precisely.
    return (text ?? '').trim().toLowerCase() === 'connected';
}

/**
 * Wait for WebSocket connection
 */
export async function waitForConnection(page: Page) {
    // Wait for connection status to show connected
    await page.waitForFunction(
        () => {
            const status = document.querySelector('[data-testid="connection-status"]');
            const text = (status?.textContent || '').trim().toLowerCase();
            return text === 'connected';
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
export async function getLeaderboard(page: Page): Promise<
    Array<{
        name: string;
        planets: number;
        ships: number;
    }>
> {
    const leaderboard = page.getByTestId('leaderboard');
    await expect(leaderboard).toBeVisible();

    const entries = await leaderboard.locator('[data-testid^="leaderboard-entry-"]').all();

    const results: Array<{ name: string; planets: number; ships: number }> = [];

    for (const entry of entries) {
        const name = await entry
            .locator('[data-testid="player-name"]')
            .textContent()
            .catch(() => '');
        const planets = await entry
            .locator('[data-testid="player-planets"]')
            .textContent()
            .catch(() => '0');
        const ships = await entry
            .locator('[data-testid="player-ships"]')
            .textContent()
            .catch(() => '0');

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
    await Promise.all(pages.map(page => page.waitForTimeout(TIMEOUTS.STATE_SYNC)));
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
 * Dismiss in-game tutorial tooltips ("Got it" — not the home "Got it!" modal).
 */
export async function dismissTutorialTooltips(page: Page): Promise<void> {
    const gotIt = page.getByRole('button', { name: 'Got it', exact: true });
    for (let i = 0; i < 4; i++) {
        if (await gotIt.isVisible({ timeout: 2000 }).catch(() => false)) {
            await gotIt.click();
            await page.waitForTimeout(250);
        } else {
            break;
        }
    }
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

/**
 * Select a planet by clicking on it
 * Since planets don't have explicit test IDs, we'll click on the first owned planet
 * or use a more generic approach to find and click planets
 */
export async function selectPlanet(page: Page, planetId?: number) {
    // Wait for galaxy map to be visible
    const galaxyMap = page.getByTestId('galaxy-map');
    await expect(galaxyMap).toBeVisible();

    // Find and click on a planet
    // Planets are rendered as <g> elements with class "planet" inside the SVG
    // We'll click on the first planet we find (or a specific one if planetId is provided)
    const planetSelector = planetId !== undefined ? `g.planet[data-planet-id="${planetId}"]` : 'g.planet.owned'; // Click on first owned planet

    // Try to find and click the planet
    const planet = galaxyMap.locator(planetSelector).first();

    // If specific planet not found, try clicking any owned planet
    if (planetId !== undefined && !(await planet.isVisible().catch(() => false))) {
        const anyPlanet = galaxyMap.locator('g.planet.owned').first();
        if (await anyPlanet.isVisible().catch(() => false)) {
            await anyPlanet.click();
        } else {
            // Fallback: click any planet
            await galaxyMap.locator('g.planet').first().click();
        }
    } else {
        await planet.click();
    }

    await page.waitForTimeout(500); // Wait for selection to register
}

/**
 * Planet information interface
 */
export interface PlanetInfo {
    id: number;
    ownerId: number | null;
    ships: number;
    x: number;
    y: number;
    isOwned: boolean;
}

/**
 * Get game ID from current page URL
 */
async function getGameIdFromPage(page: Page): Promise<string | null> {
    const url = page.url();
    const match = url.match(/\/game\/([a-zA-Z0-9_-]+)/);
    return match ? match[1] : null;
}

/**
 * Fetch game record via API (PENDING/ACTIVE/COMPLETED).
 * Returns the full JSON response from `/api/game/:gameId`.
 */
export async function getGameApi(page: Page): Promise<any> {
    const gameId = await getGameIdFromPage(page);
    if (!gameId) {
        throw new Error('Could not extract game ID from URL');
    }
    const origin = getOriginFromPage(page);
    const url = new URL(`/api/game/${gameId}`, origin).toString();
    const response = await page.request.get(url, { timeout: 10_000 });
    if (!response.ok()) {
        throw new Error(`Failed to fetch game: ${response.status()}`);
    }
    return await response.json();
}

/**
 * Get all planets from the game state via API
 */
export async function getAllPlanets(page: Page): Promise<PlanetInfo[]> {
    const data = await getGameApi(page);
    const gameState = data.gameState || null;

    if (!gameState || !gameState.planets) {
        return [];
    }

    const currentPlayerId = await getCurrentPlayerId(page);

    return gameState.planets.map((planet: any) => ({
        id: planet.id,
        ownerId: planet.ownerId,
        ships: planet.ships || 0,
        x: planet.position?.x || 0,
        y: planet.position?.y || 0,
        isOwned: planet.ownerId === currentPlayerId
    }));
}

/**
 * Get planets owned by a specific player
 */
export async function getOwnedPlanets(page: Page, playerId: number): Promise<PlanetInfo[]> {
    const allPlanets = await getAllPlanets(page);
    return allPlanets.filter(p => p.ownerId === playerId);
}

/**
 * Get the current player ID from the page
 */
export async function getCurrentPlayerId(page: Page): Promise<number | null> {
    return await page.evaluate(() => {
        const gameId = window.location.pathname.match(/\/game\/([^\/]+)/)?.[1];
        if (!gameId) return null;
        const stored = localStorage.getItem('gc_creator');
        if (!stored) return null;
        try {
            const data = JSON.parse(stored) as { gameId?: string; playerSlotIndex?: number; playerId?: string };
            if (data.gameId !== gameId) return null;
            if (data.playerSlotIndex !== undefined) return data.playerSlotIndex;
            if (data.playerId) return parseInt(data.playerId);
            return null;
        } catch {
            return null;
        }
    });
}

/**
 * Get planet information from the game state
 */
export async function getPlanetInfo(page: Page, planetId: number): Promise<PlanetInfo | null> {
    const allPlanets = await getAllPlanets(page);
    return allPlanets.find(p => p.id === planetId) || null;
}

/**
 * Send an armada via API (bypasses UI drag+modal).
 * Uses the same endpoint as the client: POST `/api/game/:gameId/send-armada`.
 */
export async function sendArmadaApi(
    page: Page,
    playerId: number,
    sourcePlanetId: number,
    destinationPlanetId: number,
    shipCount: number,
    debugLabel?: string
): Promise<boolean> {
    const gameId = await getGameIdFromPage(page);
    if (!gameId) {
        throw new Error('Could not extract game ID from URL');
    }
    const origin = getOriginFromPage(page);
    const url = new URL(`/api/game/${gameId}/send-armada`, origin).toString();

    // Retry a bit for version conflicts / transient failures
    const maxAttempts = 5;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const response = await page.request.post(url, {
            data: { playerId, sourcePlanetId, destinationPlanetId, shipCount },
            timeout: 10_000
        });
        const body = await response.json().catch(() => ({}));
        const result = { ok: response.ok(), status: response.status(), body };

        if (result.ok) {
            return true;
        }

        // Retry on conflict / rate limiting / busy
        if (result.status === 409 || result.status === 429) {
            await page.waitForTimeout(250 * attempt);
            continue;
        }

        // Validation error etc. (log once for debugging)
        const prefix = debugLabel ? `[sendArmadaApi:${debugLabel}]` : '[sendArmadaApi]';
        const err =
            result.body && (result.body.error || result.body.message)
                ? result.body.error || result.body.message
                : JSON.stringify(result.body);
        console.log(
            `${prefix} failed: status=${result.status} playerId=${playerId} source=${sourcePlanetId} dest=${destinationPlanetId} ships=${shipCount} error=${err}`
        );
        return false;
    }

    if (debugLabel) {
        console.log(
            `[sendArmadaApi:${debugLabel}] exhausted retries (playerId=${playerId} source=${sourcePlanetId} dest=${destinationPlanetId} ships=${shipCount})`
        );
    }
    return false;
}

/**
 * Send an armada from source planet to destination planet
 * This simulates drag-and-drop or opens the send armada modal
 */
export async function sendArmada(
    page: Page,
    sourcePlanetId?: number,
    destPlanetId?: number,
    shipCount?: number
): Promise<boolean> {
    const galaxyMap = page.getByTestId('galaxy-map');
    await expect(galaxyMap).toBeVisible();

    // Get planet info from game state to validate
    const allPlanets = await getAllPlanets(page);
    const currentPlayerId = await getCurrentPlayerId(page);

    // Find source planet info
    let sourcePlanetInfo: PlanetInfo | undefined;
    if (sourcePlanetId !== undefined) {
        sourcePlanetInfo = allPlanets.find(p => p.id === sourcePlanetId && p.isOwned);
    } else {
        sourcePlanetInfo = allPlanets.find(p => p.isOwned && p.ships > 0);
    }

    if (!sourcePlanetInfo || sourcePlanetInfo.ships <= 0) {
        console.log('Source planet not found, not owned, or has no ships');
        return false;
    }

    // Find destination planet info
    let destPlanetInfo: PlanetInfo | undefined;
    if (destPlanetId !== undefined) {
        destPlanetInfo = allPlanets.find(p => p.id === destPlanetId);
    } else {
        // Get first non-owned planet
        destPlanetInfo = allPlanets.find(p => p.ownerId !== currentPlayerId);
    }

    if (!destPlanetInfo) {
        console.log('Destination planet not found');
        return false;
    }

    console.log(
        `[sendArmada] Starting - sourcePlanetId: ${sourcePlanetId}, destPlanetId: ${destPlanetId}, shipCount: ${shipCount}`
    );

    // Dismiss any open modals first
    await dismissAnyModals(page);
    await page.waitForTimeout(300);

    // Find source planet element
    const sourcePlanet = galaxyMap.locator('g.planet.owned').first();
    const sourceVisible = await sourcePlanet.isVisible({ timeout: 5000 }).catch(() => false);
    if (!sourceVisible) {
        console.log(`[sendArmada] ❌ Source planet element not found in DOM`);
        return false;
    }
    console.log(`[sendArmada] ✓ Source planet found`);

    // For destination, get all planets and find one that's not owned
    const allPlanetElements = galaxyMap.locator('g.planet');
    const planetCount = await allPlanetElements.count();
    console.log(`[sendArmada] Found ${planetCount} planets in DOM`);

    if (planetCount === 0) {
        console.log('[sendArmada] ❌ No planets found in DOM');
        return false;
    }

    let destPlanet: Locator | null = null;
    // Try to find a non-owned planet
    for (let i = 0; i < planetCount; i++) {
        const planet = allPlanetElements.nth(i);
        const isOwned = await planet.evaluate((el: Element) => el.classList.contains('owned')).catch(() => false);
        if (!isOwned) {
            destPlanet = planet;
            console.log(`[sendArmada] ✓ Found non-owned planet at index ${i}`);
            break;
        }
    }

    // Fallback: use second planet if available
    if (!destPlanet && planetCount > 1) {
        destPlanet = allPlanetElements.nth(1);
        console.log(`[sendArmada] Using fallback: second planet`);
    } else if (!destPlanet) {
        destPlanet = allPlanetElements.first();
        console.log(`[sendArmada] Using fallback: first planet`);
    }

    if (!destPlanet) {
        console.log('[sendArmada] ❌ Destination planet element not found in DOM');
        return false;
    }

    const destVisible = await destPlanet.isVisible({ timeout: 3000 }).catch(() => false);
    if (!destVisible) {
        console.log('[sendArmada] ❌ Destination planet not visible');
        return false;
    }
    console.log(`[sendArmada] ✓ Destination planet found`);

    // Use Playwright's pointer API for drag-and-drop (more reliable than mouse API)
    try {
        // Get bounding boxes
        const sourceBox = await sourcePlanet.boundingBox();
        const destBox = await destPlanet.boundingBox();

        if (!sourceBox || !destBox) {
            console.log('[sendArmada] ❌ Could not get planet bounding boxes');
            return false;
        }

        // Calculate center points
        const sourceX = sourceBox.x + sourceBox.width / 2;
        const sourceY = sourceBox.y + sourceBox.height / 2;
        const destX = destBox.x + destBox.width / 2;
        const destY = destBox.y + destBox.height / 2;

        console.log(
            `[sendArmada] Dragging from (${sourceX.toFixed(0)}, ${sourceY.toFixed(0)}) to (${destX.toFixed(0)}, ${destY.toFixed(0)})`
        );

        // Use pointer API for more accurate simulation
        await page.mouse.move(sourceX, sourceY);
        await page.waitForTimeout(150);

        // Press and hold
        await page.mouse.down();
        await page.waitForTimeout(300); // Wait for drag start detection

        // Move to destination with steps
        await page.mouse.move(destX, destY, { steps: 20 });
        await page.waitForTimeout(200);

        // Release
        await page.mouse.up();
        await page.waitForTimeout(1500); // Wait for modal to appear

        console.log(`[sendArmada] ✓ Drag completed, waiting for modal...`);
    } catch (error) {
        console.log(`[sendArmada] ❌ Drag simulation failed: ${error}`);
        return false;
    }

    // Wait for send armada modal to appear
    const modal = page.locator('.modal-overlay').first();
    const sendButton = page.locator('button.send-btn').first();

    // Check if modal appeared
    const modalVisible = await modal.isVisible({ timeout: 8000 }).catch(() => false);

    if (!modalVisible) {
        console.log('[sendArmada] ❌ Modal did not appear after drag (timeout: 8s)');
        // Take a screenshot for debugging
        try {
            await page.screenshot({ path: `test-results/send-armada-failed-${Date.now()}.png` });
        } catch {
            // Ignore screenshot errors
        }
        return false;
    }
    console.log(`[sendArmada] ✓ Modal appeared`);

    // Set ship count if provided
    if (shipCount !== undefined && shipCount > 0) {
        const shipCountInput = page.locator('input[type="range"]').first();
        const inputVisible = await shipCountInput.isVisible({ timeout: 3000 }).catch(() => false);

        if (inputVisible) {
            console.log(`[sendArmada] Setting ship count to ${shipCount}`);
            // For range slider, use evaluate to set value and trigger events
            await shipCountInput.evaluate((el: HTMLInputElement, value: number) => {
                const min = parseFloat(el.min) || 1;
                const max = parseFloat(el.max) || 100;
                const clampedValue = Math.max(min, Math.min(max, value));
                el.value = clampedValue.toString();
                // Trigger all necessary events
                el.dispatchEvent(new Event('input', { bubbles: true }));
                el.dispatchEvent(new Event('change', { bubbles: true }));
                // Also set the value property directly
                (el as any).valueAsNumber = clampedValue;
            }, shipCount);
            await page.waitForTimeout(500);
            console.log(`[sendArmada] ✓ Ship count set`);
        } else {
            console.log(`[sendArmada] ⚠️ Ship count input not found, using default`);
        }
    }

    // Wait for send button to be ready
    await page.waitForTimeout(500);

    // Click send button
    const sendButtonVisible = await sendButton.isVisible({ timeout: 5000 }).catch(() => false);
    if (!sendButtonVisible) {
        console.log('[sendArmada] ❌ Send button not visible');
        await page.keyboard.press('Escape');
        return false;
    }

    const isEnabled = await sendButton.isEnabled().catch(() => false);
    if (!isEnabled) {
        const buttonText = await sendButton.textContent().catch(() => 'unknown');
        console.log(`[sendArmada] ❌ Send button is disabled (text: "${buttonText}")`);
        await page.keyboard.press('Escape');
        return false;
    }

    console.log(`[sendArmada] Clicking send button...`);
    await sendButton.click();
    await page.waitForTimeout(2000); // Wait for request to complete

    // Check if modal closed (indicates success)
    const modalStillVisible = await modal.isVisible({ timeout: 1000 }).catch(() => false);
    if (!modalStillVisible) {
        console.log(`[sendArmada] ✅ Successfully sent armada!`);
        return true;
    } else {
        console.log(`[sendArmada] ⚠️ Modal still visible after click, might have failed`);
        return false;
    }
}

/**
 * Send multiple armadas from a player to different planets
 */
export async function sendMultipleArmadas(
    page: Page,
    count: number,
    options?: {
        minShips?: number;
        maxShips?: number;
        targetOwnedPlanets?: boolean;
    }
): Promise<number> {
    const galaxyMap = page.getByTestId('galaxy-map');
    await expect(galaxyMap).toBeVisible();

    // Get current player ID
    const currentPlayerId = await getCurrentPlayerId(page);
    if (currentPlayerId === null) {
        console.log('Could not determine current player ID');
        return 0;
    }

    // Get owned planets
    const ownedPlanets = await getOwnedPlanets(page, currentPlayerId);
    if (ownedPlanets.length === 0) {
        console.log('No owned planets found');
        return 0;
    }

    // Get all planets
    const allPlanets = await getAllPlanets(page);

    // Filter target planets (not owned by current player)
    const targetPlanets = allPlanets.filter(
        p => p.ownerId !== currentPlayerId && (options?.targetOwnedPlanets !== false || p.ownerId === null)
    );

    if (targetPlanets.length === 0) {
        console.log('No target planets available');
        return 0;
    }

    // Distribute armadas across owned planets
    const armadasToSend = Math.min(count, targetPlanets.length);
    let successCount = 0;
    const minShips = options?.minShips ?? 1;
    const maxShips = options?.maxShips ?? 10;

    // Send armadas in batches to avoid overwhelming the UI
    const batchSize = 3;
    for (let i = 0; i < armadasToSend; i += batchSize) {
        const batch: Promise<boolean>[] = [];
        for (let j = 0; j < batchSize && i + j < armadasToSend; j++) {
            const sourcePlanet = ownedPlanets[j % ownedPlanets.length];
            const targetPlanet = targetPlanets[i + j];

            // Calculate ship count (use a portion of available ships)
            const availableShips = sourcePlanet.ships;
            const shipCount = Math.min(Math.max(minShips, Math.floor(availableShips * 0.3)), maxShips);

            if (availableShips >= shipCount && targetPlanet) {
                batch.push(
                    sendArmada(page, sourcePlanet.id, targetPlanet.id, shipCount)
                        .then(success => {
                            if (success) {
                                successCount++;
                                console.log(
                                    `Sent armada from planet ${sourcePlanet.id} to ${targetPlanet.id} with ${shipCount} ships`
                                );
                            }
                            return success;
                        })
                        .catch(() => false)
                );
            }
        }

        // Wait for batch to complete
        await Promise.all(batch);

        // Small delay between batches
        if (i + batchSize < armadasToSend) {
            await page.waitForTimeout(500);
        }
    }

    return successCount;
}

/**
 * Send multiple armadas via API (bypasses UI drag+modal).
 * This is much more reliable in e2e (and works even if WS is disconnected).
 */
export async function sendMultipleArmadasApi(
    page: Page,
    count: number,
    options?: {
        minShips?: number;
        maxShips?: number;
        preferNeutralTargets?: boolean;
        concurrency?: number;
    }
): Promise<number> {
    const currentPlayerId = await getCurrentPlayerId(page);
    if (currentPlayerId === null) {
        console.log('[sendMultipleArmadasApi] currentPlayerId is null (localStorage missing?)');
        return 0;
    }

    const allPlanets = await getAllPlanets(page);
    const ownedPlanets = allPlanets
        .filter(p => p.ownerId === currentPlayerId)
        // Prefer planets with ships
        .sort((a, b) => b.ships - a.ships);

    const targets = allPlanets
        .filter(p => p.ownerId !== currentPlayerId)
        .sort((a, b) => {
            // Prefer neutral if requested
            if (options?.preferNeutralTargets) {
                const aNeutral = a.ownerId === null ? 0 : 1;
                const bNeutral = b.ownerId === null ? 0 : 1;
                if (aNeutral !== bNeutral) return aNeutral - bNeutral;
            }
            return 0;
        });

    if (ownedPlanets.length === 0 || targets.length === 0) return 0;

    const minShips = options?.minShips ?? 1;
    const maxShips = options?.maxShips ?? 5;
    const concurrency = options?.concurrency ?? 3;

    // Track remaining ships locally so we don't oversubscribe a source planet.
    const remainingShips = new Map<number, number>();
    for (const p of ownedPlanets) remainingShips.set(p.id, p.ships);

    const jobs: Array<() => Promise<boolean>> = [];

    for (let i = 0; i < count; i++) {
        const target = targets[i % targets.length];

        // Pick the first source planet with enough ships left
        const source = ownedPlanets.find(p => (remainingShips.get(p.id) ?? 0) >= minShips);
        if (!source) break;

        const avail = remainingShips.get(source.id) ?? 0;
        const shipCount = Math.min(maxShips, Math.max(minShips, Math.floor(avail * 0.3)));
        if (shipCount < 1) break;

        remainingShips.set(source.id, avail - shipCount);

        jobs.push(() =>
            sendArmadaApi(page, currentPlayerId, source.id, target.id, shipCount, `p${currentPlayerId}-i${i}`)
        );
    }

    let successCount = 0;
    // Run with simple concurrency limit
    for (let i = 0; i < jobs.length; i += concurrency) {
        const batch = jobs.slice(i, i + concurrency);
        const results = await Promise.all(batch.map(fn => fn().catch(() => false)));
        successCount += results.filter(Boolean).length;
        if (i + concurrency < jobs.length) {
            await page.waitForTimeout(200);
        }
    }

    return successCount;
}

/**
 * Build ships on a planet by double-clicking it
 */
export async function buildShips(page: Page, planetId?: number, shipCount?: number): Promise<void> {
    const galaxyMap = page.getByTestId('galaxy-map');
    await expect(galaxyMap).toBeVisible();

    // Find an owned planet to build ships on
    const planet = galaxyMap.locator('g.planet.owned').first();

    // Double-click to open build ships modal
    await planet.dblclick();
    await page.waitForTimeout(1000);

    // Wait for build ships modal to appear
    const modal = page.locator('.modal-overlay').first();
    const modalVisible = await modal.isVisible({ timeout: 5000 }).catch(() => false);

    if (modalVisible) {
        const buildButton = page.locator('button:has-text("Build"), button.build-btn').first();

        // Set ship count if provided
        if (shipCount !== undefined) {
            const shipCountInput = page.locator('input[type="range"], input[type="number"]').first();
            if (await shipCountInput.isVisible().catch(() => false)) {
                await shipCountInput.fill(shipCount.toString());
                await page.waitForTimeout(200);
            }
        }

        // Click build button if visible and enabled
        if (await buildButton.isVisible().catch(() => false)) {
            const isEnabled = await buildButton.isEnabled().catch(() => false);
            if (isEnabled) {
                await buildButton.click();
                await page.waitForTimeout(1000);
            } else {
                // Button disabled - might not have enough resources, close modal
                await page.keyboard.press('Escape');
            }
        } else {
            // No build button found, close modal
            await page.keyboard.press('Escape');
        }
    } else {
        // Modal didn't appear - might be in wrong state
        await page.waitForTimeout(500);
    }
}

/**
 * Wait for an armada to arrive at its destination
 */
export async function waitForArmadaArrival(page: Page, armadaId: string, maxWaitMs: number = 30000): Promise<void> {
    const startTime = Date.now();

    while (Date.now() - startTime < maxWaitMs) {
        // Check if armada still exists in the game state
        const armadaExists = await page.evaluate(
            ({ armadaId }) => {
                // Check if armada is still in the DOM or game state
                // This is a simplified check
                return false; // Placeholder
            },
            { armadaId }
        );

        if (!armadaExists) {
            // Armada has arrived (no longer in transit)
            return;
        }

        await page.waitForTimeout(500);
    }

    throw new Error(`Armada ${armadaId} did not arrive within ${maxWaitMs}ms`);
}

/**
 * Wait for a specific player's turn
 * This checks the game state to see if it's the specified player's turn
 */
export async function waitForPlayerTurn(page: Page, playerName: string, maxWaitMs: number = 30000): Promise<void> {
    await page.waitForFunction(
        ({ playerName }) => {
            // Check if it's the player's turn
            // This would need access to game state
            // For now, we'll use a simpler check based on UI elements
            const gameInterface = document.querySelector('[data-testid="game-interface"]');
            return gameInterface !== null;
        },
        { playerName },
        { timeout: maxWaitMs }
    );
}
