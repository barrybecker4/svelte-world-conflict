import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { TIMEOUTS } from '../constants/test-players.js';

export async function waitForPlayRoute(page: Page): Promise<void> {
    await page.waitForURL(/\/(game|play)\/.+/, { timeout: TIMEOUTS.GAME_LOAD });
}

export async function gameIdFromCurrentRoom(page: Page): Promise<string> {
    const url = page.url();
    const play = url.match(/\/play\/([^/?#]+)/);
    if (play) {
        const gameId = await page.evaluate(key => {
            return (
                globalThis as { sessionStorage?: { getItem(name: string): string | null } }
            ).sessionStorage?.getItem(`shared-ui:play:${key}`);
        }, play[1]);
        if (gameId) return gameId;
    }
    const game = url.match(/\/game\/([^/?#]+)/);
    if (game) return game[1];
    throw new Error('Could not resolve game ID from URL: ' + url);
}

export async function navigateToGame(page: Page, gameId: string): Promise<void> {
    await page.goto(`/game/${gameId}`);
    await expect(
        page.locator('[data-testid="game-interface"], [data-testid="game-play"], [data-testid="waiting-room"]').first()
    ).toBeVisible({
        timeout: TIMEOUTS.GAME_LOAD
    });
}

export async function waitForWaitingRoomOrGameInterface(
    page: Page,
    timeout: number = TIMEOUTS.GAME_LOAD
): Promise<'waiting-room' | 'game-interface'> {
    const waitingRoom = page.getByTestId('waiting-room');
    const gameInterface = page.getByTestId('game-interface');
    const gamePlay = page.getByTestId('game-play');
    const startTime = Date.now();

    while (Date.now() - startTime < timeout) {
        if (await waitingRoom.isVisible().catch(() => false)) {
            return 'waiting-room';
        }
        if (await gameInterface.isVisible().catch(() => false)) {
            return 'game-interface';
        }
        if (await gamePlay.isVisible().catch(() => false)) {
            return 'game-interface';
        }
        await page.waitForTimeout(200);
    }

    throw new Error(`Neither waiting room nor game interface appeared within ${timeout}ms`);
}

export async function startGameFromWaitingRoom(page: Page): Promise<void> {
    const gameInterface = page.getByTestId('game-interface');
    if (await gameInterface.isVisible({ timeout: 2000 }).catch(() => false)) {
        return;
    }

    const startButton = page.getByTestId('start-game-btn');
    await expect(startButton).toBeVisible({ timeout: TIMEOUTS.ELEMENT_LOAD });
    await startButton.click();
    await confirmStartAnywayIfAsked(page);
    await expect(gameInterface).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
}

/** Some games confirm Start Anyway in a dialog before filling open seats. */
export async function confirmStartAnywayIfAsked(page: Page): Promise<void> {
    const confirm = page
        .getByRole('dialog')
        .getByRole('button', { name: /Start Anyway|Start with AIs for empty seats|Start now with current players/ });
    if (await confirm.isVisible({ timeout: 1000 }).catch(() => false)) {
        await confirm.click();
    }
}

export async function waitForAllGamesToLoad(pages: Page[]): Promise<void> {
    await Promise.all(
        pages.map(async page => {
            await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
        })
    );
}

export function getGameIdFromUrl(page: Page): string {
    const match = page.url().match(/\/(?:game|play)\/([a-zA-Z0-9_-]+)/);
    if (!match) {
        throw new Error('Could not extract game ID from URL: ' + page.url());
    }
    return match[1];
}
