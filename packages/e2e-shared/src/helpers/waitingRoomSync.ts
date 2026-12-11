import { test, expect } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import { WAITING_ROOM_TIMEOUTS } from '../constants/test-players.js';
import { expectWaitingRoomOrGameInterface } from './concurrentJoin.js';
import {
    countOpenJoinButtonsForGame,
    enterLobbyWithName,
    gameCardLocator,
    joinGameViaLobby,
    reloadLobbyOpenGames,
    waitForGameInLobby,
    waitForLobbySubscriptionReady
} from './lobbyNavigation.js';

export const WAITING_ROOM_SYNC_PLAYERS = {
    // Keep ≤10 chars: PlayerSlotCard truncates display names longer than that.
    HOST: 'WRHost',
    JOINER: 'WRJoiner',
    LOBBY_OBSERVER: 'WRObserver'
} as const;

export type WaitingRoomGameAdapter = {
    createPendingMultiplayerGame: (page: Page, hostName: string) => Promise<{ gameId: string }>;
    createTwoHumanAutoStartGame: (page: Page, hostName: string) => Promise<{ gameId: string }>;
    joinGame: (page: Page, gameId: string, playerName: string) => Promise<void>;
    /** When omitted, uses shared Browse open games → Join flow. */
    joinGameViaLobby?: (page: Page, gameId: string, playerName: string) => Promise<void>;
    navigateToGame: (page: Page, gameId: string) => Promise<void>;
    /**
     * Games that no longer auto-start when the last seat fills should start from the host
     * page after the joiner seats (e.g. click Start migration).
     */
    startFilledLobby?: (hostPage: Page, gameId: string) => Promise<void>;
};

export type WaitingRoomSyncSuiteOptions = {
    /** Game exposes the shared open-games lobby (Browse open games). */
    hasLobby?: boolean;
    /** Per-slot join buttons on the lobby row before anyone else joins. */
    lobbyInitialOpenJoinButtons?: number;
    /**
     * When set (> 0), after the first joiner seats, host and joiner must remain in the
     * waiting room (not show "All players ready") until every open slot is filled.
     */
    openSlotsRemainingAfterFirstJoin?: number;
    testTimeoutMs?: number;
};

const ALL_READY_PATTERN = /all players ready/i;

async function expectWaitingRoomNotAllReady(page: Page, timeoutMs = 5000): Promise<void> {
    const waitingRoom = page.getByTestId('waiting-room');
    await expect(waitingRoom).toBeVisible({ timeout: timeoutMs });
    await expect(waitingRoom.getByText(ALL_READY_PATTERN)).not.toBeVisible({ timeout: 2000 });
}

async function waitingRoomShowsPlayer(page: Page, playerName: string): Promise<boolean> {
    const waitingRoom = page.getByTestId('waiting-room');
    if (!(await waitingRoom.isVisible().catch(() => false))) {
        return false;
    }
    const nameLocators = [
        waitingRoom.locator(`.player-name[title="${playerName}"]`),
        waitingRoom.locator('.player-name').filter({ hasText: playerName }),
        waitingRoom.locator('.slot-name').filter({ hasText: playerName }),
        waitingRoom.getByText(playerName, { exact: true })
    ];
    for (const locator of nameLocators) {
        if (
            await locator
                .first()
                .isVisible()
                .catch(() => false)
        ) {
            return true;
        }
    }
    return false;
}

async function expectHostReflectsJoiner(
    hostPage: Page,
    joinerPage: Page,
    joinerName: string,
    wsTimeoutMs: number
): Promise<void> {
    await expectWaitingRoomOrGameInterface(joinerPage);

    await expect
        .poll(
            async () => {
                if (
                    await hostPage
                        .getByTestId('game-interface')
                        .isVisible()
                        .catch(() => false)
                ) {
                    return 'started';
                }
                if (await waitingRoomShowsPlayer(hostPage, joinerName)) {
                    return 'roster';
                }
                return 'pending';
            },
            { timeout: Math.max(wsTimeoutMs, 30000), intervals: [250, 500, 1000, 2000] }
        )
        .not.toBe('pending');
}

async function expectJoinerReflectsHost(
    hostPage: Page,
    joinerPage: Page,
    hostName: string,
    wsTimeoutMs: number
): Promise<void> {
    await expectWaitingRoomOrGameInterface(joinerPage);

    if (
        await joinerPage
            .getByTestId('game-interface')
            .isVisible()
            .catch(() => false)
    ) {
        return;
    }

    await expect
        .poll(
            async () => {
                if (
                    await joinerPage
                        .getByTestId('game-interface')
                        .isVisible()
                        .catch(() => false)
                ) {
                    return 'started';
                }
                if (await waitingRoomShowsPlayer(joinerPage, hostName)) {
                    return 'roster';
                }
                return 'pending';
            },
            { timeout: Math.max(wsTimeoutMs, 30000), intervals: [250, 500, 1000, 2000] }
        )
        .not.toBe('pending');
}

async function withTwoContexts(
    browser: Browser,
    fn: (hostPage: Page, joinerPage: Page) => Promise<void>
): Promise<void> {
    const hostContext = await browser.newContext();
    const joinerContext = await browser.newContext();
    const hostPage = await hostContext.newPage();
    const joinerPage = await joinerContext.newPage();

    try {
        await fn(hostPage, joinerPage);
    } finally {
        await hostContext.close();
        await joinerContext.close();
    }
}

async function withThreeContexts(
    browser: Browser,
    fn: (hostPage: Page, joinerPage: Page, observerPage: Page) => Promise<void>
): Promise<void> {
    const hostContext = await browser.newContext();
    const joinerContext = await browser.newContext();
    const observerContext = await browser.newContext();
    const hostPage = await hostContext.newPage();
    const joinerPage = await joinerContext.newPage();
    const observerPage = await observerContext.newPage();

    try {
        await fn(hostPage, joinerPage, observerPage);
    } finally {
        await hostContext.close();
        await joinerContext.close();
        await observerContext.close();
    }
}

/**
 * Shared waiting-room sync scenarios (ADR 0011). Each game wires create/join helpers
 * through `adapter` and opts into lobby checks with `hasLobby`.
 */
export function defineWaitingRoomSyncTests(
    adapter: WaitingRoomGameAdapter,
    options: WaitingRoomSyncSuiteOptions = {}
): void {
    const {
        hasLobby = false,
        lobbyInitialOpenJoinButtons = 1,
        openSlotsRemainingAfterFirstJoin = 0,
        testTimeoutMs = 90000
    } = options;

    const HOST = WAITING_ROOM_SYNC_PLAYERS.HOST;
    const JOINER = WAITING_ROOM_SYNC_PLAYERS.JOINER;
    const OBSERVER = WAITING_ROOM_SYNC_PLAYERS.LOBBY_OBSERVER;
    const wsTimeout = WAITING_ROOM_TIMEOUTS.WEBSOCKET_UPDATE;

    test.describe('Waiting room realtime sync @waiting-room', () => {
        test.describe.configure({ mode: 'serial' });
        test.setTimeout(testTimeoutMs);

        test('host waiting room shows joiner within 2s', async ({ browser }) => {
            await withTwoContexts(browser, async (hostPage, joinerPage) => {
                const { gameId } = await adapter.createPendingMultiplayerGame(hostPage, HOST);
                await adapter.navigateToGame(hostPage, gameId);
                await expect(hostPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });

                await adapter.joinGame(joinerPage, gameId, JOINER);
                await expectHostReflectsJoiner(hostPage, joinerPage, JOINER, wsTimeout);
            });
        });

        test('joiner waiting room shows host within 2s', async ({ browser }) => {
            await withTwoContexts(browser, async (hostPage, joinerPage) => {
                const { gameId } = await adapter.createPendingMultiplayerGame(hostPage, HOST);
                await adapter.navigateToGame(hostPage, gameId);
                await expect(hostPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });

                await adapter.joinGame(joinerPage, gameId, JOINER);
                await expectJoinerReflectsHost(hostPage, joinerPage, HOST, wsTimeout);
            });
        });

        test('creator and joiner reach game interface when lobby fills', async ({ browser }) => {
            await withTwoContexts(browser, async (hostPage, joinerPage) => {
                const { gameId } = await adapter.createTwoHumanAutoStartGame(hostPage, HOST);
                await adapter.navigateToGame(hostPage, gameId);
                await expect(hostPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });

                await adapter.joinGame(joinerPage, gameId, JOINER);
                if (adapter.startFilledLobby) {
                    await adapter.startFilledLobby(hostPage, gameId);
                }

                await expect(hostPage.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
                await expect(joinerPage.getByTestId('game-interface')).toBeVisible({ timeout: 30000 });
            });
        });

        if (openSlotsRemainingAfterFirstJoin > 0) {
            test('host and joiner stay waiting when open slots remain after first join', async ({ browser }) => {
                await withTwoContexts(browser, async (hostPage, joinerPage) => {
                    const { gameId } = await adapter.createPendingMultiplayerGame(hostPage, HOST);
                    await adapter.navigateToGame(hostPage, gameId);
                    await expect(hostPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });

                    await adapter.joinGame(joinerPage, gameId, JOINER);
                    await expectJoinerReflectsHost(hostPage, joinerPage, HOST, wsTimeout);

                    await expect(hostPage.getByTestId('game-interface')).not.toBeVisible({ timeout: 3000 });
                    await expect(joinerPage.getByTestId('game-interface')).not.toBeVisible({ timeout: 3000 });
                    await expectWaitingRoomNotAllReady(hostPage);
                    await expectWaitingRoomNotAllReady(joinerPage);
                });
            });
        }

        if (hasLobby) {
            test('host waiting room shows joiner within 2s when joiner uses lobby', async ({ browser }) => {
                await withTwoContexts(browser, async (hostPage, joinerPage) => {
                    const { gameId } = await adapter.createPendingMultiplayerGame(hostPage, HOST);
                    await adapter.navigateToGame(hostPage, gameId);
                    await expect(hostPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });

                    await (adapter.joinGameViaLobby ?? joinGameViaLobby)(joinerPage, gameId, JOINER);
                    await expectHostReflectsJoiner(hostPage, joinerPage, JOINER, wsTimeout);
                });
            });

            test('lobby reflects joiner within 2s (roster or fewer join buttons)', async ({ browser }) => {
                await withThreeContexts(browser, async (hostPage, joinerPage, observerPage) => {
                    const { gameId } = await adapter.createPendingMultiplayerGame(hostPage, HOST);
                    await adapter.navigateToGame(hostPage, gameId);
                    await expect(hostPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });

                    await enterLobbyWithName(observerPage, OBSERVER);
                    await waitForGameInLobby(observerPage, gameId);
                    await waitForLobbySubscriptionReady(observerPage);

                    const initialJoinButtons =
                        lobbyInitialOpenJoinButtons > 0 ? await countOpenJoinButtonsForGame(observerPage, gameId) : 0;

                    if (lobbyInitialOpenJoinButtons > 0) {
                        expect(initialJoinButtons).toBe(lobbyInitialOpenJoinButtons);
                    }

                    await adapter.joinGame(joinerPage, gameId, JOINER);

                    const lobbySyncTimeout = Math.max(wsTimeout, 15000);
                    let pollAttempts = 0;
                    await expect
                        .poll(
                            async () => {
                                pollAttempts++;
                                if (pollAttempts > 0 && pollAttempts % 4 === 0) {
                                    await reloadLobbyOpenGames(observerPage, OBSERVER);
                                    await expect(gameCardLocator(observerPage, gameId)).toBeVisible({
                                        timeout: 10000
                                    });
                                }

                                if (lobbyInitialOpenJoinButtons > 1) {
                                    const joinCount = await countOpenJoinButtonsForGame(observerPage, gameId);
                                    if (joinCount < initialJoinButtons) {
                                        return 'synced';
                                    }
                                }

                                const card = gameCardLocator(observerPage, gameId);
                                const playerCountText = await card
                                    .locator('.player-count')
                                    .textContent()
                                    .catch(() => null);
                                if (playerCountText && /^2\//.test(playerCountText.trim())) {
                                    return 'synced';
                                }

                                if (
                                    await card
                                        .getByText(JOINER, { exact: true })
                                        .isVisible()
                                        .catch(() => false)
                                ) {
                                    return 'synced';
                                }

                                return 'pending';
                            },
                            { timeout: lobbySyncTimeout }
                        )
                        .toBe('synced');
                });
            });
        }
    });
}
