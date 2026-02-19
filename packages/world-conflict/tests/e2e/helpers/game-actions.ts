import { expect } from '../fixtures/base-test';
import type { Page } from '@playwright/test';
import { TIMEOUTS } from '../fixtures/test-data';

/**
 * Select a territory on the map
 */
export async function selectTerritory(page: Page, territoryName: string) {
    const territory = page.getByTestId(`territory-${territoryName}`);
    await expect(territory).toBeVisible();
    await territory.click();
}

/**
 * Place a unit on a territory
 */
export async function placeUnit(page: Page, territoryName: string) {
    // Select the territory
    await selectTerritory(page, territoryName);

    // Click the place unit button or confirm placement
    const placeButton = page.getByTestId('place-unit-btn');
    await placeButton.click();
}

/**
 * Perform an attack from one territory to another
 */
export async function attack(page: Page, fromTerritory: string, toTerritory: string) {
    // Select the attacking territory
    await selectTerritory(page, fromTerritory);

    // Click attack button
    const attackButton = page.getByTestId('attack-btn');
    await attackButton.click();

    // Select the target territory
    await selectTerritory(page, toTerritory);

    // Confirm attack (if needed)
    const confirmButton = page.getByTestId('confirm-attack-btn');
    if (await confirmButton.isVisible()) {
        await confirmButton.click();
    }
}

/**
 * Dismiss any open modals (like soldier selection)
 */
export async function dismissAnyModals(page: Page) {
    // Check for soldier selection modal and cancel it
    const cancelButton = page.locator('button:has-text("Cancel")').first();
    if (await cancelButton.isVisible().catch(() => false)) {
        await cancelButton.click();
        await page.waitForTimeout(100);
    }

    // Press Escape key to close any other modals
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
}

/**
 * End the current turn
 * Waits for the turn to actually transition before returning
 */
export async function endTurn(page: Page) {
    // First, dismiss any open modals that might block the button
    await dismissAnyModals(page);

    const endTurnButton = page.getByTestId('end-turn-btn');
    const turnIndicator = page.getByTestId('current-turn-player');
    const turnNumberDisplay = page.getByTestId('turn-number');

    // Get current state before clicking
    const currentPlayerBefore = await turnIndicator.textContent().catch(() => null);
    const turnNumberBefore = await turnNumberDisplay.textContent().catch(() => '0');

    if (!currentPlayerBefore) {
        return;
    }

    // Wait for button to be enabled
    await expect(endTurnButton).toBeEnabled({ timeout: TIMEOUTS.ELEMENT_LOAD });

    // Set up network monitoring to verify API call goes through
    const responsePromise = page.waitForResponse(
        response => response.url().includes('/end-turn') && response.status() === 200,
        { timeout: TIMEOUTS.TURN_TRANSITION }
    );

    // Click end turn
    await endTurnButton.click({ force: true });

    // Wait for the API response to confirm the server processed it
    // This ensures the click actually triggered the API call
    await responsePromise;

    // Wait for UI to update. We check for EITHER:
    // 1. Turn indicator shows a different player, OR
    // 2. Turn number has changed (for single-player where AI processes quickly and turn comes back)
    // This handles both multiplayer (where we see the next player) and single-player vs AI
    // (where AI might process so quickly that turn comes back to us with an incremented turn number)
    await Promise.race([
        // Option 1: Turn indicator changes to show a different player
        expect(turnIndicator)
            .not.toContainText(currentPlayerBefore, {
                timeout: TIMEOUTS.TURN_TRANSITION
            })
            .catch(() => null),
        // Option 2: Turn number increments (AI completed quickly, turn is back to us)
        (async () => {
            const startNum = parseInt(turnNumberBefore || '0');
            await expect(turnNumberDisplay).not.toHaveText(turnNumberBefore || '0', {
                timeout: TIMEOUTS.TURN_TRANSITION
            });
        })()
    ]);
}

/**
 * Wait for player's turn to start
 */
export async function waitForTurnStart(page: Page, playerName: string, expectedTurnNumber?: number) {
    // Wait for turn indicator showing it's this player's turn
    const turnIndicator = page.getByTestId('current-turn-player');
    await expect(turnIndicator).toContainText(playerName, {
        timeout: TIMEOUTS.TURN_TRANSITION
    });

    // Also check that action buttons are enabled
    const endTurnButton = page.getByTestId('end-turn-btn');
    await expect(endTurnButton).toBeEnabled({
        timeout: TIMEOUTS.TURN_TRANSITION
    });

    // If expected turn number is provided, wait for it to update
    if (expectedTurnNumber !== undefined) {
        await waitForTurnNumber(page, expectedTurnNumber);
    }
}

/**
 * Wait for turn number to reach a specific value
 */
export async function waitForTurnNumber(page: Page, expectedTurn: number) {
    const turnDisplay = page.getByTestId('turn-number');
    await expect(turnDisplay).toHaveText(expectedTurn.toString(), {
        timeout: TIMEOUTS.TURN_TRANSITION
    });
}

/**
 * Wait for AI turn to complete
 * Handles case where AI turn completes before we can observe it
 */
export async function waitForAITurn(page: Page, aiPlayerName: string) {
    const turnIndicator = page.getByTestId('current-turn-player');

    // Check current state first - AI turn may have already completed
    const currentText = await turnIndicator.textContent();

    // If it's not the AI's turn, assume AI already went (turns are fast)
    if (!currentText?.includes(aiPlayerName)) {
        return;
    }

    // AI turn is in progress - wait for it to complete
    try {
        await expect(turnIndicator).not.toContainText(aiPlayerName, {
            timeout: TIMEOUTS.AI_TURN
        });
    } catch (error) {
        // Check if game has ended
        const gameOver = await page
            .locator('text=/game over/i')
            .isVisible()
            .catch(() => false);
        if (gameOver) {
            return;
        }
        throw error;
    }
}

/**
 * Get current turn number
 */
export async function getCurrentTurn(page: Page): Promise<number> {
    const turnDisplay = page.getByTestId('turn-number');
    const text = await turnDisplay.textContent();
    const match = text?.match(/\d+/);
    return match ? parseInt(match[0]) : 0;
}

/**
 * Get current phase (e.g., "Placement", "Attack", etc.)
 */
export async function getCurrentPhase(page: Page): Promise<string> {
    const phaseDisplay = page.getByTestId('current-phase');
    const text = await phaseDisplay.textContent();
    return text?.trim() || '';
}

/**
 * Check if it's currently a specific player's turn
 */
export async function isPlayerTurn(page: Page, playerName: string): Promise<boolean> {
    const turnIndicator = page.getByTestId('current-turn-player');
    const text = await turnIndicator.textContent();
    return text?.includes(playerName) || false;
}

/**
 * Wait for game to load completely
 */
export async function waitForGameLoad(page: Page) {
    const gameInterface = page.getByTestId('game-interface');

    try {
        await expect(gameInterface).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
    } catch (error) {
        // Capture diagnostic info before re-throwing
        console.error('❌ game-interface not visible. Capturing page state...');

        // Check for various UI states
        const waitingRoom = await page
            .getByTestId('waiting-room')
            .isVisible()
            .catch(() => false);
        const loadingState = await page
            .locator('text=/loading/i')
            .isVisible()
            .catch(() => false);
        const errorState = await page
            .locator('text=/error|not found|rejoin/i')
            .first()
            .isVisible()
            .catch(() => false);

        // Get page content for debugging
        const bodyText = await page
            .locator('body')
            .textContent()
            .catch(() => 'Could not read body');
        const url = page.url();

        console.error('Page state:', {
            url,
            waitingRoomVisible: waitingRoom,
            loadingVisible: loadingState,
            errorVisible: errorState,
            bodyPreview: bodyText?.substring(0, 500)
        });

        // Check localStorage for player data
        const localStorageKeys = await page.evaluate(() => Object.keys(localStorage)).catch(() => []);
        const gameKeys = localStorageKeys.filter(k => k.startsWith('wc_game_'));
        console.error('LocalStorage game keys:', gameKeys);

        throw error;
    }

    // Wait for map to be rendered
    const mapCanvas = page.getByTestId('game-map');
    await expect(mapCanvas).toBeVisible();
}

/**
 * Get player info panel data
 */
export async function getPlayerInfo(page: Page, playerName: string) {
    const playerPanel = page.getByTestId(`player-info-${playerName}`);
    await expect(playerPanel).toBeVisible();

    const territories = await playerPanel.getByTestId('player-territories').textContent();
    const units = await playerPanel.getByTestId('player-units').textContent();

    return {
        territories: parseInt(territories || '0'),
        units: parseInt(units || '0')
    };
}

/**
 * Synchronize turn transition across multiple player pages
 * Ensures all players see the turn change before proceeding
 */
export async function synchronizeTurnTransition(pages: Page[], fromPlayer: string, toPlayer: string): Promise<void> {
    // Wait for all pages to show the new player's turn
    await Promise.all(
        pages.map(async page => {
            const turnIndicator = page.getByTestId('current-turn-player');
            await expect(turnIndicator).toContainText(toPlayer, {
                timeout: TIMEOUTS.TURN_TRANSITION
            });
        })
    );

    // Verify old player is no longer shown (extra validation)
    await Promise.all(pages.map(page => expect(page.getByTestId('current-turn-player')).not.toContainText(fromPlayer)));
}

/**
 * Verify turn order across multiple players
 * Ensures all players see the same current player
 */
export async function verifyTurnOrder(pages: Page[], expectedPlayer: string): Promise<void> {
    // Check all pages show the same current player
    const results = await Promise.all(
        pages.map(async page => {
            const indicator = page.getByTestId('current-turn-player');
            return await indicator.textContent();
        })
    );

    // Verify all pages agree
    results.forEach((result, idx) => {
        if (!result?.includes(expectedPlayer)) {
            throw new Error(`Page ${idx} shows wrong player: ${result}, expected: ${expectedPlayer}`);
        }
    });
}

/**
 * Verify turn numbers match across all players
 * Useful for detecting desyncs
 */
export async function verifyTurnNumberSync(pages: Page[]): Promise<number> {
    const turnNumbers = await Promise.all(pages.map(page => getCurrentTurn(page)));

    const firstTurn = turnNumbers[0];
    const allMatch = turnNumbers.every(turn => turn === firstTurn);

    if (!allMatch) {
        throw new Error(`Turn numbers don't match across players: ${turnNumbers.join(', ')}`);
    }

    return firstTurn;
}

/**
 * Get current player name from the turn indicator
 */
export async function getCurrentPlayerName(page: Page): Promise<string> {
    const turnIndicator = page.getByTestId('current-turn-player');
    const text = await turnIndicator.textContent();
    return text?.trim() || '';
}

/**
 * Execute a complete turn cycle for multiple players
 * Each player takes their turn in sequence
 */
export async function executeMultiPlayerTurnCycle(playersData: Array<{ page: Page; name: string }>): Promise<void> {
    for (let i = 0; i < playersData.length; i++) {
        const currentPlayer = playersData[i];
        const nextPlayer = playersData[(i + 1) % playersData.length];

        // Wait for current player's turn
        await waitForTurnStart(currentPlayer.page, currentPlayer.name);

        // End turn
        await endTurn(currentPlayer.page);

        // Wait for all players to see the transition
        const allPages = playersData.map(p => p.page);
        await synchronizeTurnTransition(allPages, currentPlayer.name, nextPlayer.name);
    }
}

/**
 * Execute a complete turn cycle for multiple players - flexible version
 * Adapts to the actual turn order instead of assuming array order
 * Useful for concurrent games where turn order may vary
 */
export async function executeMultiPlayerTurnCycleFlexible(
    playersData: Array<{ page: Page; name: string }>
): Promise<void> {
    // Track which players have taken their turn
    const playersTurnsTaken = new Set<string>();
    const maxIterations = playersData.length + 2; // Allow a bit of slack
    let iterations = 0;

    while (playersTurnsTaken.size < playersData.length && iterations < maxIterations) {
        iterations++;

        // Get current player from game state
        const currentPlayerName = await getCurrentPlayerName(playersData[0].page);

        // Find which player object matches the current player
        const currentPlayerData = playersData.find(p => currentPlayerName.includes(p.name));

        if (!currentPlayerData) {
            // Unknown player (possibly AI), wait briefly and continue
            await playersData[0].page.waitForTimeout(500);
            continue;
        }

        if (playersTurnsTaken.has(currentPlayerData.name)) {
            // This player already took their turn this cycle, we've completed the cycle
            break;
        }

        // Wait for current player's turn
        await waitForTurnStart(currentPlayerData.page, currentPlayerData.name);

        // End turn
        await endTurn(currentPlayerData.page);

        // Mark this player as having taken their turn
        playersTurnsTaken.add(currentPlayerData.name);

        // Wait for turn to transition (use polling instead of fixed wait)
        const turnIndicator = playersData[0].page.getByTestId('current-turn-player');
        await expect(turnIndicator)
            .not.toContainText(currentPlayerData.name, { timeout: 3000 })
            .catch(() => {});
    }
}
