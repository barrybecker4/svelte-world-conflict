import type { Page } from '@playwright/test';
import { navigateToGame } from 'e2e-shared/helpers/navigation';
import { expect } from 'playwright/test';
import { TIMEOUTS } from '../fixtures/test-data';
import { trackCreatedGame } from 'e2e-shared/helpers/cleanup';

const GAME_PREFIX = 'fermi_game_';

export async function createFermiGame(
    page: Page,
    playerName: string,
    settings: { maxPlayers: number; difficulty: string; totalRounds: number }
): Promise<{ gameId: string; playerSlotIndex: number }> {
    const response = await page.request.post('/api/game/new', {
        data: {
            playerName,
            maxPlayers: settings.maxPlayers,
            difficulty: settings.difficulty,
            totalRounds: settings.totalRounds
        },
        timeout: 10000
    });

    const json = (await response.json()) as {
        gameId?: string;
        playerSlotIndex?: number;
        player?: { slotIndex: number; name: string };
        error?: string;
    };

    if (!response.ok() || !json.gameId) {
        throw new Error(`Fermi game creation failed: ${JSON.stringify(json)}`);
    }

    trackCreatedGame(json.gameId);

    const slotIndex = json.playerSlotIndex ?? json.player?.slotIndex ?? 0;
    await page.goto('/');
    await page.evaluate(
        ({ key, gameId, slotIndex, playerName }) => {
            localStorage.setItem(
                key,
                JSON.stringify({
                    playerId: String(slotIndex),
                    playerSlotIndex: slotIndex,
                    playerName
                })
            );
        },
        { key: `${GAME_PREFIX}${json.gameId}`, gameId: json.gameId, slotIndex, playerName }
    );

    return { gameId: json.gameId, playerSlotIndex: slotIndex };
}

export async function joinFermiGame(page: Page, gameId: string, playerName: string): Promise<void> {
    await page.goto('/');

    const joinRes = await page.request.post(`/api/game/${gameId}/join`, {
        data: { playerName },
        timeout: 10000
    });

    const joinJson = (await joinRes.json()) as {
        player?: { slotIndex: number; name: string };
        game?: { status: string };
        error?: string;
    };

    if (!joinRes.ok() || !joinJson.player) {
        throw new Error(`Fermi join failed: ${JSON.stringify(joinJson)}`);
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

    if (joinJson.game?.status === 'ACTIVE') {
        await expect(page.getByTestId('game-interface')).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
    }
}

export { navigateToGame };
