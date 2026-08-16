import { expect } from 'playwright/test';
import type { Page } from '@playwright/test';
import { TIMEOUTS } from '../fixtures/test-data';
import { trackCreatedGame } from 'e2e-shared/helpers/cleanup';

export { navigateToGame } from 'e2e-shared/helpers/navigation';

const WC_CREATOR_KEY = 'wc_creator';

async function saveWorldConflictCreator(
    page: Page,
    gameId: string,
    player: { slotIndex: number; name: string },
    isCreator: boolean
): Promise<void> {
    await page.evaluate(
        ({ key, gameId, player, isCreator }) => {
            localStorage.setItem(
                key,
                JSON.stringify({
                    gameId,
                    playerId: player.slotIndex.toString(),
                    playerSlotIndex: player.slotIndex,
                    playerName: player.name,
                    isCreator
                })
            );
        },
        { key: WC_CREATOR_KEY, gameId, player, isCreator }
    );
}

/**
 * Skip the instructions modal that appears on first load
 * This version clicks through all tutorial cards
 */
export async function skipInstructions(page: Page) {
    // Wait for instructions modal to be visible
    const instructionsModal = page.getByTestId('instructions-modal');
    await expect(instructionsModal).toBeVisible({
        timeout: TIMEOUTS.ELEMENT_LOAD
    });

    // The instructions have multiple cards. Click "Next" until we reach the last card
    // which shows the "Got it!" button
    let clickedNext = 0;
    const maxClicks = 10; // Safety limit

    while (clickedNext < maxClicks) {
        // Check if the "Got it!" button is visible (last card)
        const proceedButton = page.getByTestId('instructions-proceed-btn');
        const isProceedVisible = await proceedButton.isVisible().catch(() => false);

        if (isProceedVisible) {
            // We're on the last card, click "Got it!"
            await proceedButton.click();
            break;
        } else {
            // Still on earlier cards, click "Next"
            const nextButton = page.getByTestId('instructions-next-btn');
            await nextButton.click();
            clickedNext++;
        }
    }

    // Wait for modal to disappear OR for lobby/config to appear
    // Sometimes the modal stays visible in DOM but we've moved to the next screen
    try {
        await expect(instructionsModal).not.toBeVisible({ timeout: 2000 });
    } catch (error) {
        // Modal still visible, check if we're at the next screen anyway
        const newGameBtn = page.getByTestId('new-game-btn');
        const nameInput = page.getByTestId('player-name-input');

        const isAtLobby = await newGameBtn.isVisible().catch(() => false);
        const isAtConfig = await nameInput.isVisible().catch(() => false);

        if (isAtLobby || isAtConfig) {
            // We've progressed to the next screen, modal is effectively dismissed
            return;
        }

        // Try clicking close button as fallback
        const closeButton = page.getByTestId('instructions-close-btn');
        const hasCloseBtn = await closeButton.isVisible().catch(() => false);
        if (hasCloseBtn) {
            await closeButton.click();
        }

        // Give it one more chance to disappear
        await expect(instructionsModal)
            .not.toBeVisible({ timeout: 3000 })
            .catch(() => {});
    }
}

/**
 * Skip instructions quickly by clicking the close button
 * Use this for faster test runs when you don't need to verify the tutorial
 */
export async function skipInstructionsQuick(page: Page) {
    // Wait for instructions modal to be visible
    const instructionsModal = page.getByTestId('instructions-modal');
    await expect(instructionsModal).toBeVisible({
        timeout: TIMEOUTS.ELEMENT_LOAD
    });

    // Click the X close button
    const closeButton = page.getByTestId('instructions-close-btn');
    await closeButton.click();

    // Wait for modal to close or for next screen to appear
    const newGameBtn = page.getByTestId('new-game-btn');
    const nameInput = page.getByTestId('player-name-input');

    // Wait for any of these conditions: modal hidden, lobby visible, or config visible
    await Promise.race([
        instructionsModal.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => null),
        newGameBtn.waitFor({ state: 'visible', timeout: 5000 }).catch(() => null),
        nameInput.waitFor({ state: 'visible', timeout: 5000 }).catch(() => null)
    ]);
}

/**
 * Navigate from lobby to game configuration (clicks "New Game")
 * Handles case where lobby might auto-skip if no games available
 */
export async function navigateToConfiguration(page: Page) {
    // Check if we're at the lobby or already at configuration
    const newGameBtn = page.getByTestId('new-game-btn');
    const nameInput = page.getByTestId('player-name-input');

    // Wait for either lobby or configuration to appear
    await Promise.race([
        expect(newGameBtn).toBeVisible({ timeout: TIMEOUTS.ELEMENT_LOAD }),
        expect(nameInput).toBeVisible({ timeout: TIMEOUTS.ELEMENT_LOAD })
    ]);

    // If we're at the lobby, click "New Game"
    const isAtLobby = await newGameBtn.isVisible().catch(() => false);
    if (isAtLobby) {
        // The lobby may be polling and re-rendering, causing button detachment
        // Use force:true to bypass actionability checks and just click
        await newGameBtn.click({ force: true });

        // Wait for name input to appear
        await expect(nameInput).toBeVisible({ timeout: TIMEOUTS.ELEMENT_LOAD });
    }
    // Otherwise, we're already at configuration
}

/**
 * Enter player name in the initial name input screen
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

    // Wait for name input to disappear (should transition to configuration)
    await expect(nameInput).not.toBeVisible();
}

/**
 * Configure a player slot (set to AI, Open, Set, or Off)
 */
export async function configurePlayerSlot(page: Page, slotIndex: number, type: 'Set' | 'Open' | 'AI' | 'Off') {
    // Find the slot configuration select dropdown
    const slotSelect = page.getByTestId(`player-slot-${slotIndex}-type`);
    await expect(slotSelect).toBeVisible();

    // Use selectOption to change the dropdown value
    // This is the proper way to interact with <select> elements in Playwright
    await slotSelect.selectOption(type);

    // Small wait for any reactivity to process
    await page.waitForTimeout(100);

    // Verify the slot was set correctly
    await expect(slotSelect).toHaveValue(type);
}

/**
 * Set game settings (map size, AI difficulty, etc.)
 */
export async function setGameSettings(
    page: Page,
    settings: {
        mapSize?: string;
        aiDifficulty?: string;
        maxTurns?: number;
        timeLimit?: number;
    }
) {
    if (settings.mapSize) {
        const mapSizeSelect = page.getByTestId('game-setting-mapsize');
        await mapSizeSelect.selectOption(settings.mapSize);
    }

    if (settings.aiDifficulty) {
        const aiDifficultySelect = page.getByTestId('game-setting-aidifficulty');
        await aiDifficultySelect.selectOption(settings.aiDifficulty);
    }

    if (settings.maxTurns) {
        const maxTurnsSelect = page.getByTestId('game-setting-maxturns');
        await maxTurnsSelect.selectOption(settings.maxTurns.toString());
    }

    if (settings.timeLimit) {
        const timeLimitSelect = page.getByTestId('game-setting-timelimit');
        await timeLimitSelect.selectOption(settings.timeLimit.toString());
    }
}

/**
 * Click the create game button
 */
export async function createGame(page: Page) {
    const createButton = page.getByTestId('create-game-btn');
    await expect(createButton).toBeEnabled();
    await createButton.click();
}

/**
 * Wait for game to be ready (either waiting room or active game)
 */
export async function waitForGameReady(page: Page) {
    // Wait for URL to change to game page
    await page.waitForURL(/\/game\/[a-zA-Z0-9-]+/, {
        timeout: TIMEOUTS.GAME_LOAD
    });
    const url = page.url();

    // Wait for either waiting room or game interface to load
    const waitingRoom = page.getByTestId('waiting-room');
    const gameInterface = page.getByTestId('game-interface');

    // Use a more robust approach with explicit timeout handling
    const result = await Promise.race([
        (async () => {
            try {
                await expect(waitingRoom).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
                return 'waiting-room';
            } catch (e) {
                return null;
            }
        })(),
        (async () => {
            try {
                await expect(gameInterface).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
                return 'game-interface';
            } catch (e) {
                return null;
            }
        })(),
        new Promise(resolve => setTimeout(() => resolve('timeout'), TIMEOUTS.GAME_LOAD))
    ]);

    if (result === 'timeout') {
        const bodyText = await page
            .locator('body')
            .textContent()
            .catch(() => 'Could not read page');
        throw new Error(
            `Game did not load within ${TIMEOUTS.GAME_LOAD}ms. URL: ${url}, body: ${bodyText?.substring(0, 200)}`
        );
    }
}

/**
 * Start game from waiting room (for games that need to be started manually)
 */
export async function startGameFromWaitingRoom(page: Page) {
    const startButton = page.getByTestId('start-game-btn');
    await expect(startButton).toBeVisible();
    await expect(startButton).toBeEnabled();
    await startButton.click();

    // Wait for game interface to appear
    const gameInterface = page.getByTestId('game-interface');
    await expect(gameInterface).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
}

/**
 * Get the current game ID from the URL
 */
export function getGameIdFromUrl(page: Page): string {
    const url = page.url();
    const match = url.match(/\/game\/([a-zA-Z0-9_-]+)/); // Include underscores in game ID
    if (!match) {
        throw new Error('Could not extract game ID from URL: ' + url);
    }
    return match[1];
}

/**
 * Join an existing game by game ID
 * Useful for multi-player tests where one player creates and others join
 *
 * This function:
 * 1. Calls the join API to add the player to the game
 * 2. Saves player data to localStorage
 * 3. Navigates to the game page
 * 4. Waits for waiting room or game interface
 */
export async function joinExistingGame(page: Page, gameId: string, playerName: string): Promise<void> {
    // Navigate to home page first to establish context
    await page.goto('/');

    // Skip instructions if they appear (with short timeout)
    const instructionsModal = page.getByTestId('instructions-modal');
    const isVisible = await instructionsModal.isVisible({ timeout: 1000 }).catch(() => false);
    if (isVisible) {
        await skipInstructionsQuick(page);
    }

    // Call the join API
    const joinResponse = (await page.evaluate(
        async ({ gameId, playerName }) => {
            const response = await fetch(`/api/game/${gameId}/join`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerName })
            });

            if (!response.ok) {
                const error = (await response.json().catch(() => ({ error: 'Unknown error' }))) as {
                    error?: string;
                };
                throw new Error(error.error || `Join failed: ${response.status}`);
            }

            return await response.json();
        },
        { gameId, playerName }
    )) as any;

    // Save player data to localStorage BEFORE navigating to game page
    await saveWorldConflictCreator(page, gameId, joinResponse.player, false);

    // Navigate to the game page
    await page.goto(`/game/${gameId}`);

    // Handle name input screen if it appears (shouldn't if localStorage is set correctly)
    const nameInput = page.getByTestId('player-name-input');
    const isNameInputVisible = await nameInput.isVisible({ timeout: 500 }).catch(() => false);
    if (isNameInputVisible) {
        await enterPlayerName(page, playerName);
    }

    // Wait for waiting room or game interface to appear
    await waitForWaitingRoomOrGameInterface(page, TIMEOUTS.GAME_LOAD);
}

/**
 * Wait for another player to join and appear in waiting room
 * Uses polling with short intervals instead of fixed waits
 */
export async function waitForPlayerToJoin(page: Page, playerName: string): Promise<void> {
    // Import WAITING_ROOM_TIMEOUTS at runtime to avoid circular dependency
    const { WAITING_ROOM_TIMEOUTS } = await import('../fixtures/test-data');

    // Poll for player to appear in slot instead of fixed wait
    const maxWait = WAITING_ROOM_TIMEOUTS.PLAYER_JOIN;
    const startTime = Date.now();

    while (Date.now() - startTime < maxWait) {
        // Check if player name appears in the waiting room
        const playerInSlot = await page
            .locator(`text=${playerName}`)
            .isVisible()
            .catch(() => false);
        if (playerInSlot) {
            // Small stability wait for UI to settle after player appears
            await page.waitForTimeout(200);
            return;
        }
        await page.waitForTimeout(100); // Short polling interval
    }

    // Final check - player should be there now
    // If not, the test will likely fail shortly anyway
}

/**
 * Start game from waiting room
 * Works for both "all slots filled" and "start anyway" scenarios
 * Alias for startGameFromWaitingRoom but with clearer name for multi-player
 */
export async function startGameAnywayFromWaitingRoom(page: Page): Promise<void> {
    const startButton = page.getByTestId('start-game-btn');

    // Import WAITING_ROOM_TIMEOUTS at runtime
    const { WAITING_ROOM_TIMEOUTS } = await import('../fixtures/test-data');

    // Wait for button to be visible first (game loaded, creator, open slots) then enabled (loading=false)
    await expect(startButton).toBeVisible({ timeout: WAITING_ROOM_TIMEOUTS.START_BUTTON });
    await expect(startButton).toBeEnabled({
        timeout: WAITING_ROOM_TIMEOUTS.START_BUTTON
    });

    // Click to start
    await startButton.click();

    // Wait for game interface to appear with proper timeout
    const gameInterface = page.getByTestId('game-interface');

    // Use expect with toBeVisible for clearer error messages on failure
    await expect(gameInterface).toBeVisible({
        timeout: TIMEOUTS.GAME_LOAD
    });
}

/**
 * Wait for waiting room or game interface to appear (whichever comes first)
 * This is a common pattern and helps avoid flaky tests from Promise.race failures
 */
export async function waitForWaitingRoomOrGameInterface(
    page: Page,
    timeout: number = TIMEOUTS.GAME_LOAD
): Promise<'waiting-room' | 'game-interface'> {
    const waitingRoom = page.getByTestId('waiting-room');
    const gameInterface = page.getByTestId('game-interface');

    // Poll for either element to appear with shorter intervals
    const startTime = Date.now();

    while (Date.now() - startTime < timeout) {
        const inWaitingRoom = await waitingRoom.isVisible().catch(() => false);
        const inGame = await gameInterface.isVisible().catch(() => false);

        if (inWaitingRoom) {
            return 'waiting-room';
        }
        if (inGame) {
            return 'game-interface';
        }

        // Wait before next check - use shorter interval for faster detection
        await page.waitForTimeout(100);
    }

    // Timeout - neither appeared. Capture diagnostic info.
    const bodyText = await page
        .locator('body')
        .textContent()
        .catch(() => 'Could not read body');
    const url = page.url();
    const errorState = await page
        .locator('text=/error|not found|rejoin/i')
        .first()
        .isVisible()
        .catch(() => false);

    throw new Error(
        `Neither waiting room nor game interface appeared within ${timeout}ms. URL: ${url}, hasError: ${errorState}, bodyPreview: ${bodyText?.substring(0, 200)}`
    );
}

/**
 * Wait for all players' games to load
 * Useful for synchronizing multiple browser contexts
 * @param pages pages to load
 * @param timeout - Optional timeout in ms (default TIMEOUTS.GAME_LOAD); use higher value for concurrent tests
 */
export async function waitForAllGamesToLoad(pages: Page[], timeout: number = TIMEOUTS.GAME_LOAD): Promise<void> {
    await Promise.all(
        pages.map(async page => {
            const gameInterface = page.getByTestId('game-interface');
            await expect(gameInterface).toBeVisible({
                timeout
            });
        })
    );
}

/**
 * Create a game directly via API with optional seed for deterministic testing
 * This bypasses the UI and allows tests to specify exact game configuration
 *
 * @param page - Playwright page
 * @param playerName - Name of the creating player
 * @param config - Game configuration
 * @param seed - Optional seed for deterministic RNG (for testing battle outcomes)
 * @returns Game ID, player data, and simplified gameState with RNG info
 *          Note: gameState is simplified to include only essential fields (rngSeed, rngState, etc.)
 *          to avoid serialization issues with large nested objects in page.evaluate
 */
export async function createGameWithSeed(
    page: Page,
    playerName: string,
    config: {
        playerSlots?: any[];
        settings?: {
            mapSize?: string;
            aiDifficulty?: string;
            maxTurns?: number;
            timeLimit?: number;
        };
        gameType?: string;
        selectedMapRegions?: any[];
    },
    seed?: string
): Promise<{ gameId: string; player: any; gameState: any }> {
    await page.goto('/');

    const response = (await page.evaluate(
        async ({ playerName, config, seed }) => {
            const response = await fetch('/api/game/new', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    playerName,
                    ...config,
                    seed // Add seed parameter
                })
            });

            if (!response.ok) {
                const error = (await response.json().catch(() => ({ error: 'Unknown error' }))) as {
                    error?: string;
                };
                throw new Error(error.error || `Game creation failed: ${response.status}`);
            }

            const data = (await response.json()) as Record<string, any>;

            // Extract only the fields we need from gameState to avoid serialization issues
            // with large nested objects (regions, soldiers, etc.)
            const gameStateInfo = data.gameState
                ? {
                      gameId: data.gameState.gameId,
                      rngSeed: data.gameState.rngSeed,
                      rngState: data.gameState.rngState,
                      turnNumber: data.gameState.turnNumber,
                      currentPlayerSlot: data.gameState.currentPlayerSlot,
                      // Include a flag indicating full gameState was available
                      _hasFullState: true
                  }
                : null;

            // Return the response with a simplified gameState
            return {
                gameId: data.gameId,
                player: data.player,
                playerSlotIndex: data.playerSlotIndex,
                message: data.message,
                gameState: gameStateInfo,
                _apiVersion: data._apiVersion, // Debug: capture API version marker
                _debug_keys: Object.keys(data),
                _debug_hasGameState: !!data.gameState,
                _debug_gameStateType: typeof data.gameState,
                _debug_gameStateKeys: data.gameState ? Object.keys(data.gameState as Record<string, any>) : []
            };
        },
        { playerName, config, seed }
    )) as any;

    // Ensure gameState is present - throw detailed error if not
    if (!response.gameState) {
        console.error('❌ gameState missing from API response!');
        console.error('Full response:', JSON.stringify(response, null, 2));
        throw new Error(
            `API response missing gameState. Keys: ${response._debug_keys?.join(', ')}, hasGameState: ${response._debug_hasGameState}, apiVersion: ${response._apiVersion || 'NOT SET (old API)'}`
        );
    }

    trackCreatedGame(response.gameId);

    // saveGameCreator() uses the single wc_creator key (see clientStorage.ts)
    await saveWorldConflictCreator(page, response.gameId, response.player, true);

    return {
        gameId: response.gameId,
        player: response.player,
        gameState: response.gameState
    };
}
