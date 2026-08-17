import type { Page } from '@playwright/test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { expectWaitingRoomOrGameInterface } from 'e2e-shared/helpers/concurrentJoin';
import { trackCreatedGame } from 'e2e-shared/helpers/cleanup';

const CREATOR_KEY = 'wh_creator';

function buildMultiplayerSlots(hostName: string, openSlotCount: number) {
    return [
        { slotIndex: 0, type: 'Set' as const, name: hostName },
        ...Array.from({ length: openSlotCount }, (_, index) => ({
            slotIndex: index + 1,
            type: 'Open' as const
        }))
    ];
}

async function setWebHockeyCreatorStorage(
    page: Page,
    gameId: string,
    player: { slotIndex: number; name: string },
    isCreator: boolean
): Promise<void> {
    await page.evaluate(
        ({ storageKey, gameId, player, isCreator }) => {
            localStorage.setItem(
                storageKey,
                JSON.stringify({
                    gameId,
                    playerId: player.slotIndex.toString(),
                    playerSlotIndex: player.slotIndex,
                    playerName: player.name,
                    isCreator
                })
            );
        },
        { storageKey: CREATOR_KEY, gameId, player, isCreator }
    );
}

export async function createWebHockeyGameViaApi(
    page: Page,
    playerName: string,
    openSlotCount: number
): Promise<{ gameId: string }> {
    const response = await page.request.post('/api/game/new', {
        data: {
            playerName,
            gameType: 'MULTIPLAYER',
            playerSlots: buildMultiplayerSlots(playerName, openSlotCount)
        },
        timeout: 10000
    });

    const json = (await response.json()) as {
        gameId?: string;
        player?: { slotIndex: number; name: string };
        error?: string;
    };

    if (!response.ok() || !json.gameId || !json.player) {
        throw new Error(`Web Hockey game creation failed: ${JSON.stringify(json)}`);
    }

    trackCreatedGame(json.gameId);

    await page.goto('/');
    await setWebHockeyCreatorStorage(page, json.gameId, json.player, true);

    return { gameId: json.gameId };
}

export async function joinWebHockeyGame(page: Page, gameId: string, playerName: string): Promise<void> {
    await page.goto('/');

    const joinRes = await page.request.post(`/api/game/${gameId}/join`, {
        data: { playerName },
        timeout: 10000
    });

    const joinJson = (await joinRes.json()) as {
        player?: { slotIndex: number; name: string };
        error?: string;
    };

    if (!joinRes.ok() || !joinJson.player) {
        throw new Error(`Web Hockey join failed: ${JSON.stringify(joinJson)}`);
    }

    await setWebHockeyCreatorStorage(page, gameId, joinJson.player, false);
    await navigateToGame(page, gameId);
    await expectWaitingRoomOrGameInterface(page);
}

export async function createWebHockeyGame(page: Page, playerName: string): Promise<{ gameId: string }> {
    await page.goto('/');
    await skipInstructions(page);

    const nameInput = page.getByTestId('player-name-input');
    if (await nameInput.isVisible({ timeout: 3000 }).catch(() => false)) {
        await nameInput.fill(playerName);
        await page.getByTestId('player-name-submit').click();
        await page.getByTestId('home-screen').waitFor({ state: 'visible', timeout: 10000 });
    }

    await page.getByRole('button', { name: 'Configure new game' }).click();
    await page.getByRole('button', { name: 'Create Game' }).click();

    await page.waitForURL(/\/game\/.+/);
    const gameId = page.url().split('/game/')[1] ?? '';
    if (gameId) {
        trackCreatedGame(gameId);
    }
    return { gameId };
}

export async function createWebHockeySoloViaApi(
    page: Page,
    playerName: string,
    settings: Record<string, unknown> = {}
): Promise<{ gameId: string }> {
    const response = await page.request.post('/api/game/new', {
        data: {
            playerName,
            gameType: 'AI',
            playerSlots: [
                { slotIndex: 0, type: 'Set', name: playerName },
                { slotIndex: 1, type: 'AI', name: 'AI Player', difficulty: 'easy' }
            ],
            settings
        },
        timeout: 10000
    });

    const json = (await response.json()) as {
        gameId?: string;
        player?: { slotIndex: number; name: string };
        error?: string;
    };

    if (!response.ok() || !json.gameId || !json.player) {
        throw new Error(`Web Hockey solo create failed: ${JSON.stringify(json)}`);
    }

    trackCreatedGame(json.gameId);
    await page.goto('/');
    await setWebHockeyCreatorStorage(page, json.gameId, json.player, true);
    return { gameId: json.gameId };
}

export async function navigateToGame(page: Page, gameId: string): Promise<void> {
    await page.goto(`/game/${gameId}`);
}
