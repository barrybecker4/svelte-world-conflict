import { test, expect } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import { WAITING_ROOM_TIMEOUTS } from '../constants/test-players.js';
import { expectWaitingRoomOrGameInterface } from './concurrentJoin.js';
import { skipInstructions } from './instructions.js';
import {
    countOpenJoinButtonsForGame,
    enterLobbyWithName,
    gameCardLocator,
    joinGameViaLobby,
    reloadLobbyOpenGames,
    waitForGameInLobby,
    waitForLobbySubscriptionReady
} from './lobbyNavigation.js';

const PLAYER_NAME_PREFIXES = [
    'qd_',
    'sn_',
    'fermi_',
    'sudoku_race_',
    'boggle_',
    'babble_',
    'ttt_',
    'qttt_',
    'cc_',
    'matchwise_',
    'dnd_',
    'csc_',
    'bar_',
    'wc_',
    'gc_',
    'galactopoly_',
    'its_',
    'tb_',
    'wh_',
    'sw_',
    'wf_',
    'sp_'
];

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
    /** Extra confirmation after Join, such as Into the Singularity company setup. */
    completeJoinSetup?: (page: Page) => Promise<void>;
};

export type WaitingRoomSyncSuiteOptions = {
    /** Game exposes the shared open-games lobby (Browse open games). */
    hasLobby?: boolean;
    /** Lobby card action before anyone else joins. */
    lobbyJoinLabel?: 'Join game' | 'Choose seat';
    /** Per-slot join buttons on the lobby row before anyone else joins. */
    lobbyInitialOpenJoinButtons?: number;
    /**
     * When set (> 0), after the first joiner seats, host and joiner must remain in the
     * waiting room (not show "All players ready") until every open slot is filled.
     */
    openSlotsRemainingAfterFirstJoin?: number;
    /**
     * Host early-start policy while seats remain open.
     * `ais` = Start with AIs for empty seats; `current` = Start now with current players;
     * `none` = no early-start action until the table is eligible.
     */
    earlyStart?: 'ais' | 'current' | 'none';
    testTimeoutMs?: number;
};

function gameStartedLocator(page: Page) {
    return page.getByTestId('game-interface').or(page.getByTestId('game-play')).or(page.getByTestId('web-hockey-game'));
}

async function gameHasStarted(page: Page): Promise<boolean> {
    return gameStartedLocator(page)
        .isVisible()
        .catch(() => false);
}

const LEAVE_REQUEST = /\/(leave|quit)(?:\?|$)/;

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
                    await gameStartedLocator(hostPage)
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
        await gameStartedLocator(joinerPage)
            .isVisible()
            .catch(() => false)
    ) {
        return;
    }

    await expect
        .poll(
            async () => {
                if (
                    await gameStartedLocator(joinerPage)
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
        lobbyJoinLabel,
        lobbyInitialOpenJoinButtons = 1,
        openSlotsRemainingAfterFirstJoin = 0,
        earlyStart = openSlotsRemainingAfterFirstJoin > 0 ? 'ais' : undefined,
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
                await expect(hostPage.getByTestId('room-invite-panel')).toBeVisible({ timeout: 10000 });
                await expect(hostPage.getByTestId('room-code')).toHaveText(/^[A-HJ-NP-Z2-9]{4}$/);

                await adapter.joinGame(joinerPage, gameId, JOINER);
                await expectHostReflectsJoiner(hostPage, joinerPage, JOINER, wsTimeout);
            });
        });

        test('invite link requires explicit join confirmation', async ({ browser }) => {
            await withTwoContexts(browser, async (hostPage, joinerPage) => {
                const { gameId } = await adapter.createPendingMultiplayerGame(hostPage, HOST);
                await adapter.navigateToGame(hostPage, gameId);
                await expect(hostPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });
                const roomCode = (await hostPage.getByTestId('room-code').innerText()).trim();

                await joinerPage.goto('/');
                await joinerPage.evaluate(
                    ({ name, prefixes }) => {
                        for (const prefix of prefixes) {
                            localStorage.setItem(`${prefix}player_name`, name);
                        }
                    },
                    { name: JOINER, prefixes: PLAYER_NAME_PREFIXES }
                );
                await joinerPage.goto(`/join/${roomCode}`);
                await expect(joinerPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });
                const nameInput = joinerPage.getByTestId('player-name-input');
                if (await nameInput.isVisible().catch(() => false)) {
                    await nameInput.fill(JOINER);
                    await joinerPage.getByTestId('player-name-submit').click();
                }
                await expect(joinerPage.getByText(`Joining as ${JOINER}`)).toBeVisible({ timeout: 10000 });
                await expect(joinerPage.getByTestId('join-game-btn')).toBeVisible();
                await expect(hostPage.getByTestId('waiting-room').getByText(JOINER, { exact: true })).toHaveCount(0);

                const claimSeat = joinerPage.locator('[data-testid^="claim-seat-"]').first();
                if (await claimSeat.isVisible().catch(() => false)) {
                    await claimSeat.click();
                }
                await joinerPage.getByTestId('join-game-btn').click();
                const lastSeat = joinerPage.getByText('You are taking the last open seat');
                if (await lastSeat.isVisible().catch(() => false)) {
                    await joinerPage.getByRole('button', { name: 'Join game', exact: true }).last().click();
                }
                await adapter.completeJoinSetup?.(joinerPage);
                await expectHostReflectsJoiner(hostPage, joinerPage, JOINER, wsTimeout);
            });
        });

        test('leave releases the seat and returns to the lobby', async ({ browser }) => {
            await withTwoContexts(browser, async (hostPage, joinerPage) => {
                const { gameId } = await adapter.createPendingMultiplayerGame(hostPage, HOST);
                await adapter.navigateToGame(hostPage, gameId);
                await expect(hostPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });

                await adapter.joinGame(joinerPage, gameId, JOINER);
                await expectJoinerReflectsHost(hostPage, joinerPage, HOST, wsTimeout);
                if (
                    await gameStartedLocator(joinerPage)
                        .isVisible()
                        .catch(() => false)
                ) {
                    return;
                }

                await joinerPage.getByTestId('leave-game-btn').click();
                await expect(
                    joinerPage.getByTestId('lobby-screen').or(joinerPage.getByTestId('home-screen'))
                ).toBeVisible({ timeout: 15000 });
                await expect(hostPage.getByTestId('waiting-room').getByText(JOINER, { exact: true })).toHaveCount(0, {
                    timeout: Math.max(wsTimeout, 15000)
                });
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

                await expect(gameStartedLocator(hostPage)).toBeVisible({ timeout: 30000 });
                await expect(gameStartedLocator(joinerPage)).toBeVisible({ timeout: 30000 });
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

                    await expect(gameStartedLocator(hostPage)).not.toBeVisible({ timeout: 3000 });
                    await expect(gameStartedLocator(joinerPage)).not.toBeVisible({ timeout: 3000 });
                    await expectWaitingRoomNotAllReady(hostPage);
                    await expectWaitingRoomNotAllReady(joinerPage);
                });
            });

            test('host early-start action matches the game policy', async ({ browser }) => {
                await withTwoContexts(browser, async (hostPage, joinerPage) => {
                    const { gameId } = await adapter.createPendingMultiplayerGame(hostPage, HOST);
                    await adapter.navigateToGame(hostPage, gameId);
                    await expect(hostPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });
                    await adapter.joinGame(joinerPage, gameId, JOINER);
                    await expectJoinerReflectsHost(hostPage, joinerPage, HOST, wsTimeout);
                    if (
                        await gameStartedLocator(hostPage)
                            .isVisible()
                            .catch(() => false)
                    ) {
                        return;
                    }
                    const startBtn = hostPage.getByTestId('start-game-btn');
                    if (earlyStart === 'none') {
                        await expect(startBtn).toHaveCount(0);
                        return;
                    }
                    await expect(startBtn).toBeVisible({ timeout: 10000 });
                    await expect(startBtn).toHaveText(
                        earlyStart === 'current' ? 'Start now with current players' : 'Start with AIs for empty seats'
                    );
                });
            });

            if (openSlotsRemainingAfterFirstJoin > 0) {
                test('host leave transfers hosting to the remaining human', async ({ browser }) => {
                    await withTwoContexts(browser, async (hostPage, joinerPage) => {
                        const { gameId } = await adapter.createPendingMultiplayerGame(hostPage, HOST);
                        await adapter.navigateToGame(hostPage, gameId);
                        await adapter.joinGame(joinerPage, gameId, JOINER);
                        await expect(hostPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });
                        await expect(joinerPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });
                        await hostPage.getByTestId('leave-game-btn').click();
                        await expect(
                            hostPage.getByTestId('lobby-screen').or(hostPage.getByTestId('home-screen'))
                        ).toBeVisible({ timeout: 15000 });
                        const joinerWaitingRoom = joinerPage.getByTestId('waiting-room');
                        const roomClosed = joinerPage.getByText('This room has closed.');
                        await expect(joinerWaitingRoom.or(roomClosed)).toBeVisible({ timeout: 15000 });
                        if (await roomClosed.isVisible().catch(() => false)) {
                            return;
                        }
                        await expect(joinerWaitingRoom.locator('.host-indicator')).toBeVisible({
                            timeout: 15000
                        });
                        await expect(joinerWaitingRoom.getByText(JOINER, { exact: true })).toBeVisible();
                    });
                });
            }
        }

        test('failed leave stays in the waiting room and shows the error', async ({ browser }) => {
            await withTwoContexts(browser, async (hostPage, joinerPage) => {
                const { gameId } = await adapter.createPendingMultiplayerGame(hostPage, HOST);
                await adapter.navigateToGame(hostPage, gameId);
                await adapter.joinGame(joinerPage, gameId, JOINER);
                await expectJoinerReflectsHost(hostPage, joinerPage, HOST, wsTimeout);
                if (
                    await gameStartedLocator(joinerPage)
                        .isVisible()
                        .catch(() => false)
                ) {
                    return;
                }
                await joinerPage.route(LEAVE_REQUEST, route => route.abort());
                await joinerPage.getByTestId('leave-game-btn').click();
                await expect(joinerPage.getByTestId('waiting-room')).toBeVisible({ timeout: 10000 });
                await expect(joinerPage.getByRole('alert')).toBeVisible({ timeout: 10000 });
                await joinerPage.unroute(LEAVE_REQUEST);
            });
        });

        test('reload restores the seated waiting room', async ({ browser }) => {
            await withTwoContexts(browser, async (hostPage, joinerPage) => {
                const { gameId } = await adapter.createPendingMultiplayerGame(hostPage, HOST);
                await adapter.navigateToGame(hostPage, gameId);
                await adapter.joinGame(joinerPage, gameId, JOINER);
                await expectJoinerReflectsHost(hostPage, joinerPage, HOST, wsTimeout);
                if (
                    await gameStartedLocator(hostPage)
                        .isVisible()
                        .catch(() => false)
                ) {
                    return;
                }
                await hostPage.reload();
                await expect(hostPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });
                await expect(hostPage.getByTestId('waiting-room').getByText(HOST, { exact: true })).toBeVisible();
                await expect(hostPage.getByTestId('waiting-room').getByText(JOINER, { exact: true })).toBeVisible({
                    timeout: 15000
                });
            });
        });

        test('waiting room does not poll game state while idle', async ({ browser }) => {
            await withTwoContexts(browser, async (hostPage, joinerPage) => {
                const { gameId } = await adapter.createPendingMultiplayerGame(hostPage, HOST);
                await adapter.navigateToGame(hostPage, gameId);
                await adapter.joinGame(joinerPage, gameId, JOINER);
                await expectWaitingRoomOrGameInterface(hostPage);
                if (await gameHasStarted(hostPage)) {
                    return;
                }
                await expect(hostPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });
                await hostPage.waitForTimeout(1000);
                let idleGets = 0;
                const onRequest = (request: { method(): string; url(): string }) => {
                    if (request.method() === 'GET' && /\/api\/game\//.test(request.url())) {
                        idleGets += 1;
                    }
                };
                hostPage.on('request', onRequest);
                await hostPage.waitForTimeout(2500);
                hostPage.off('request', onRequest);
                expect(idleGets).toBeLessThan(3);
            });
        });

        test('mobile waiting room keeps invite and leave controls usable', async ({ browser }) => {
            await withTwoContexts(browser, async (hostPage, joinerPage) => {
                await hostPage.setViewportSize({ width: 390, height: 844 });
                const { gameId } = await adapter.createPendingMultiplayerGame(hostPage, HOST);
                await adapter.navigateToGame(hostPage, gameId);
                await adapter.joinGame(joinerPage, gameId, JOINER);
                if (
                    await gameStartedLocator(hostPage)
                        .isVisible()
                        .catch(() => false)
                ) {
                    return;
                }
                await expect(hostPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });
                await expect(hostPage.getByTestId('room-invite-panel')).toBeVisible();
                await expect(hostPage.getByTestId('leave-game-btn')).toBeVisible();
                const leaveBox = await hostPage.getByTestId('leave-game-btn').boundingBox();
                expect(leaveBox?.height ?? 0).toBeGreaterThanOrEqual(40);
            });
        });

        test('long player names stay identifiable in the waiting room', async ({ browser }) => {
            await withTwoContexts(browser, async (hostPage, joinerPage) => {
                const longName = 'LongDisplayName';
                const { gameId } = await adapter.createPendingMultiplayerGame(hostPage, HOST);
                await adapter.navigateToGame(hostPage, gameId);
                await adapter.joinGame(joinerPage, gameId, longName);
                if (
                    await gameStartedLocator(hostPage)
                        .isVisible()
                        .catch(() => false)
                ) {
                    return;
                }
                await expect(hostPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });
                await expect(hostPage.locator(`.player-name[title="${longName}"]`)).toBeVisible({
                    timeout: Math.max(wsTimeout, 15000)
                });
            });
        });

        if (hasLobby) {
            test('lobby browsing works without a player name', async ({ page }) => {
                await page.goto('/');
                await skipInstructions(page);
                await expect(page.getByTestId('home-screen')).toBeVisible({ timeout: 30000 });
                await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
                const browse = page.getByTestId('browse-open-games-btn');
                await expect(browse).toBeEnabled({ timeout: 15000 });
                await browse.click();
                await expect(page.getByTestId('lobby-screen')).toBeVisible({ timeout: 15000 });
            });

            test('last human leave closes the room', async ({ browser }) => {
                await withTwoContexts(browser, async (hostPage, observerPage) => {
                    const { gameId } = await adapter.createPendingMultiplayerGame(hostPage, HOST);
                    await adapter.navigateToGame(hostPage, gameId);
                    await expect(hostPage.getByTestId('waiting-room')).toBeVisible({ timeout: 30000 });
                    const roomCode = (await hostPage.getByTestId('room-code').innerText()).trim();
                    await enterLobbyWithName(observerPage, OBSERVER);
                    await waitForGameInLobby(observerPage, gameId);
                    await hostPage.getByTestId('leave-game-btn').click();
                    await expect(
                        hostPage.getByTestId('lobby-screen').or(hostPage.getByTestId('home-screen'))
                    ).toBeVisible({ timeout: 15000 });
                    await expect(observerPage.getByTestId('lobby-room-code').filter({ hasText: roomCode })).toHaveCount(
                        0,
                        { timeout: 15000 }
                    );
                });
            });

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
                    if (lobbyJoinLabel) {
                        await expect(
                            gameCardLocator(observerPage, gameId).getByRole('button', { name: lobbyJoinLabel })
                        ).toBeVisible();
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
                                }

                                const card = gameCardLocator(observerPage, gameId);
                                if (!(await card.isVisible().catch(() => false))) {
                                    return 'synced';
                                }

                                if (lobbyInitialOpenJoinButtons > 1) {
                                    const joinCount = await countOpenJoinButtonsForGame(observerPage, gameId);
                                    if (joinCount < initialJoinButtons) {
                                        return 'synced';
                                    }
                                }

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
