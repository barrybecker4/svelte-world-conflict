import type { Page } from '@playwright/test';
import { navigateToGame } from 'e2e-shared/helpers/navigation';
import { expect } from 'playwright/test';
import { TIMEOUTS } from '../fixtures/test-data';
import { trackCreatedGame } from 'e2e-shared/helpers/cleanup';

const GAME_PREFIX = 'sudoku_race_game_';

export async function createSudokuGame(
    page: Page,
    playerName: string,
    settings: {
        maxPlayers: number;
        allowCellNotes?: boolean;
        allowPencilMarks?: boolean;
        gridSize?: 4 | 9 | 16;
        mistakeLimit?: 0 | 5 | 10 | 20;
    }
): Promise<{ gameId: string; playerSlotIndex: number }> {
    const response = await page.request.post('/api/game/new', {
        data: {
            playerName,
            maxPlayers: settings.maxPlayers,
            playMode: 'competitive',
            difficulty: 'easy',
            gridSize: settings.gridSize ?? 9,
            mistakeLimit: settings.mistakeLimit,
            allowValidation: true,
            showValidationReasons: false,
            allowPencilMarks: settings.allowPencilMarks ?? false,
            allowCellNotes: settings.allowCellNotes ?? false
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
        throw new Error(`Sudoku game creation failed: ${JSON.stringify(json)}`);
    }

    trackCreatedGame(json.gameId);

    const slotIndex = json.playerSlotIndex ?? json.player?.slotIndex ?? 0;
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
        { key: `${GAME_PREFIX}${json.gameId}`, slotIndex, playerName }
    );

    return { gameId: json.gameId, playerSlotIndex: slotIndex };
}

export async function joinSudokuGame(page: Page, gameId: string, playerName: string): Promise<void> {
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
        throw new Error(`Sudoku join failed: ${JSON.stringify(joinJson)}`);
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

export async function startSudokuGame(page: Page, gameId: string, hostSlotIndex = 0): Promise<void> {
    const res = await page.request.post(`/api/game/${gameId}/start`, {
        data: { playerSlotIndex: hostSlotIndex },
        timeout: 10000
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
        throw new Error(`Sudoku start failed: ${JSON.stringify(json)}`);
    }
}

export { navigateToGame };
