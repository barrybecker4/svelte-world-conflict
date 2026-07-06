import { expect } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';

export type JoinGameFn = (page: Page, gameId: string, playerName: string) => Promise<void>;

export const CONCURRENT_JOIN_PLAYERS = {
    HOST: 'ConcurrentHost',
    P2: 'ConcurrentP2',
    P3: 'ConcurrentP3',
    P4: 'ConcurrentP4',
    P5: 'ConcurrentP5'
} as const;

export async function withBrowserPages<T>(
    browser: Browser,
    count: number,
    fn: (pages: Page[]) => Promise<T>
): Promise<T> {
    const contexts = await Promise.all(Array.from({ length: count }, () => browser.newContext()));
    const pages = await Promise.all(contexts.map(context => context.newPage()));
    try {
        return await fn(pages);
    } finally {
        await Promise.all(contexts.map(context => context.close()));
    }
}

/** Fire all join requests at once to exercise server-side auto-assign + retry. */
export async function runConcurrentJoins(
    joinerPages: Page[],
    gameId: string,
    playerNames: string[],
    joinFn: JoinGameFn
): Promise<void> {
    if (joinerPages.length !== playerNames.length) {
        throw new Error('joinerPages and playerNames must have the same length');
    }

    const results = await Promise.allSettled(
        joinerPages.map((page, index) => joinFn(page, gameId, playerNames[index]!))
    );

    const failures = results.filter(result => result.status === 'rejected');
    if (failures.length > 0) {
        const messages = failures.map(result => (result.status === 'rejected' ? String(result.reason) : ''));
        throw new Error(`Concurrent join failures:\n${messages.join('\n')}`);
    }
}

export async function assertGameHasPlayerNames(
    page: Page,
    gameId: string,
    expectedNames: string[],
    extractNames: (game: Record<string, unknown>) => string[]
): Promise<void> {
    const response = await page.request.get(`/api/game/${gameId}`, { timeout: 15000 });
    expect(response.ok()).toBeTruthy();

    const game = (await response.json()) as Record<string, unknown>;
    const names = extractNames(game)
        .map(name => name.trim())
        .filter(Boolean);

    expect(names.sort()).toEqual([...expectedNames].sort());
    expect(new Set(names).size).toBe(names.length);
}

export async function expectWaitingRoomOrGameInterface(page: Page, timeoutMs = 30000): Promise<void> {
    const waitingRoom = page.getByTestId('waiting-room');
    const gameInterface = page.getByTestId('game-interface');
    await expect(waitingRoom.or(gameInterface)).toBeVisible({ timeout: timeoutMs });
}

/** Assert a player name appears in the in-game waiting room UI (not just API state). */
export async function expectWaitingRoomPlayerVisible(page: Page, playerName: string, timeoutMs = 2000): Promise<void> {
    const waitingRoom = page.getByTestId('waiting-room');
    await expect(waitingRoom).toBeVisible({ timeout: timeoutMs });
    await expect(waitingRoom.getByText(playerName, { exact: true })).toBeVisible({ timeout: timeoutMs });
}

export function namesFromPlayersField(game: Record<string, unknown>): string[] {
    const players = game.players;
    if (!Array.isArray(players)) return [];
    return players
        .map(player => {
            if (typeof player !== 'object' || player === null) return '';
            const record = player as { name?: string };
            return record.name ?? '';
        })
        .filter(Boolean);
}

/** Read player names from top-level `players`, nested `gameState.players`, or `{ game: ... }` payloads. */
export function namesFromGameRecord(game: Record<string, unknown>): string[] {
    const topLevel = namesFromPlayersField(game);
    if (topLevel.length > 0) {
        return topLevel;
    }

    const gameState = game.gameState;
    if (gameState && typeof gameState === 'object') {
        const fromState = namesFromPlayersField(gameState as Record<string, unknown>);
        if (fromState.length > 0) {
            return fromState;
        }
    }

    const nestedGame = game.game;
    if (nestedGame && typeof nestedGame === 'object') {
        return namesFromGameRecord(nestedGame as Record<string, unknown>);
    }

    return [];
}
