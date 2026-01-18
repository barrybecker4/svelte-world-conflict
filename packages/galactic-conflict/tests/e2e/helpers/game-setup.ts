import { expect } from '../fixtures/base-test';
import type { Page } from '@playwright/test';
import { TIMEOUTS } from '../fixtures/test-data';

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

    const response = (await page.evaluate(
        async ({ playerName, config, apiSettings }) => {
            const response = await fetch('/api/game/new', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    playerName,
                    playerSlots: config.playerSlots,
                    settings: apiSettings,
                    gameType: config.gameType
                })
            });

            if (!response.ok) {
                const error = (await response.json().catch(() => ({ error: 'Unknown error' }))) as {
                    error?: string;
                };
                throw new Error(error.error || `Game creation failed: ${response.status}`);
            }

            return await response.json();
        },
        { playerName, config, apiSettings }
    )) as any;

    console.log(`Game created: ${response.gameId}, status: ${response.status}`);

    // Save player data to localStorage
    // NOTE: The key must be 'gc_game_' prefix to match Galactic Conflict's clientStorage.ts
    await page.evaluate(
        ({ gameId, player }) => {
            localStorage.setItem(
                `gc_game_${gameId}`,
                JSON.stringify({
                    playerId: player.slotIndex.toString(),
                    playerSlotIndex: player.slotIndex,
                    playerName: player.name,
                    isCreator: true
                })
            );
        },
        { gameId: response.gameId, player: response.player }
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

    console.log(`${playerName} joined, slot: ${joinResponse.player.slotIndex}`);

    // Save player data to localStorage
    await page.evaluate(
        ({ gameId, player }) => {
            localStorage.setItem(
                `gc_game_${gameId}`,
                JSON.stringify({
                    playerId: player.slotIndex.toString(),
                    playerSlotIndex: player.slotIndex,
                    playerName: player.name,
                    isCreator: false
                })
            );
        },
        { gameId, player: joinResponse.player }
    );

    // Navigate to the game page
    await page.goto(`/game/${gameId}`);

    // Wait for page to settle
    await page.waitForTimeout(1000);

    // Wait for waiting room or game interface to appear
    const waitingRoom = page.getByTestId('waiting-room');
    const gameInterface = page.getByTestId('game-interface');

    await Promise.race([
        expect(waitingRoom).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD }),
        expect(gameInterface).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD })
    ]);

    const inGame = await gameInterface.isVisible().catch(() => false);
    if (inGame) {
        console.log(`${playerName} joined - game already started`);
    } else {
        console.log(`${playerName} joined waiting room`);
    }
}

/**
 * Start game from waiting room
 */
export async function startGameFromWaitingRoom(page: Page): Promise<void> {
    console.log('Starting game from waiting room...');

    const startButton = page.getByTestId('start-game-btn');

    // Wait for button to be visible (may say "Start Anyway" if slots are open)
    await expect(startButton).toBeVisible({ timeout: TIMEOUTS.ELEMENT_LOAD });

    // Click to start
    await startButton.click();

    // Wait for game interface to appear
    const gameInterface = page.getByTestId('game-interface');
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
