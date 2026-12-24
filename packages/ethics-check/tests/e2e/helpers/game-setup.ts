import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { navigateToGame } from 'e2e-shared/helpers/navigation';
import { TIMEOUTS } from '../fixtures/test-data';

export const TEST_PLAYERS = {
    PLAYER1: 'Alice',
    PLAYER2: 'Bob',
    PLAYER3: 'Carol'
};

const GAME_PREFIX = 'echeck_game_';

async function setPlayerStorage(page: Page, gameId: string, slotIndex: number, playerName: string): Promise<void> {
    await page.evaluate(
        ({ key, slotIndex: slot, playerName: name }) => {
            localStorage.setItem(
                key,
                JSON.stringify({
                    playerId: String(slot),
                    playerSlotIndex: slot,
                    playerName: name
                })
            );
            localStorage.setItem('echeck_playerName', name);
        },
        { key: `${GAME_PREFIX}${gameId}`, slotIndex, playerName }
    );
}

export async function createEthicsCheckGame(
    page: Page,
    playerName: string,
    opts?: { maxPlayers?: number }
): Promise<{ gameId: string; roomCode?: string; playerSlotIndex: number; playerName: string }> {
    const maxPlayers = opts?.maxPlayers ?? 3;
    const res = await page.request.post('/api/game/new', {
        data: { playerName, maxPlayers, ratings: ['everyone', 'teen', 'mature'] },
        timeout: 10_000
    });
    const json = await res.json();
    if (!res.ok() || !json.gameId || !json.player) {
        throw new Error(`create failed: ${JSON.stringify(json)}`);
    }
    await page.goto('/');
    await setPlayerStorage(page, json.gameId, json.player.slotIndex, json.player.name);
    return {
        gameId: json.gameId,
        roomCode: json.roomCode,
        playerSlotIndex: json.player.slotIndex,
        playerName: json.player.name
    };
}

export async function joinEthicsCheckGame(page: Page, gameId: string, playerName: string): Promise<void> {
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
            timeout: 10_000
        });
        joinJson = (await joinRes.json()) as typeof joinJson;
        if (joinRes.ok() && joinJson.player) break;
        if (joinRes.status() !== 503) break;
        await page.waitForTimeout(200 * (attempt + 1));
    }

    if (!joinRes?.ok() || !joinJson.player) {
        throw new Error(`join failed: ${JSON.stringify(joinJson)}`);
    }

    await setPlayerStorage(page, gameId, joinJson.player.slotIndex, joinJson.player.name);
    await navigateToGame(page, gameId);

    const started = joinJson.gameStarted === true || joinJson.game?.status === 'ACTIVE';
    if (started) {
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
    }
}

export { navigateToGame };
