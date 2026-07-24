import type { Page } from '@playwright/test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';

const CREATOR_KEY = 'sn_creator';

export async function createSnakeGame(page: Page, playerName: string): Promise<{ gameId: string }> {
    await page.goto('/');
    await skipInstructions(page);

    const nameInput = page.getByTestId('player-name-input');
    if (await nameInput.isVisible({ timeout: 3000 }).catch(() => false)) {
        await nameInput.fill(playerName);
        await page.getByTestId('player-name-submit').click();
        await page.getByTestId('home-screen').waitFor({ state: 'visible', timeout: 10000 });
    }

    await page.getByRole('button', { name: /Configure new game/i }).click();

    // Ensure at least one AI so the match can start without a second human
    const addAi = page.getByRole('button', { name: /Add AI/i });
    if (await addAi.isVisible({ timeout: 2000 }).catch(() => false)) {
        // Default config already has an Open slot; convert by adding AI if needed
    }

    await page.getByTestId('create-game-button').click();

    await page.waitForURL(/\/game\/.+/);
    const gameId = page.url().split('/game/')[1] ?? '';
    return { gameId };
}

export async function navigateToGame(page: Page, gameId: string): Promise<void> {
    await page.goto(`/game/${gameId}`);
}

export async function createSnakeSoloViaApi(page: Page, playerName: string): Promise<{ gameId: string }> {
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
                speed: 'normal',
                totalRounds: 1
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

    await page.goto('/');
    await page.evaluate(
        ({ storageKey, gameId, player }) => {
            localStorage.setItem(
                storageKey,
                JSON.stringify({
                    gameId,
                    playerId: player.slotIndex.toString(),
                    playerSlotIndex: player.slotIndex,
                    playerName: player.name,
                    isCreator: true
                })
            );
        },
        { storageKey: CREATOR_KEY, gameId: json.gameId, player: json.player }
    );

    return { gameId: json.gameId };
}
