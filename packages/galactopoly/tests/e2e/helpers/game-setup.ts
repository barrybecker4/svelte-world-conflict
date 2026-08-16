import { expect } from 'playwright/test';
import type { Page } from '@playwright/test';
import { TIMEOUTS } from '../fixtures/test-data';
import { trackCreatedGame } from 'e2e-shared/helpers/cleanup';

const CREATOR_STORAGE_KEY = 'galactopoly_creator';

type JoinApiResponse = {
    success?: boolean;
    player?: { slotIndex: number; name: string };
    error?: string;
};

export type GalactopolySettings = {
    planetsCostMultiple?: number;
    fixedLotteryPayout?: number;
    lotteryIncludesFees?: boolean;
    hyperwarpPassingAmount?: number;
    randomPropertyDistribution?: boolean;
    randomTurnOrder?: boolean;
};

export async function createGameWithSeed(
    page: Page,
    playerName: string,
    config: {
        playerSlots: Array<{
            type: 'Set' | 'Open' | 'AI' | 'Disabled';
            name?: string;
            slotIndex: number;
            difficulty?: 'easy' | 'medium' | 'hard';
        }>;
        settings?: GalactopolySettings;
    }
): Promise<{ gameId: string; player: { slotIndex: number; name: string }; message?: string }> {
    await page.goto('/');

    const apiSettings: GalactopolySettings = {
        planetsCostMultiple: 1.0,
        fixedLotteryPayout: 500,
        lotteryIncludesFees: false,
        hyperwarpPassingAmount: 200,
        randomPropertyDistribution: false,
        randomTurnOrder: true,
        ...config.settings
    };

    const response = (await page.request
        .post('/api/game/new', {
            data: {
                playerName,
                playerSlots: config.playerSlots,
                settings: apiSettings
            },
            timeout: 10000
        })
        .then(r => r.json())) as {
        gameId?: string;
        player?: { slotIndex: number; name: string };
        error?: string;
        message?: string;
    };

    if (!response.gameId || !response.player) {
        throw new Error(`Game creation failed: ${JSON.stringify(response)}`);
    }

    trackCreatedGame(response.gameId);

    await page.evaluate(
        ({ storageKey, gameId, player, pName }) => {
            localStorage.setItem(
                storageKey,
                JSON.stringify({
                    gameId,
                    playerId: player.slotIndex.toString(),
                    playerSlotIndex: player.slotIndex,
                    playerName: pName,
                    isCreator: true
                })
            );
        },
        { storageKey: CREATOR_STORAGE_KEY, gameId: response.gameId, player: response.player, pName: playerName }
    );

    return {
        gameId: response.gameId,
        player: response.player,
        message: response.message
    };
}

export async function joinExistingGame(page: Page, gameId: string, playerName: string): Promise<void> {
    await page.goto('/');

    let joinResponse: JoinApiResponse | undefined;
    let lastError: Error | null = null;

    for (const slotIndex of [1, 2, 3, 0, 4, 5]) {
        try {
            const res = await page.request.post(`/api/game/${gameId}/join`, {
                data: { playerName, slotIndex },
                timeout: 10000
            });
            const json = (await res.json()) as JoinApiResponse & { error?: string };
            if (!res.ok()) {
                const message = json.error || `Join failed: ${res.status()}`;
                if (message.includes('not accepting') || message.includes('PENDING')) {
                    throw new Error(`Cannot join game: ${message}`);
                }
                if (
                    message.includes('Slot is not available') ||
                    message.includes('already taken') ||
                    message.includes('Slot not found')
                ) {
                    lastError = new Error(message);
                    continue;
                }
                throw new Error(message);
            }
            joinResponse = json;
            break;
        } catch (err) {
            lastError = err instanceof Error ? err : new Error(String(err));
            if (lastError.message.startsWith('Cannot join game:')) {
                throw lastError;
            }
            if (
                lastError.message.includes('Slot is not available') ||
                lastError.message.includes('already taken') ||
                lastError.message.includes('Slot not found')
            ) {
                continue;
            }
            throw lastError;
        }
    }

    if (!joinResponse?.player) {
        throw lastError || new Error('Failed to join any available slot');
    }

    await page.evaluate(
        ({ storageKey, gameId, player, pName }) => {
            localStorage.setItem(
                storageKey,
                JSON.stringify({
                    gameId,
                    playerId: player.slotIndex.toString(),
                    playerSlotIndex: player.slotIndex,
                    playerName: pName,
                    isCreator: false
                })
            );
        },
        { storageKey: CREATOR_STORAGE_KEY, gameId, player: joinResponse.player, pName: playerName }
    );

    await navigateToGame(page, gameId);

    const waitingRoom = page.getByTestId('waiting-room');
    const gameInterface = page.getByTestId('game-interface');

    await Promise.race([
        expect(waitingRoom).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD }),
        expect(gameInterface).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD })
    ]).catch(error => {
        const bodyText = page
            .locator('body')
            .textContent()
            .catch(() => '');
        console.error(
            `Join: neither waiting room nor game interface. URL: ${page.url()}, body: ${String(bodyText).slice(0, 300)}`
        );
        throw error;
    });
}

export async function syncPageToActiveGame(page: Page): Promise<void> {
    const gameInterface = page.getByTestId('game-interface');
    if (await gameInterface.isVisible({ timeout: 3000 }).catch(() => false)) {
        return;
    }

    const waitingRoom = page.getByTestId('waiting-room');
    if (await waitingRoom.isVisible({ timeout: 2000 }).catch(() => false)) {
        const startButton = page.getByTestId('start-game-btn');
        if (await startButton.isVisible({ timeout: 2000 }).catch(() => false)) {
            await startButton.click();
            if (await gameInterface.isVisible({ timeout: 3000 }).catch(() => false)) {
                return;
            }
        }
        // Last player join auto-started on the server; reload if WebSocket transition lagged.
        await page.reload();
    }

    await expect(gameInterface).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
}

export async function startGameFromWaitingRoom(page: Page): Promise<void> {
    const gameInterface = page.getByTestId('game-interface');
    if (await gameInterface.isVisible({ timeout: 2000 }).catch(() => false)) {
        return;
    }

    const waitingRoom = page.getByTestId('waiting-room');
    if (await waitingRoom.isVisible({ timeout: 5000 }).catch(() => false)) {
        const startButton = page.getByTestId('start-game-btn');
        await expect(startButton).toBeVisible({ timeout: TIMEOUTS.ELEMENT_LOAD });
        await startButton.click();
        await expect(gameInterface).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
        return;
    }

    // Game may have auto-started when the last player joined (e.g. 2 humans + 2 AI).
    // Wait for game-interface to appear instead of failing on missing waiting room.
    await expect(gameInterface).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
}

export async function navigateToGame(page: Page, gameId: string): Promise<void> {
    await page.goto(`/game/${gameId}`);
    await expect(page.locator('[data-testid="game-interface"], [data-testid="waiting-room"]').first()).toBeVisible({
        timeout: TIMEOUTS.GAME_LOAD
    });
}

export async function waitForAllGamesToLoad(pages: Page[]): Promise<void> {
    await Promise.all(
        pages.map(async page => {
            const gameInterface = page.getByTestId('game-interface');
            await expect(gameInterface).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
        })
    );
}

export function getGameIdFromUrl(page: Page): string {
    const match = page.url().match(/\/game\/([a-zA-Z0-9_-]+)/);
    if (!match) throw new Error('Could not extract game ID from URL: ' + page.url());
    return match[1];
}

export async function startGameAnywayFromWaitingRoom(page: Page): Promise<void> {
    const startButton = page.getByTestId('start-game-btn');
    await expect(startButton).toBeEnabled({ timeout: TIMEOUTS.ELEMENT_LOAD });
    await startButton.click();
    const gameInterface = page.getByTestId('game-interface');
    await expect(gameInterface).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
}

export async function waitForWaitingRoomOrGameInterface(
    page: Page,
    timeout: number = TIMEOUTS.GAME_LOAD
): Promise<'waiting-room' | 'game-interface'> {
    const waitingRoom = page.getByTestId('waiting-room');
    const gameInterface = page.getByTestId('game-interface');
    const start = Date.now();
    while (Date.now() - start < timeout) {
        if (await waitingRoom.isVisible().catch(() => false)) return 'waiting-room';
        if (await gameInterface.isVisible().catch(() => false)) return 'game-interface';
        await page.waitForTimeout(200);
    }
    throw new Error(`Neither waiting room nor game interface appeared within ${timeout}ms`);
}
