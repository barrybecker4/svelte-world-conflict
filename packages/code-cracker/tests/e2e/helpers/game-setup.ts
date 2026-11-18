import type { Page } from '@playwright/test';
import { navigateToGame } from 'e2e-shared/helpers/navigation';
import { expect } from 'playwright/test';
import { TIMEOUTS } from '../fixtures/test-data';

const GAME_PREFIX = 'cc_game_';

async function setPlayerStorage(
    page: Page,
    gameId: string,
    slotIndex: number,
    playerName: string
): Promise<void> {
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

export async function createCodeCrackerGame(
    page: Page,
    hostName: string,
    opts?: { withAiGuesser?: boolean }
): Promise<{ gameId: string; playerSlotIndex: number; playerName: string }> {
    const withAi = opts?.withAiGuesser !== false;
    const seats = withAi
        ? [{ kind: 'human', name: hostName }, { kind: 'ai', difficulty: 'medium' }]
        : [{ kind: 'human', name: hostName }, { kind: 'open' }];

    const response = await page.request.post('/api/game/new', {
        data: {
            seats,
            masterSlotIndex: 0,
            options: {
                positions: 4,
                numColors: 4,
                scoringMode: 'traditional',
                maxGuesses: 12,
                autoScoreSeconds: 10,
                aiThinkDelaySeconds: 1
            }
        },
        timeout: 10000
    });

    const json = (await response.json()) as {
        gameId?: string;
        playerSlotIndex?: number;
        player?: { slotIndex: number; name: string };
        error?: string;
    };

    if (!response.ok() || !json.gameId || !json.player) {
        throw new Error(`Code Cracker game creation failed: ${JSON.stringify(json)}`);
    }

    await page.goto('/');
    await setPlayerStorage(page, json.gameId, json.player.slotIndex, json.player.name);

    return {
        gameId: json.gameId,
        playerSlotIndex: json.player.slotIndex,
        playerName: json.player.name
    };
}

export async function joinCodeCrackerGame(page: Page, gameId: string, playerName: string): Promise<void> {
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
        throw new Error(`Code Cracker join failed: ${JSON.stringify(joinJson)}`);
    }

    await setPlayerStorage(page, gameId, joinJson.player.slotIndex, joinJson.player.name);
    await navigateToGame(page, gameId);
    // Last human join auto-starts; earlier joins stay in the waiting room.
    await expect(
        page.getByTestId('game-play').or(page.getByTestId('waiting-room'))
    ).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD });
}

export { navigateToGame };
