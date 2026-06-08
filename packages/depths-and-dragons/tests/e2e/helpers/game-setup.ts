import type { Page } from '@playwright/test';
import { navigateToGame } from 'e2e-shared/helpers/navigation';
import { expect } from '../fixtures/base-test';
import { playerSetupForName, TIMEOUTS } from '../fixtures/test-data';
import { authCookieHeader, authenticateTestHost } from './auth';

const GAME_PREFIX = 'dnd_game_';

async function setDndPlayerStorage(
    page: Page,
    gameId: string,
    slotIndex: number,
    playerName: string,
    claimId?: string
): Promise<void> {
    await page.evaluate(
        ({ key, slotIndex, playerName, claimId }) => {
            const payload: Record<string, unknown> = {
                playerId: String(slotIndex),
                playerSlotIndex: slotIndex,
                playerName
            };
            if (claimId) {
                payload.claimId = claimId;
            }
            localStorage.setItem(key, JSON.stringify(payload));
        },
        {
            key: `${GAME_PREFIX}${gameId}`,
            slotIndex,
            playerName,
            claimId
        }
    );
}

export async function createDepthsGame(
    page: Page,
    playerName: string,
    options?: { maxPlayers?: number; withOpenSlot?: boolean }
): Promise<{ gameId: string; authCookie: string }> {
    const authCookie = await authenticateTestHost(page);
    const maxPlayers = options?.maxPlayers ?? (options?.withOpenSlot ? 2 : 1);

    const response = await page.request.post('/api/game/new', {
        data: {
            playerName,
            maxPlayers,
            playerSetup: playerSetupForName(playerName)
        },
        headers: authCookieHeader(authCookie),
        timeout: 30000
    });

    const json = (await response.json()) as {
        gameId?: string;
        player?: { slotIndex: number; name: string };
        claimId?: string;
        error?: string;
    };

    if (!response.ok() || !json.gameId || !json.player) {
        throw new Error(`Depths game creation failed: ${JSON.stringify(json)}`);
    }

    await page.goto('/');
    await setDndPlayerStorage(page, json.gameId, json.player.slotIndex, json.player.name, json.claimId);

    return { gameId: json.gameId, authCookie };
}

export async function joinDepthsGame(page: Page, gameId: string, playerName: string): Promise<void> {
    await page.goto('/');

    const joinRes = await page.request.post(`/api/game/${gameId}/join`, {
        data: {
            playerName,
            playerSetup: playerSetupForName(playerName)
        },
        timeout: 30000
    });

    const joinJson = (await joinRes.json()) as {
        player?: { slotIndex: number; name: string };
        claimId?: string;
        started?: boolean;
        error?: string;
    };

    if (!joinRes.ok() || !joinJson.player) {
        throw new Error(`Depths join failed: ${JSON.stringify(joinJson)}`);
    }

    await setDndPlayerStorage(
        page,
        gameId,
        joinJson.player.slotIndex,
        joinJson.player.name,
        joinJson.claimId
    );

    await navigateToGame(page, gameId);

    if (joinJson.started) {
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
    }
}

export async function waitForSessionReady(page: Page): Promise<void> {
    await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: 120000 });
    await expect(page.getByTestId('chat-panel')).toBeVisible({ timeout: 120000 });
}

export async function sendChatMessage(page: Page, text: string): Promise<void> {
    const panel = page.getByTestId('chat-panel');
    const input = panel.getByTestId('chat-input');
    await expect(input).toBeEnabled({ timeout: 120000 });
    await input.fill(text);
    await panel.getByTestId('chat-send-btn').click();
    await expect(panel.getByRole('log')).toContainText(text, { timeout: 120000 });
}

export { navigateToGame };
