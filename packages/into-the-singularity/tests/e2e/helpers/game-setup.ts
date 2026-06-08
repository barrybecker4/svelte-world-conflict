import type { Page } from '@playwright/test';
import { navigateToGame, startGameFromWaitingRoom } from 'e2e-shared/helpers/navigation';
import { expect } from '../fixtures/base-test';
import { MINIMAL_GAME_CONFIG, MINIMAL_PLAYER_SETUP, TIMEOUTS } from '../fixtures/test-data';

export async function createSingularityGame(
    page: Page,
    playerName: string,
    options?: { withOpenSlot?: boolean }
): Promise<{ gameId: string; playerId: string; playerSlotIndex: number }> {
    const withOpenSlot = options?.withOpenSlot ?? false;
    const playerSlots = withOpenSlot
        ? [
              { slotIndex: 0, type: 'Set' as const, name: playerName },
              { slotIndex: 1, type: 'Open' as const },
              { slotIndex: 2, type: 'Off' as const },
              { slotIndex: 3, type: 'Off' as const }
          ]
        : [
              { slotIndex: 0, type: 'Set' as const, name: playerName },
              { slotIndex: 1, type: 'AI' as const, name: 'AI Rival', difficulty: 'easy' as const },
              { slotIndex: 2, type: 'Off' as const },
              { slotIndex: 3, type: 'Off' as const }
          ];

    const response = await page.request.post('/api/game/new', {
        data: {
            playerName,
            playerSetup: MINIMAL_PLAYER_SETUP,
            config: MINIMAL_GAME_CONFIG,
            playerSlots
        },
        timeout: 30000
    });

    const json = (await response.json()) as {
        gameId?: string;
        playerId?: string;
        playerSlotIndex?: number;
        status?: string;
        error?: string;
    };

    if (!response.ok() || !json.gameId || json.playerId === undefined) {
        throw new Error(`Singularity game creation failed: ${JSON.stringify(json)}`);
    }

    await page.goto('/');
    await page.evaluate(
        ({ gameId, playerId, playerSlotIndex, playerName }) => {
            localStorage.setItem(
                'its_creator',
                JSON.stringify({
                    gameId,
                    playerId,
                    playerSlotIndex,
                    playerName,
                    isCreator: true
                })
            );
        },
        {
            gameId: json.gameId,
            playerId: json.playerId,
            playerSlotIndex: json.playerSlotIndex ?? 0,
            playerName
        }
    );

    return {
        gameId: json.gameId,
        playerId: json.playerId,
        playerSlotIndex: json.playerSlotIndex ?? 0
    };
}

export async function joinSingularityGame(page: Page, gameId: string, playerName: string): Promise<void> {
    await page.goto('/');

    const gameData = (await page.request.get(`/api/game/${gameId}`, { timeout: 10000 }).then((r) => r.json())) as {
        status: string;
        pendingConfiguration?: { playerSlots: Array<{ type: string; slotIndex: number }> };
        players?: Array<{ slotIndex: number }>;
    };

    const joined = new Set((gameData.players ?? []).map((p) => p.slotIndex));
    const openSlot = gameData.pendingConfiguration?.playerSlots.find(
        (s) => s.type === 'Open' && !joined.has(s.slotIndex)
    );

    if (!openSlot) {
        throw new Error('No open slot for singularity join');
    }

    const joinRes = await page.request.post(`/api/game/${gameId}/join`, {
        data: {
            playerName,
            playerSetup: MINIMAL_PLAYER_SETUP,
            slotIndex: openSlot.slotIndex
        },
        timeout: 30000
    });

    const joinJson = (await joinRes.json()) as {
        playerId?: string;
        playerSlotIndex?: number;
        error?: string;
    };

    if (!joinRes.ok() || joinJson.playerId === undefined) {
        throw new Error(`Singularity join failed: ${JSON.stringify(joinJson)}`);
    }

    await page.evaluate(
        ({ gameId, playerId, playerSlotIndex, playerName }) => {
            localStorage.setItem(
                'its_creator',
                JSON.stringify({
                    gameId,
                    playerId,
                    playerSlotIndex,
                    playerName,
                    isCreator: false
                })
            );
        },
        {
            gameId,
            playerId: joinJson.playerId,
            playerSlotIndex: joinJson.playerSlotIndex ?? openSlot.slotIndex,
            playerName
        }
    );

    await navigateToGame(page, gameId);
    await Promise.race([
        expect(page.getByTestId('waiting-room')).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD }),
        expect(page.getByTestId('game-interface')).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD })
    ]);
}

export async function ensureSingularityGameStarted(page: Page): Promise<void> {
    if (await page.getByTestId('game-interface').isVisible().catch(() => false)) {
        return;
    }
    if (await page.getByTestId('waiting-room').isVisible().catch(() => false)) {
        await startGameFromWaitingRoom(page);
    }
}

export { navigateToGame, startGameFromWaitingRoom };
