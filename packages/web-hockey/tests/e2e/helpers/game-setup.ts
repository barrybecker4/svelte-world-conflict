import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { skipInstructions } from 'e2e-shared/helpers/instructions';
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
    await skipInstructions(page);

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
    await expect(page.getByTestId('waiting-room').or(page.getByTestId('web-hockey-game'))).toBeVisible({
        timeout: 30000
    });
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

/** PENDING room lobby: host + open human seat(s) + AI seat(s). */
export async function createWebHockeyRoomViaApi(
    page: Page,
    hostName: string,
    options: {
        openHumanSlots?: number;
        aiSlots?: number;
        scoreTo?: number;
        tableSize?: number;
    } = {}
): Promise<{ gameId: string }> {
    const openHumanSlots = options.openHumanSlots ?? 1;
    const aiSlots = options.aiSlots ?? 1;
    const tableSize = options.tableSize ?? 1 + openHumanSlots + aiSlots;

    const playerSlots: Array<{
        slotIndex: number;
        type: 'Set' | 'Open' | 'AI';
        name?: string;
        difficulty?: 'easy' | 'medium' | 'hard';
    }> = [{ slotIndex: 0, type: 'Set', name: hostName }];

    let slot = 1;
    for (let i = 0; i < openHumanSlots; i++) {
        playerSlots.push({ slotIndex: slot++, type: 'Open' });
    }
    for (let i = 0; i < aiSlots; i++) {
        playerSlots.push({
            slotIndex: slot++,
            type: 'AI',
            name: `AI ${i + 1}`,
            difficulty: 'easy'
        });
    }

    const response = await page.request.post('/api/game/new', {
        data: {
            playerName: hostName,
            gameType: 'MULTIPLAYER',
            playerSlots,
            settings: {
                tableSize,
                scoreTo: options.scoreTo ?? 3,
                puckFriction: 'normal'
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
        throw new Error(`Web Hockey room create failed: ${JSON.stringify(json)}`);
    }

    trackCreatedGame(json.gameId);
    await page.goto('/');
    await setWebHockeyCreatorStorage(page, json.gameId, json.player, true);
    return { gameId: json.gameId };
}

export async function startWebHockeyFromWaitingRoom(page: Page): Promise<void> {
    const live = page.getByTestId('web-hockey-game');
    if (await live.isVisible({ timeout: 2000 }).catch(() => false)) {
        return;
    }

    const gameId = page.url().split('/game/')[1]?.split(/[?#]/)[0];
    if (!gameId) {
        throw new Error(`Cannot start: no gameId in URL ${page.url()}`);
    }

    const creator = await page.evaluate(id => {
        const raw = localStorage.getItem('wh_creator');
        if (!raw) return null;
        const parsed = JSON.parse(raw) as { gameId?: string; playerSlotIndex?: number };
        return parsed.gameId === id ? parsed : null;
    }, gameId);

    if (creator?.playerSlotIndex == null) {
        throw new Error('Host creator storage missing playerSlotIndex');
    }

    const startRes = await page.request.post(`/api/game/${gameId}/start`, {
        data: { playerSlotIndex: creator.playerSlotIndex },
        timeout: 15000
    });
    const startJson = (await startRes.json().catch(() => ({}))) as {
        error?: string;
        gameState?: unknown;
    };
    if (!startRes.ok()) {
        throw new Error(`Start failed: ${startRes.status()} ${JSON.stringify(startJson)}`);
    }
    if (!startJson.gameState) {
        throw new Error(`Start ok but missing gameState: ${JSON.stringify(startJson)}`);
    }

    const getRes = await page.request.get(`/api/game/${gameId}`, { timeout: 10000 });
    const getJson = (await getRes.json().catch(() => ({}))) as {
        status?: string;
        gameState?: unknown;
        error?: string;
    };
    if (!getRes.ok() || getJson.status !== 'ACTIVE' || !getJson.gameState) {
        throw new Error(`Post-start GET failed: ${getRes.status()} ${JSON.stringify(getJson)}`);
    }
}

export async function readHudScores(page: Page): Promise<{ phase: string; scores: Record<number, number> }> {
    const phase = (await page.getByTestId('hud-phase').textContent())?.trim() ?? '';
    const scores: Record<number, number> = {};
    for (let slot = 0; slot < 6; slot++) {
        const el = page.getByTestId(`hud-score-${slot}`);
        if (!(await el.count())) continue;
        const text = (await el.textContent())?.trim() ?? '0';
        scores[slot] = Number.parseInt(text, 10) || 0;
    }
    return { phase, scores };
}

export async function navigateToGame(page: Page, gameId: string): Promise<void> {
    await page.goto(`/game/${gameId}`);
}

export async function createWebHockeyPendingMultiplayerGame(page: Page, hostName: string): Promise<{ gameId: string }> {
    return await createWebHockeyGameViaApi(page, hostName, 2);
}

export async function startWebHockeyGame(page: Page, gameId: string, playerSlotIndex: number): Promise<void> {
    const startRes = await page.request.post(`/api/game/${gameId}/start`, {
        data: { playerSlotIndex },
        timeout: 15000
    });
    const startJson = (await startRes.json().catch(() => ({}))) as {
        error?: string;
        gameState?: unknown;
    };
    if (!startRes.ok()) {
        throw new Error(`Start failed: ${startRes.status()} ${JSON.stringify(startJson)}`);
    }
    if (!startJson.gameState) {
        throw new Error(`Start ok but missing gameState: ${JSON.stringify(startJson)}`);
    }
}
