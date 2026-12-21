import type { Page } from '@playwright/test';
import {
    clickJoinOnGameCard,
    enterLobbyWithName,
    gameCardLocator,
    waitForGameInLobby,
    waitForLobbySubscriptionReady
} from 'e2e-shared/helpers/lobbyNavigation';
import { navigateToGame, startGameFromWaitingRoom } from 'e2e-shared/helpers/navigation';
import { expect } from 'playwright/test';
import { MINIMAL_GAME_CONFIG, MINIMAL_PLAYER_SETUP, TIMEOUTS } from '../fixtures/test-data';
import { trackCreatedGame } from 'e2e-shared/helpers/cleanup';

export async function createSingularityGame(
    page: Page,
    playerName: string,
    options?: { withOpenSlot?: boolean; openSlotCount?: number }
): Promise<{ gameId: string; playerId: string; playerSlotIndex: number }> {
    const openSlotCount = options?.openSlotCount ?? (options?.withOpenSlot ? 1 : 0);
    const playerSlots =
        openSlotCount > 0
            ? [
                  { slotIndex: 0, type: 'Set' as const, name: playerName },
                  ...Array.from({ length: openSlotCount }, (_, index) => ({
                      slotIndex: index + 1,
                      type: 'Open' as const
                  })),
                  ...Array.from({ length: Math.max(0, 3 - openSlotCount) }, (_, index) => ({
                      slotIndex: openSlotCount + 1 + index,
                      type: 'Off' as const
                  }))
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

    trackCreatedGame(json.gameId);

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

    const joinRes = await page.request.post(`/api/game/${gameId}/join`, {
        data: {
            playerName,
            playerSetup: MINIMAL_PLAYER_SETUP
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
            playerSlotIndex: joinJson.playerSlotIndex ?? 0,
            playerName
        }
    );

    await navigateToGame(page, gameId);
    await Promise.race([
        expect(page.getByTestId('waiting-room')).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD }),
        expect(page.getByTestId('game-interface')).toBeVisible({ timeout: TIMEOUTS.GAME_LOAD })
    ]);
}

export async function joinSingularityGameViaLobby(page: Page, gameId: string, playerName: string): Promise<void> {
    await enterLobbyWithName(page, playerName);
    await waitForGameInLobby(page, gameId);
    await waitForLobbySubscriptionReady(page);

    await clickJoinOnGameCard(gameCardLocator(page, gameId));

    await expect(page.getByTestId('waiting-room')).toBeVisible({ timeout: 15000 });
    const nameInput = page.getByTestId('player-name-input');
    if (await nameInput.isVisible().catch(() => false)) {
        await nameInput.fill(playerName);
        await page.getByTestId('player-name-submit').click();
    }
    const claimSeat = page.locator('[data-testid^="claim-seat-"]').first();
    if (await claimSeat.isVisible().catch(() => false)) {
        await claimSeat.click();
    } else {
        await page.getByTestId('join-game-btn').click();
    }
    const joinSubmit = page.getByRole('button', { name: 'Join Game' });
    await expect(joinSubmit).toBeVisible({ timeout: 10000 });
    await joinSubmit.click();

    await expect(page.getByTestId('waiting-room').or(page.getByTestId('game-interface'))).toBeVisible({
        timeout: 30000
    });
}

/**
 * Last-seat joins auto-start and hide `start-game-btn` (it is "Start Anyway" only
 * while open seats remain). Wait for the shell instead of requiring a click.
 */
export async function ensureSingularityGameStarted(page: Page, timeoutMs = 60000): Promise<void> {
    const gameInterface = page.getByTestId('game-interface');
    if (await gameInterface.isVisible().catch(() => false)) {
        return;
    }

    const startButton = page.getByTestId('start-game-btn');
    if (await startButton.isVisible().catch(() => false)) {
        await startButton.click();
    }

    await expect(gameInterface).toBeVisible({ timeout: timeoutMs });
}

export { navigateToGame, startGameFromWaitingRoom };
