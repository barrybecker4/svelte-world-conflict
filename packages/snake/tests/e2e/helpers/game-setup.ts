import type { Page } from '@playwright/test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
import { trackCreatedGame } from 'e2e-shared/helpers/cleanup';
import { gameIdFromCurrentRoom, waitForPlayRoute } from 'e2e-shared/helpers/navigation';

export async function createSnakeGame(page: Page, playerName: string): Promise<{ gameId: string }> {
    await page.goto('/');
    await skipInstructions(page);

    const nameInput = page.getByTestId('player-name-input');
    if (await nameInput.isVisible({ timeout: 3000 }).catch(() => false)) {
        await nameInput.fill(playerName);
        await page.getByTestId('player-name-submit').click();
        await page.getByTestId('home-screen').waitFor({ state: 'visible', timeout: 10000 });
    }

    await page.getByTestId('configure-new-game-btn').click();

    await page.getByTestId('create-game-button').click();

    const createName = page.getByTestId('player-name-input');
    if (await createName.isVisible({ timeout: 3000 }).catch(() => false)) {
        await createName.fill(playerName);
        await page.getByTestId('player-name-submit').click();
    }

    await waitForPlayRoute(page);
    const gameId = await gameIdFromCurrentRoom(page);
    if (gameId) trackCreatedGame(gameId);
    return { gameId };
}

export async function navigateToGame(page: Page, gameId: string): Promise<void> {
    await page.goto(`/game/${gameId}`);
}

export async function createSnakeSoloViaApi(
    page: Page,
    playerName: string,
    settings: Record<string, unknown> = {}
): Promise<{ gameId: string }> {
    const response = await page.request.post('/api/game/new', {
        data: {
            playerName,
            gameType: 'MULTIPLAYER',
            playerSlots: [
                { slotIndex: 0, type: 'Set', name: playerName },
                { slotIndex: 1, type: 'AI', name: 'Bot', difficulty: 'easy' }
            ],
            settings: {
                boardPreset: 'small',
                speed: 5,
                totalRounds: 1,
                ...settings
            }
        },
        timeout: 10000
    });

    const json = (await response.json()) as {
        gameId?: string;
        player?: { slotIndex: number; name: string };
        error?: string;
    };

    if (!response.ok() || !json.gameId || !json.player) {
        throw new Error(`Snake game creation failed: ${JSON.stringify(json)}`);
    }

    trackCreatedGame(json.gameId);

    await page.goto('/');
    await page.evaluate(
        ({ gameId, player }) => {
            sessionStorage.setItem(
                `sn_creator:${gameId}`,
                JSON.stringify({
                    playerId: player.slotIndex.toString(),
                    playerSlotIndex: player.slotIndex,
                    playerName: player.name,
                    isCreator: true
                })
            );
        },
        { gameId: json.gameId, player: json.player }
    );

    return { gameId: json.gameId };
}

export async function createSnakePendingGame(page: Page, hostName: string, openSlots = 2): Promise<{ gameId: string }> {
    const playerSlots = [
        { slotIndex: 0, type: 'Set', name: hostName },
        ...Array.from({ length: openSlots }, (_, index) => ({
            slotIndex: index + 1,
            type: 'Open'
        }))
    ];
    const response = await page.request.post('/api/game/new', {
        data: {
            playerName: hostName,
            gameType: 'MULTIPLAYER',
            playerSlots,
            settings: { boardPreset: 'small', speed: 5, totalRounds: 1 }
        },
        timeout: 10000
    });
    const json = (await response.json()) as {
        gameId?: string;
        player?: { slotIndex: number; name: string };
        error?: string;
    };
    if (!response.ok() || !json.gameId || !json.player) {
        throw new Error(`Snake pending game creation failed: ${JSON.stringify(json)}`);
    }
    trackCreatedGame(json.gameId);
    await page.goto('/');
    await page.evaluate(
        ({ gameId, player }) => {
            sessionStorage.setItem(
                `sn_creator:${gameId}`,
                JSON.stringify({
                    playerId: player.slotIndex.toString(),
                    playerSlotIndex: player.slotIndex,
                    playerName: player.name,
                    isCreator: true
                })
            );
        },
        { gameId: json.gameId, player: json.player }
    );
    return { gameId: json.gameId };
}

export async function joinSnakeGame(page: Page, gameId: string, playerName: string): Promise<void> {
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
        throw new Error(`Snake join failed: ${JSON.stringify(joinJson)}`);
    }
    await page.evaluate(
        ({ gameId, player }) => {
            sessionStorage.setItem(
                `sn_creator:${gameId}`,
                JSON.stringify({
                    playerId: player.slotIndex.toString(),
                    playerSlotIndex: player.slotIndex,
                    playerName: player.name,
                    isCreator: false
                })
            );
        },
        { gameId, player: joinJson.player }
    );
    await navigateToGame(page, gameId);
}
