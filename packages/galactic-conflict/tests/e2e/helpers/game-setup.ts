import { expect } from '../fixtures/base-test';
import type { Page } from '@playwright/test';
import { TIMEOUTS } from '../fixtures/test-data';

const CREATOR_STORAGE_KEY = 'gc_creator';

/**
 * Create a game directly via API
 * This bypasses the UI and allows tests to specify exact game configuration
 *
 * @param page - Playwright page
 * @param playerName - Name of the creating player
 * @param config - Game configuration
 * @returns Game ID and player data
 */
export async function createGameWithSeed(
    page: Page,
    playerName: string,
    config: {
        playerSlots?: Array<{
            type: 'Set' | 'Open' | 'AI' | 'Off' | 'Disabled';
            name?: string;
            slotIndex: number;
            difficulty?: string;
        }>;
        settings?: {
            durationMinutes?: number;
            neutralPlanetCount?: number;
            armadaSpeed?: number;
            productionRate?: number;
        };
        gameType?: 'MULTIPLAYER' | 'AI' | 'SINGLEPLAYER';
    }
): Promise<{ gameId: string; player: any; status: string }> {
    console.log(`Creating game for ${playerName}...`);

    // Map settings to API format
    const apiSettings: Record<string, any> = {};
    if (config.settings) {
        if (config.settings.durationMinutes !== undefined) {
            apiSettings.gameDuration = config.settings.durationMinutes;
        }
        if (config.settings.neutralPlanetCount !== undefined) {
            apiSettings.neutralPlanetCount = config.settings.neutralPlanetCount;
        }
        if (config.settings.armadaSpeed !== undefined) {
            apiSettings.armadaSpeed = config.settings.armadaSpeed;
        }
        if (config.settings.productionRate !== undefined) {
            apiSettings.productionRate = config.settings.productionRate;
        }
    }

    const response = (await page.request
        .post('/api/game/new', {
            data: {
                playerName,
                playerSlots: config.playerSlots,
                settings: apiSettings,
                gameType: config.gameType
            },
            timeout: 10000
        })
        .then(r => r.json())) as any;

    if (!response.gameId) {
        throw new Error(`Game creation failed: ${JSON.stringify(response)}`);
    }

    console.log(`Game created: ${response.gameId}, status: ${response.status}`);

    await page.evaluate(
        ({ storageKey, gameId, player }) => {
            localStorage.setItem(
                storageKey,
                JSON.stringify({
                    gameId,
                    playerId: player.slotIndex.toString(),
                    playerSlotIndex: player.slotIndex,
                    playerName: player.name,
                    isCreator: true
                })
            );
        },
        { storageKey: CREATOR_STORAGE_KEY, gameId: response.gameId, player: response.player }
    );

    return {
        gameId: response.gameId,
        player: response.player,
        status: response.status
    };
}

/**
 * Join an existing game by game ID
 */
export async function joinExistingGame(page: Page, gameId: string, playerName: string): Promise<void> {
    console.log(`${playerName} joining game ${gameId}...`);

    // Navigate to home page first to establish context
    await page.goto('/');

    // First, fetch the game to find an open slot
    const gameData = (await page.request
        .get(`/api/game/${gameId}`, {
            timeout: 10000
        })
        .then(r => r.json())) as any;

    // For PENDING games, check pendingConfiguration.playerSlots for open slots
    // For ACTIVE games, we can't join, so this shouldn't happen
    if (gameData.status !== 'PENDING') {
        throw new Error(`Cannot join game: status is ${gameData.status}`);
    }

    if (!gameData.pendingConfiguration || !gameData.pendingConfiguration.playerSlots) {
        console.error('Game data:', JSON.stringify(gameData, null, 2));
        throw new Error('Game configuration not available');
    }

    // Find available open slots by checking which slots are:
    // 1. Configured as 'Open' type
    // 2. Not already taken by a player
    const joinedSlotIndices = new Set((gameData.players || []).map((p: any) => p.slotIndex));
    const availableSlots = gameData.pendingConfiguration.playerSlots.filter(
        (slot: any) => slot.type === 'Open' && !joinedSlotIndices.has(slot.slotIndex)
    );

    if (availableSlots.length === 0) {
        console.error('Available slots:', JSON.stringify(gameData.pendingConfiguration.playerSlots, null, 2));
        console.error('Already joined players:', JSON.stringify(gameData.players, null, 2));
        throw new Error('No open slots available');
    }

    // Try to join the first available slot
    // If it fails (race condition), we'll retry with the next slot
    let joinResponse: any;
    let lastError: Error | null = null;

    for (const slot of availableSlots) {
        const slotIndex = slot.slotIndex;
        console.log(`${playerName} attempting to join at slot ${slotIndex}...`);

        try {
            const joinRes = await page.request.post(`/api/game/${gameId}/join`, {
                data: { playerName, slotIndex },
                timeout: 10000
            });

            if (!joinRes.ok()) {
                const err = await joinRes.json().catch(() => ({}));
                throw new Error(err.error || `Join failed: ${joinRes.status()}`);
            }

            joinResponse = await joinRes.json();

            // Success!
            break;
        } catch (error) {
            lastError = error instanceof Error ? error : new Error(String(error));
            // If error indicates slot is taken, try next slot
            if (
                lastError.message.includes('slot') ||
                lastError.message.includes('taken') ||
                lastError.message.includes('failed')
            ) {
                console.log(`Slot ${slotIndex} failed, trying next available slot...`);
                continue;
            }
            // Otherwise, rethrow the error
            throw lastError;
        }
    }

    if (!joinResponse) {
        throw lastError || new Error('Failed to join any available slot');
    }

    console.log(`${playerName} joined, slot: ${joinResponse.player.slotIndex}`);

    // Check if game auto-started
    const gameStarted = joinResponse.gameStarted === true;
    if (gameStarted) {
        console.log(`${playerName} joined - game auto-started (all slots filled)`);
    }

    await page.evaluate(
        ({ storageKey, gameId, player }) => {
            localStorage.setItem(
                storageKey,
                JSON.stringify({
                    gameId,
                    playerId: player.slotIndex.toString(),
                    playerSlotIndex: player.slotIndex,
                    playerName: player.name,
                    isCreator: false
                })
            );
        },
        { storageKey: CREATOR_STORAGE_KEY, gameId, player: joinResponse.player }
    );

    // Navigate to the game page
    await navigateToGame(page, gameId);

    // Wait for waiting room or game interface to appear
    const waitingRoom = page.getByTestId('waiting-room');
    const gameInterface = page.getByTestId('game-interface');

    // If game auto-started, expect game interface; otherwise wait for either
    if (gameStarted) {
        console.log(`${playerName} waiting for game interface (auto-started)...`);
        await expect(gameInterface).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
        console.log(`${playerName} in game interface`);
    } else {
        // Wait for either waiting room or game interface (game might have started between join and navigation)
        console.log(`${playerName} waiting for waiting room or game interface...`);
        try {
            await Promise.race([
                expect(waitingRoom).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD }),
                expect(gameInterface).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD })
            ]);
        } catch (error) {
            // Debug: check what's actually on the page
            const url = page.url();
            const bodyText = await page
                .locator('body')
                .textContent()
                .catch(() => 'Could not read page');
            const hasError = await page
                .locator('.error-container')
                .isVisible()
                .catch(() => false);
            console.error(`Failed to find waiting room or game interface for ${playerName}`);
            console.error(`URL: ${url}`);
            console.error(`Has error: ${hasError}`);
            console.error(`Page content preview: ${bodyText.substring(0, 500)}`);
            throw error;
        }

        const inGame = await gameInterface.isVisible().catch(() => false);
        if (inGame) {
            console.log(`${playerName} joined - game already started`);
        } else {
            const inWaitingRoom = await waitingRoom.isVisible().catch(() => false);
            if (inWaitingRoom) {
                console.log(`${playerName} joined waiting room`);
            } else {
                throw new Error(`${playerName} - neither waiting room nor game interface visible after join`);
            }
        }
    }
}

/**
 * Start game from waiting room
 */
export async function startGameFromWaitingRoom(page: Page): Promise<void> {
    console.log('Starting game from waiting room...');

    // First check if we're already in the game (might have auto-started)
    const gameInterface = page.getByTestId('game-interface');
    const alreadyInGame = await gameInterface.isVisible({ timeout: 2000 }).catch(() => false);
    if (alreadyInGame) {
        console.log('Game already started (auto-started or already in progress)');
        return;
    }

    // Verify we're in waiting room
    const waitingRoom = page.getByTestId('waiting-room');
    const inWaitingRoom = await waitingRoom.isVisible({ timeout: 5000 }).catch(() => false);
    if (!inWaitingRoom) {
        // Debug what's on the page
        const url = page.url();
        const bodyText = await page
            .locator('body')
            .textContent()
            .catch(() => 'Could not read page');
        const hasError = await page
            .locator('.error-container')
            .isVisible()
            .catch(() => false);
        console.error('Not in waiting room when trying to start game');
        console.error(`URL: ${url}`);
        console.error(`Has error: ${hasError}`);
        console.error(`Page content preview: ${bodyText.substring(0, 500)}`);
        throw new Error('Cannot start game: not in waiting room');
    }

    const startButton = page.getByTestId('start-game-btn');

    // Wait for button to be visible (may say "Start Anyway" if slots are open)
    await expect(startButton).toBeVisible({ timeout: TIMEOUTS.ELEMENT_LOAD });

    // Click to start
    await startButton.click();

    // Wait for game interface to appear
    await expect(gameInterface).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });

    console.log('Game started successfully');
}

/**
 * Wait for all players' games to load
 */
export async function waitForAllGamesToLoad(pages: Page[]): Promise<void> {
    console.log(`Waiting for ${pages.length} players' games to load...`);

    await Promise.all(
        pages.map(async (page, index) => {
            const gameInterface = page.getByTestId('game-interface');
            await expect(gameInterface).toBeVisible({
                timeout: TIMEOUTS.GAME_LOAD
            });
            console.log(`Player ${index + 1} game loaded`);
        })
    );

    console.log('All players ready');
}

/**
 * Get the current game ID from the URL
 */
export function getGameIdFromUrl(page: Page): string {
    const url = page.url();
    const match = url.match(/\/game\/([a-zA-Z0-9_-]+)/);
    if (!match) {
        throw new Error('Could not extract game ID from URL: ' + url);
    }
    return match[1];
}

/**
 * Start game from waiting room (works for both "all slots filled" and "start anyway" scenarios)
 */
export async function startGameAnywayFromWaitingRoom(page: Page): Promise<void> {
    console.log('Starting game from waiting room (start anyway)...');

    const startButton = page.getByTestId('start-game-btn');

    // Wait for button to be enabled
    await expect(startButton).toBeEnabled({ timeout: TIMEOUTS.ELEMENT_LOAD });

    // Click to start
    await startButton.click();

    // Wait for game interface to appear
    const gameInterface = page.getByTestId('game-interface');
    await expect(gameInterface).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });

    console.log('Game started successfully');
}

/**
 * Wait for waiting room or game interface to appear (whichever comes first)
 */
export async function waitForWaitingRoomOrGameInterface(
    page: Page,
    timeout: number = TIMEOUTS.GAME_LOAD
): Promise<'waiting-room' | 'game-interface'> {
    const waitingRoom = page.getByTestId('waiting-room');
    const gameInterface = page.getByTestId('game-interface');

    // Poll for either element to appear
    const startTime = Date.now();

    while (Date.now() - startTime < timeout) {
        const inWaitingRoom = await waitingRoom.isVisible().catch(() => false);
        const inGame = await gameInterface.isVisible().catch(() => false);

        if (inWaitingRoom) {
            await page.waitForTimeout(200); // Small delay to ensure state is stable
            return 'waiting-room';
        }
        if (inGame) {
            await page.waitForTimeout(200);
            return 'game-interface';
        }

        // Wait before next check
        await page.waitForTimeout(200);
    }

    // Timeout - neither appeared
    throw new Error(`Neither waiting room nor game interface appeared within ${timeout}ms`);
}

/**
 * Wait for the loading screen to disappear
 */
export async function waitForLoadingComplete(page: Page, timeout: number = 10000): Promise<void> {
    const loadingText = page.getByText('Loading galaxy...');
    await loadingText.waitFor({ state: 'hidden', timeout }).catch(() => {
        // Loading might not appear if page loads quickly, that's fine
    });
}

/**
 * Navigate to a game page and wait for it to load
 */
export async function navigateToGame(page: Page, gameId: string): Promise<void> {
    await page.goto(`/game/${gameId}`);
    await waitForLoadingComplete(page);
    await expect(page.locator('[data-testid="game-interface"], [data-testid="waiting-room"]').first()).toBeVisible();
}

/**
 * Skip the instructions modal that appears on first load
 * Uses the close button for quick dismissal
 */
export async function skipInstructionsQuick(page: Page) {
    // First check if we're already past the instructions
    // Check for multiple indicators that we're past instructions
    // Name input appears FIRST (before lobby), so check that first
    const nameInput = page.getByTestId('player-name-input');
    const newGameBtn = page.locator('.new-game-btn');
    const lobbyHeading = page.getByRole('heading', { name: /Galactic Conflict/i });

    // Check name input first (most likely to appear first)
    const alreadyAtNameInput = await nameInput.isVisible({ timeout: 1000 }).catch(() => false);
    const alreadyAtLobby = await newGameBtn.isVisible({ timeout: 1000 }).catch(() => false);
    const alreadyAtLobbyHeading = await lobbyHeading.isVisible({ timeout: 1000 }).catch(() => false);

    if (alreadyAtNameInput || alreadyAtLobby || alreadyAtLobbyHeading) {
        // Already past instructions, nothing to do
        return;
    }

    // Wait for instructions modal to be visible and page to be ready
    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(500); // Small delay for Svelte to render

    const instructionsModal = page.getByTestId('instructions-modal');
    const modalVisible = await instructionsModal.isVisible({ timeout: TIMEOUTS.ELEMENT_LOAD }).catch(() => false);

    if (!modalVisible) {
        // Modal not visible, might already be dismissed
        // Check again for next screen
        const checkLobby = await newGameBtn.isVisible({ timeout: 2000 }).catch(() => false);
        const checkNameInput = await nameInput.isVisible({ timeout: 2000 }).catch(() => false);
        const checkLobbyHeading = await lobbyHeading.isVisible({ timeout: 2000 }).catch(() => false);
        if (checkLobby || checkNameInput || checkLobbyHeading) {
            return;
        }
        // If neither, something is wrong but continue anyway
        return;
    }

    // Wait a bit more to ensure modal is fully interactive
    await page.waitForTimeout(500);

    // Try clicking the close button first
    const closeButton = page.getByTestId('instructions-close-btn');
    const closeButtonVisible = await closeButton.isVisible({ timeout: 2000 }).catch(() => false);

    if (closeButtonVisible) {
        console.log('Clicking instructions close button...');
        // Try clicking with force in case button is covered or not fully interactive
        try {
            await closeButton.click({ force: true });
        } catch (e) {
            // If force click fails, try normal click
            await closeButton.click();
        }
        // Wait longer for Svelte to process the state change
        await page.waitForTimeout(2000);

        // Check if it worked - check name input first (appears before lobby)
        const quickCheck =
            (await nameInput.isVisible({ timeout: 2000 }).catch(() => false)) ||
            (await newGameBtn.isVisible({ timeout: 2000 }).catch(() => false)) ||
            (await lobbyHeading.isVisible({ timeout: 2000 }).catch(() => false));

        if (quickCheck) {
            console.log('Close button click successful - navigated to next screen');
            return; // Success!
        }
        console.log('Close button clicked but next screen not visible yet, trying other methods...');
    }

    // If close button didn't work or wasn't visible, try navigating to last card and clicking "Got it!"
    console.log('Close button not effective, trying "Got it!" button...');

    // First check if "Got it!" button is already visible (we might be on last card)
    const gotItButton = page.getByRole('button', { name: /Got it!/i });
    let isGotItVisible = await gotItButton.isVisible({ timeout: 1000 }).catch(() => false);

    if (!isGotItVisible) {
        // Not on last card, navigate through tutorial cards
        console.log('Not on last card, navigating through tutorial cards...');
        let clickedNext = 0;
        const maxClicks = 10;

        while (clickedNext < maxClicks) {
            isGotItVisible = await gotItButton.isVisible({ timeout: 500 }).catch(() => false);

            if (isGotItVisible) {
                break; // Found it!
            }

            // Try to click next button
            const nextButton = page.locator('button[title="Next"]').first();
            const isNextVisible = await nextButton.isVisible({ timeout: 500 }).catch(() => false);

            if (isNextVisible) {
                await nextButton.click();
                await page.waitForTimeout(300);
                clickedNext++;
            } else {
                // No next button, we're probably on the last card or there's only one card
                console.log('No next button found, might be on last card');
                break;
            }
        }
    }

    // If we found "Got it!" button, click it
    if (isGotItVisible) {
        console.log('Found "Got it!" button, clicking...');
        try {
            await gotItButton.click({ force: true });
        } catch (e) {
            await gotItButton.click();
        }
        await page.waitForTimeout(2000);

        // Check if it worked - check name input first
        const quickCheck =
            (await nameInput.isVisible({ timeout: 2000 }).catch(() => false)) ||
            (await newGameBtn.isVisible({ timeout: 2000 }).catch(() => false)) ||
            (await lobbyHeading.isVisible({ timeout: 2000 }).catch(() => false));

        if (quickCheck) {
            console.log('"Got it!" button click successful - navigated to next screen');
            return; // Success!
        }
        console.log('"Got it!" button clicked but next screen not visible yet...');
    }

    // Try pressing Escape as a fallback
    console.log('Trying Escape key as fallback...');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1000);

    // Quick check after Escape - check name input first
    const escapeCheck =
        (await nameInput.isVisible({ timeout: 1000 }).catch(() => false)) ||
        (await newGameBtn.isVisible({ timeout: 1000 }).catch(() => false)) ||
        (await lobbyHeading.isVisible({ timeout: 1000 }).catch(() => false));

    if (escapeCheck) {
        console.log('Escape key successful - navigated to next screen');
        return; // Success!
    }

    // Poll for the next screen to appear (don't wait for modal to disappear)
    const startTime = Date.now();
    const maxWait = 10000; // Increase timeout to 10 seconds

    while (Date.now() - startTime < maxWait) {
        // Check if we're at the next screen (name input appears first, then lobby)
        // Check name input first as it's the first thing that appears
        const isAtNameInput = await nameInput.isVisible({ timeout: 300 }).catch(() => false);
        const isAtLobby = await newGameBtn.isVisible({ timeout: 300 }).catch(() => false);
        const isAtLobbyHeading = await lobbyHeading.isVisible({ timeout: 300 }).catch(() => false);

        if (isAtNameInput || isAtLobby || isAtLobbyHeading) {
            // We've progressed to the next screen, modal is effectively dismissed
            // Even if modal is still in DOM, we're on the next screen
            console.log('Successfully navigated past instructions modal');
            return;
        }

        // Small delay before next check
        await page.waitForTimeout(300);
    }

    // Final check - if we're at next screen, that's fine even if modal is still in DOM
    // Check name input first (appears before lobby)
    const finalNameInputCheck = await nameInput.isVisible({ timeout: 1000 }).catch(() => false);
    const finalLobbyCheck = await newGameBtn.isVisible({ timeout: 1000 }).catch(() => false);
    const finalLobbyHeadingCheck = await lobbyHeading.isVisible({ timeout: 1000 }).catch(() => false);

    if (!finalNameInputCheck && !finalLobbyCheck && !finalLobbyHeadingCheck) {
        // Not at next screen - this is a real issue
        // Debug: log what's actually on the page
        const bodyText = await page
            .locator('body')
            .textContent()
            .catch(() => 'Could not read page');
        const modalStillVisible = await instructionsModal.isVisible().catch(() => false);
        const url = page.url();

        console.error('Failed to navigate past instructions modal');
        console.error(`Modal still visible: ${modalStillVisible}`);
        console.error(`Current URL: ${url}`);
        console.error(`Page content preview: ${bodyText.substring(0, 500)}`);

        throw new Error(
            `Failed to navigate past instructions modal - neither lobby nor name input appeared after 10 seconds. Modal visible: ${modalStillVisible}, URL: ${url}`
        );
    }

    // We're at the next screen, which is what matters
    // Don't throw error even if modal is still in DOM - we've successfully navigated
    console.log('Successfully navigated past instructions modal (final check passed)');
}

/**
 * Enter player name in the name input component
 */
export async function enterPlayerName(page: Page, name: string) {
    // Wait for name input to be visible
    const nameInput = page.getByTestId('player-name-input');
    await expect(nameInput).toBeVisible({ timeout: TIMEOUTS.ELEMENT_LOAD });

    // Enter name
    await nameInput.fill(name);

    // Click submit button
    const submitButton = page.getByTestId('player-name-submit');
    await submitButton.click();

    // Wait for name input to disappear (should transition to lobby)
    await page.waitForTimeout(1000);
}
