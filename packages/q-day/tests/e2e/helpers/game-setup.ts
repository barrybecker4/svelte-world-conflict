import type { Page } from '@playwright/test';
import { navigateToGame } from 'e2e-shared/helpers/navigation';
import { expect } from 'playwright/test';
import { TIMEOUTS } from '../fixtures/test-data';

const GAME_PREFIX = 'qd_game_';

async function setQDayPlayerStorage(page: Page, gameId: string, slotIndex: number, playerName: string): Promise<void> {
    await page.evaluate(
        ({ key, slotIndex, playerName }) => {
            localStorage.setItem(
                key,
                JSON.stringify({
                    playerId: String(slotIndex),
                    playerSlotIndex: slotIndex,
                    playerName
                })
            );
        },
        {
            key: `${GAME_PREFIX}${gameId}`,
            slotIndex,
            playerName
        }
    );
}

export async function createQDayGame(
    page: Page,
    hostName: string,
    opts?: { maxPlayers?: number }
): Promise<{ gameId: string; playerSlotIndex: number; playerName: string }> {
    const response = await page.request.post('/api/game/new', {
        data: { playerName: hostName, maxPlayers: opts?.maxPlayers },
        timeout: 10000
    });

    const json = (await response.json()) as {
        gameId?: string;
        playerSlotIndex?: number;
        player?: { slotIndex: number; name: string };
        error?: string;
    };

    if (!response.ok() || !json.gameId || !json.player) {
        throw new Error(`Q-Day game creation failed: ${JSON.stringify(json)}`);
    }

    await page.goto('/');
    await setQDayPlayerStorage(page, json.gameId, json.player.slotIndex, json.player.name);

    return {
        gameId: json.gameId,
        playerSlotIndex: json.player.slotIndex,
        playerName: json.player.name
    };
}

export async function joinQDayGame(page: Page, gameId: string, playerName: string): Promise<void> {
    await page.goto('/');

    let joinRes: Awaited<ReturnType<Page['request']['post']>> | undefined;
    let joinJson: {
        player?: { slotIndex: number; name: string };
        gameStarted?: boolean;
        game?: { status: string };
        error?: string;
    } = {};

    for (let attempt = 0; attempt < 5; attempt++) {
        joinRes = await page.request.post(`/api/game/${gameId}/join`, {
            data: { playerName },
            timeout: 10000
        });
        joinJson = (await joinRes.json()) as typeof joinJson;
        if (joinRes.ok() && joinJson.player) break;
        if (joinRes.status() !== 503) break;
        await page.waitForTimeout(200 * (attempt + 1));
    }

    if (!joinRes?.ok() || !joinJson.player) {
        throw new Error(`Q-Day join failed: ${JSON.stringify(joinJson)}`);
    }

    await setQDayPlayerStorage(page, gameId, joinJson.player.slotIndex, joinJson.player.name);
    await navigateToGame(page, gameId);

    const started = joinJson.gameStarted === true || joinJson.game?.status === 'ACTIVE';
    if (started) {
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
    }
}

export { navigateToGame };
