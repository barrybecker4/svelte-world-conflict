import type { Page } from '@playwright/test';
import { navigateToGame } from 'e2e-shared/helpers/navigation';
import { expect } from 'playwright/test';
import { TIMEOUTS } from '../fixtures/test-data';
import { trackCreatedGame } from 'e2e-shared/helpers/cleanup';

const GAME_PREFIX = 'qttt_game_';

type Seat =
    | { kind: 'human'; name: string }
    | { kind: 'open' }
    | { kind: 'ai'; difficulty: 'easy' | 'medium' | 'hard' | 'very_hard' };

export async function createQuantumGame(
    page: Page,
    seats: [Seat, Seat]
): Promise<{ gameId: string; playerSlotIndex: number; playerName: string }> {
    const response = await page.request.post('/api/game/new', {
        data: { seats },
        timeout: 10000
    });

    const json = (await response.json()) as {
        gameId?: string;
        playerSlotIndex?: number;
        player?: { slotIndex: number; name: string };
        error?: string;
    };

    if (!response.ok() || !json.gameId || !json.player) {
        throw new Error(`Quantum game creation failed: ${JSON.stringify(json)}`);
    }

    trackCreatedGame(json.gameId);

    await page.goto('/');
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
            key: `${GAME_PREFIX}${json.gameId}`,
            slotIndex: json.player.slotIndex,
            playerName: json.player.name
        }
    );

    return {
        gameId: json.gameId,
        playerSlotIndex: json.player.slotIndex,
        playerName: json.player.name
    };
}

export async function joinQuantumGame(page: Page, gameId: string, playerName: string): Promise<void> {
    await page.goto('/');

    const joinRes = await page.request.post(`/api/game/${gameId}/join`, {
        data: { playerName },
        timeout: 10000
    });

    const joinJson = (await joinRes.json()) as {
        player?: { slotIndex: number; name: string };
        game?: { status?: string };
        gameStarted?: boolean;
        error?: string;
    };

    if (!joinRes.ok() || !joinJson.player) {
        throw new Error(`Quantum join failed: ${JSON.stringify(joinJson)}`);
    }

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
            slotIndex: joinJson.player.slotIndex,
            playerName: joinJson.player.name
        }
    );

    await navigateToGame(page, gameId);

    const started = joinJson.gameStarted === true || joinJson.game?.status === 'ACTIVE';
    if (started) {
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
    }
}

export { navigateToGame };
