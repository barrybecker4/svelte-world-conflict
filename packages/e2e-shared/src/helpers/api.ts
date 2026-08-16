import type { Page } from '@playwright/test';
import { navigateToGame } from './navigation.js';
import { TIMEOUTS } from '../constants/test-players.js';
import { expect } from '@playwright/test';
import { trackCreatedGame } from './cleanup.js';

export type CreatorStoragePayload = {
    gameId: string;
    playerId: string;
    playerSlotIndex: number;
    playerName: string;
    isCreator: boolean;
};

export async function setPlayerStorage(page: Page, storageKey: string, payload: CreatorStoragePayload): Promise<void> {
    await page.evaluate(
        ({ key, data }) => {
            localStorage.setItem(key, JSON.stringify(data));
        },
        {
            key: storageKey,
            data: {
                gameId: payload.gameId,
                playerId: payload.playerId,
                playerSlotIndex: payload.playerSlotIndex,
                playerName: payload.playerName,
                isCreator: payload.isCreator
            }
        }
    );
}

export async function createGameViaApi(
    page: Page,
    storageKey: string,
    body: Record<string, unknown>,
    options?: { headers?: Record<string, string> }
): Promise<{ gameId: string; player: { slotIndex: number; name: string }; status: string }> {
    const response = await page.request.post('/api/game/new', {
        data: body,
        headers: options?.headers,
        timeout: 10000
    });

    const json = (await response.json()) as {
        gameId?: string;
        player?: { slotIndex: number; name: string };
        status?: string;
        error?: string;
    };

    if (!response.ok() || !json.gameId || !json.player) {
        throw new Error(`Game creation failed: ${JSON.stringify(json)}`);
    }

    trackCreatedGame(json.gameId);

    await setPlayerStorage(page, storageKey, {
        gameId: json.gameId,
        playerId: json.player.slotIndex.toString(),
        playerSlotIndex: json.player.slotIndex,
        playerName: json.player.name,
        isCreator: true
    });

    return {
        gameId: json.gameId,
        player: json.player,
        status: json.status ?? 'PENDING'
    };
}

export async function joinExistingGameViaApi(
    page: Page,
    gameId: string,
    playerName: string,
    storageKey: string
): Promise<{ gameStarted: boolean }> {
    await page.goto('/');

    const gameData = (await page.request.get(`/api/game/${gameId}`, { timeout: 10000 }).then(r => r.json())) as {
        status: string;
        pendingConfiguration?: { playerSlots: Array<{ type: string; slotIndex: number }> };
        players?: Array<{ slotIndex: number }>;
    };

    if (gameData.status !== 'PENDING') {
        throw new Error(`Cannot join game: status is ${gameData.status}`);
    }

    const joinedSlotIndices = new Set((gameData.players ?? []).map(p => p.slotIndex));
    const availableSlots =
        gameData.pendingConfiguration?.playerSlots.filter(
            slot => slot.type === 'Open' && !joinedSlotIndices.has(slot.slotIndex)
        ) ?? [];

    if (availableSlots.length === 0) {
        throw new Error('No open slots available');
    }

    let joinResponse: {
        player: { slotIndex: number; name: string };
        gameStarted?: boolean;
    } | null = null;

    for (const slot of availableSlots) {
        const joinRes = await page.request.post(`/api/game/${gameId}/join`, {
            data: { playerName, slotIndex: slot.slotIndex },
            timeout: 10000
        });

        if (joinRes.ok()) {
            joinResponse = await joinRes.json();
            break;
        }
    }

    if (!joinResponse) {
        throw new Error(`Failed to join game ${gameId}`);
    }

    await setPlayerStorage(page, storageKey, {
        gameId,
        playerId: joinResponse.player.slotIndex.toString(),
        playerSlotIndex: joinResponse.player.slotIndex,
        playerName: joinResponse.player.name,
        isCreator: false
    });

    await navigateToGame(page, gameId);

    const gameStarted = joinResponse.gameStarted === true;
    if (gameStarted) {
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
    } else {
        await Promise.race([
            expect(page.getByTestId('waiting-room')).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD }),
            expect(page.getByTestId('game-interface')).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD })
        ]);
    }

    return { gameStarted };
}
