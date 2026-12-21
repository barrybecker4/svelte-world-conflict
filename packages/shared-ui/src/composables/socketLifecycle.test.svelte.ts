import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { get } from 'svelte/store';
import WaitingRoomShell from '../components/waitingRoom/WaitingRoomShell.svelte';
import { createPendingSlotInfoBuilder } from '../waitingRoom/createPendingSlotInfoBuilder';
import type { PendingGameLike, WaitingRoomAdapter, WaitingRoomCreatorRecord } from '../waitingRoom/types';
import { useLobbyWebSocket } from './useLobbyWebSocket';
import { useWaitingRoomSync, type UseWaitingRoomSyncOptions } from './useWaitingRoomSync';

const config = { workerUrl: 'worker.example' };
const sockets: TestSocket[] = [];

// Exercise the framework's real handshake, callbacks and reconnect timer.
class TestSocket {
    static CONNECTING = 0;
    static OPEN = 1;
    readyState = 0;
    onopen?: () => void;
    onclose?: (event: CloseEvent) => void;
    onerror?: (event: Event) => void;
    onmessage?: (event: MessageEvent) => void;
    sent: unknown[] = [];

    constructor() {
        sockets.push(this);
    }
    send(data: string) {
        this.sent.push(JSON.parse(data));
    }
    async open() {
        this.readyState = TestSocket.OPEN;
        this.onopen?.();
        await vi.advanceTimersByTimeAsync(0);
    }
    close() {
        this.readyState = 3;
        this.onclose?.(new CloseEvent('close', { code: 1006 }));
    }
    push(type: string, gameState?: unknown) {
        this.onmessage?.(new MessageEvent('message', { data: JSON.stringify({ type, gameState }) }));
    }
}

let teardown: () => void;
function setup<T>(create: () => T): T {
    let result!: T;
    teardown = $effect.root(() => {
        result = create();
    });
    flushSync();
    return result;
}

beforeEach(() => {
    sockets.length = 0;
    vi.useFakeTimers();
    vi.stubGlobal('WebSocket', TestSocket);
});

afterEach(() => {
    teardown?.();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('waiting room adapter', () => {
    function renderRoom(
        record: WaitingRoomCreatorRecord | null = null,
        options: { rememberedName?: string; joinMode?: 'single' | 'slots' } = {}
    ) {
        const rememberedName = options.rememberedName ?? 'Lee';
        const snapshot: PendingGameLike = {
            status: 'PENDING',
            players: [{ slotIndex: 0, name: 'Alex' }],
            pendingConfiguration: {
                playerSlots: [
                    { slotIndex: 0, type: 'Set', name: 'Alex' },
                    { slotIndex: 1, type: 'Open' }
                ]
            }
        };
        const onGameStarted = vi.fn();
        const adapter: WaitingRoomAdapter<PendingGameLike> = {
            maxPlayers: 2,
            wsConfig: config,
            storage: {
                loadGameCreator: () => record,
                loadPlayerName: () => rememberedName,
                saveGameCreator: vi.fn(),
                clearGameCreator: vi.fn(),
                savePlayerName: vi.fn()
            },
            game: {
                getGame: vi.fn(async () => snapshot),
                joinGame: vi.fn(async (_id, name, slotIndex) => {
                    const player = { slotIndex: typeof slotIndex === 'number' ? slotIndex : 1, name };
                    snapshot.players!.push(player);
                    return { success: true, player };
                }),
                startGame: vi.fn(),
                leaveGame: vi.fn()
            },
            copy: {
                loadingText: 'Loading',
                joinTitle: 'Join',
                namePlaceholder: 'Name',
                startLabel: 'Start',
                startAnywayLabel: 'Start now',
                startAnywayHint: '',
                leaveLabel: 'Leave'
            },
            settingsLine: () => ({ prefix: 'Mode', text: 'Test' }),
            buildSlotInfo: createPendingSlotInfoBuilder({ maxPlayers: 2, getPlayerColor: () => '#fff' }),
            joinMode: options.joinMode ?? 'single',
            slotLabel: slotIndex => (slotIndex === 0 ? 'Hardware Lead' : 'Node Operator')
        };
        const component = mount(WaitingRoomShell, {
            target: document.body,
            props: { gameId: 'room', initialGame: snapshot, adapter, onGameStarted }
        });
        teardown = () => void unmount(component);
        flushSync();
        return { adapter, onGameStarted, snapshot };
    }

    it('never treats a remembered name or a stale seat record as a participant', async () => {
        const { onGameStarted } = renderRoom({ playerId: '0', playerSlotIndex: 0, playerName: 'Kim', isCreator: true });
        await sockets[0].open();
        expect(sockets[0].sent[0]).not.toHaveProperty('playerId');
        expect(document.querySelector('.current-player')).toBeNull();
        expect(document.querySelector('[data-testid="start-game-btn"]')).toBeNull();
        sockets[0].push('gameStarted');
        flushSync();
        expect(onGameStarted).not.toHaveBeenCalled();
        expect(document.body.textContent).toContain('already started');
    });

    it('uses the seat confirmed by the join response and retains the socket through start', async () => {
        const { adapter, onGameStarted } = renderRoom();
        await sockets[0].open();
        expect(sockets[0].sent[0]).not.toHaveProperty('playerId');
        expect(adapter.game.joinGame).not.toHaveBeenCalled();
        document.querySelector<HTMLButtonElement>('[data-testid="join-game-btn"]')!.click();
        await vi.advanceTimersByTimeAsync(0);
        await sockets[1].open();
        expect(sockets[1].sent[0]).toMatchObject({ playerId: '1' });
        expect(document.querySelector('.current-player')?.textContent).toContain('Lee');
        sockets[1].push('gameStarted');
        flushSync();
        expect(onGameStarted).toHaveBeenCalledOnce();
        expect(sockets).toHaveLength(2);
        expect(sockets[1].readyState).toBe(TestSocket.OPEN);
    });

    it('keeps the preview socket until the last join is confirmed, even when start arrives first', async () => {
        const { adapter, onGameStarted } = renderRoom();
        await sockets[0].open();
        vi.mocked(adapter.game.joinGame).mockImplementationOnce(async () => {
            sockets[0].push('gameStarted');
            expect(onGameStarted).not.toHaveBeenCalled();
            return { success: true, player: { slotIndex: 1, name: 'Lee' }, gameStarted: true };
        });
        document.querySelector<HTMLButtonElement>('[data-testid="join-game-btn"]')!.click();
        await vi.advanceTimersByTimeAsync(0);
        expect(onGameStarted).toHaveBeenCalledOnce();
        expect(sockets).toHaveLength(1);
    });

    it('prompts for a new name when the remembered name is already seated', () => {
        renderRoom(null, { rememberedName: 'Alex' });
        expect(document.body.textContent).toContain('already taken');
        expect(document.querySelector('[data-testid="player-name-input"]')).not.toBeNull();
        expect(document.querySelector('[data-testid="join-game-btn"]')).toBeNull();
        expect(document.querySelector('[data-testid="claim-seat-1"]')).toBeNull();
    });

    it('joins immediately when a visitor clicks an open seat in slots mode', async () => {
        const { adapter, onGameStarted } = renderRoom(null, { joinMode: 'slots' });
        await sockets[0].open();
        expect(document.querySelector('[data-testid="join-game-btn"]')).toBeNull();
        expect(document.body.textContent).toContain('Choose a seat to join.');
        document.querySelector<HTMLButtonElement>('[data-testid="claim-seat-1"]')!.click();
        await vi.advanceTimersByTimeAsync(0);
        expect(adapter.game.joinGame).toHaveBeenCalledOnce();
        expect(adapter.game.joinGame).toHaveBeenCalledWith('room', 'Lee', 1);
        expect(document.querySelector('.current-player')?.textContent).toContain('Lee');
        expect(onGameStarted).not.toHaveBeenCalled();
    });

    it('restores a matching seat and reports a closed room without starting', async () => {
        const { onGameStarted } = renderRoom({
            playerId: '0',
            playerSlotIndex: 0,
            playerName: 'Alex',
            isCreator: true
        });
        await sockets[0].open();
        expect(sockets[0].sent[0]).toMatchObject({ playerId: '0' });
        sockets[0].push('gameUpdate', { status: 'CLOSED' });
        flushSync();
        expect(onGameStarted).not.toHaveBeenCalled();
        expect(document.body.textContent).toContain('room has closed');
        expect(sockets[0].readyState).toBe(3);
    });

    it('surfaces a failed refresh and recovers host controls on the next roster event', async () => {
        const { adapter } = renderRoom({ playerId: '0', playerSlotIndex: 0, playerName: 'Alex', isCreator: false });
        const getGame = vi.mocked(adapter.game.getGame);
        const game = await getGame('room');
        getGame.mockRejectedValueOnce(new Error('Roster unavailable'));
        await sockets[0].open();
        expect(document.querySelector('[role="alert"]')?.textContent).toContain('Roster unavailable');
        expect(document.querySelector('[data-testid="start-game-btn"]')).not.toBeNull();
        getGame.mockResolvedValueOnce({ ...game, hostSlotIndex: 0 });
        sockets[0].push('gameUpdate');
        await vi.advanceTimersByTimeAsync(0);
        expect(document.querySelector('[role="alert"]')).toBeNull();
        expect(document.querySelector('[data-testid="start-game-btn"]')).not.toBeNull();
        expect(sockets).toHaveLength(1);
    });
});

describe('lobby subscription', () => {
    it('reacts to enablement without reconnecting when the enabled view changes', async () => {
        let view = $state('name');
        const onUpdate = vi.fn();
        const lobby = setup(() =>
            useLobbyWebSocket({ config, gameIdentifier: 'test', enabled: () => view !== 'name', onUpdate })
        );
        expect(sockets).toHaveLength(0);
        view = 'home';
        flushSync();
        await sockets[0].open();
        expect(sockets[0].sent[0]).toMatchObject({ gameId: 'lobby-test' });
        expect(lobby.isConnected()).toBe(true);
        expect(onUpdate).toHaveBeenCalledTimes(1);
        view = 'lobby';
        flushSync();
        sockets[0].push('lobbyUpdate');
        expect(onUpdate).toHaveBeenLastCalledWith({ type: 'lobbyUpdate' });
        expect(sockets).toHaveLength(1);
        view = 'name';
        flushSync();
        expect(lobby.isConnected()).toBe(false);
        expect(sockets[0].readyState).toBe(3);
        document.dispatchEvent(new Event('visibilitychange'));
        expect(onUpdate).toHaveBeenCalledTimes(2);
    });

    it('keeps automatic retries after a failed handshake and refreshes once per open', async () => {
        const onUpdate = vi.fn();
        const onError = vi.fn();
        const onConnectionChange = vi.fn();
        const lobby = setup(() =>
            useLobbyWebSocket({ config, gameIdentifier: 'test', onUpdate, onError, onConnectionChange })
        );
        sockets[0].onerror?.(new Event('error'));
        await vi.advanceTimersByTimeAsync(550);
        expect(onError).toHaveBeenCalledExactlyOnceWith(expect.any(Error));
        await sockets[1].open();
        sockets[1].close();
        expect(lobby.isConnected()).toBe(false);
        await vi.advanceTimersByTimeAsync(550);
        await sockets[2].open();
        expect(onUpdate).toHaveBeenCalledTimes(2);
        expect(onConnectionChange.mock.calls).toEqual([[true], [false], [true]]);
    });

    it('reports snapshot rejections and synchronous event errors', async () => {
        const onError = vi.fn();
        const onUpdate = vi
            .fn()
            .mockRejectedValueOnce(new Error('snapshot'))
            .mockImplementation(() => {
                throw new Error('push');
            });
        setup(() => useLobbyWebSocket({ config, gameIdentifier: 'test', onUpdate, onError }));
        await sockets[0].open();
        sockets[0].push('lobbyUpdate');
        await Promise.resolve();
        expect(onError.mock.calls.map(([err]) => err.message)).toEqual(['snapshot', 'push']);
    });
});

describe('waiting room subscription', () => {
    function room(overrides: Partial<UseWaitingRoomSyncOptions> = {}) {
        return setup(() =>
            useWaitingRoomSync({
                gameId: () => 'room',
                wsConfig: config,
                enabled: () => true,
                pollMode: () => 'waiting',
                fetchState: vi.fn(),
                ...overrides
            })
        );
    }

    it('moves from observer to assigned seat, keeps it across start, and follows room changes', async () => {
        let phase = $state('waiting');
        let id = $state('first');
        let seat = $state<string | undefined>();
        const fetchState = vi.fn();
        const sync = room({
            enabled: () => phase === 'waiting' || phase === 'playing',
            gameId: () => id,
            playerId: () => seat,
            fetchState
        });
        await sockets[0].open();
        expect(sockets[0].sent[0]).not.toHaveProperty('playerId');
        expect(fetchState).toHaveBeenCalledTimes(1);
        seat = '0';
        flushSync();
        expect(sockets[0].readyState).toBe(3);
        await sockets[1].open();
        expect(sockets[1].sent[0]).toMatchObject({ gameId: 'first', playerId: '0' });
        phase = 'playing';
        flushSync();
        expect(sockets).toHaveLength(2);
        expect(get(sync.wsConnected)).toBe(true);
        id = 'second';
        flushSync();
        await sockets[2].open();
        expect(sockets[2].sent[0]).toMatchObject({ gameId: 'second', playerId: '0' });
        phase = 'left';
        flushSync();
        expect(get(sync.wsConnected)).toBe(false);
    });

    it('refreshes for roster, start and visibility events but not idle time or playing deltas', async () => {
        let playing = false;
        const fetchState = vi.fn();
        const onGameUpdate = vi.fn();
        const onGameStarted = vi.fn();
        const interval = vi.spyOn(globalThis, 'setInterval');
        room({ fetchState, onGameUpdate, onGameStarted, pollMode: () => (playing ? 'playing' : 'waiting') });
        expect(interval).not.toHaveBeenCalled();
        await sockets[0].open();
        sockets[0].push('gameUpdate', { status: 'PENDING' });
        sockets[0].push('playerJoined');
        sockets[0].push('playerLeft');
        sockets[0].push('gameStarted');
        expect(onGameStarted).toHaveBeenCalledOnce();
        document.dispatchEvent(new Event('visibilitychange'));
        expect(fetchState).toHaveBeenCalledTimes(6);
        playing = true;
        sockets[0].push('gameUpdate', { board: [] });
        expect(onGameUpdate).toHaveBeenLastCalledWith({ board: [] });
        await vi.advanceTimersByTimeAsync(60_000);
        expect(fetchState).toHaveBeenCalledTimes(6);
    });

    it('reports failures, retries immediately and fetches for playing updates without a handler', async () => {
        const onError = vi.fn();
        const fetchState = vi.fn().mockRejectedValueOnce(new Error('refresh failed'));
        const sync = room({ onError, fetchState, pollMode: () => 'playing' });
        await sockets[0].open();
        expect(onError).toHaveBeenCalledExactlyOnceWith(new Error('refresh failed'));
        sockets[0].push('gameUpdate');
        expect(fetchState).toHaveBeenCalledTimes(2);
        sockets[0].close();
        expect(get(sync.wsConnected)).toBe(false);
        await sync.reconnect();
        await vi.advanceTimersByTimeAsync(0);
        await sockets[1].open();
        expect(fetchState).toHaveBeenCalledTimes(3);
        sync.disconnect();
        await vi.advanceTimersByTimeAsync(60_000);
        expect(sockets).toHaveLength(2);
    });

    it('does not report stale failures after switching rooms', async () => {
        let id = $state('first');
        const onError = vi.fn();
        let fail!: (error: Error) => void;
        const pending = new Promise<void>((_, reject) => {
            fail = reject;
        });
        const fetchState = vi.fn().mockReturnValueOnce(pending);
        room({ gameId: () => id, fetchState, onError });
        await sockets[0].open();
        id = 'second';
        flushSync();
        fail(new Error('First room closed'));
        await sockets[1].open();
        expect(onError).not.toHaveBeenCalled();
        expect(fetchState).toHaveBeenCalledTimes(2);
    });
});
