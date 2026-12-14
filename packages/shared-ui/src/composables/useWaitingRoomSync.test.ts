import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
    mockConnect,
    mockDisconnect,
    mockOnConnectionChange,
    mockOnConnected,
    mockOnGameUpdate,
    mockOnGameStarted,
    mockOnPlayerJoined,
    mockOn,
    mockCtorArgs
} = vi.hoisted(() => ({
    mockConnect: vi.fn().mockResolvedValue(undefined),
    mockDisconnect: vi.fn(),
    mockOnConnectionChange: vi.fn(),
    mockOnConnected: vi.fn(),
    mockOnGameUpdate: vi.fn(),
    mockOnGameStarted: vi.fn(),
    mockOnPlayerJoined: vi.fn(),
    mockOn: vi.fn(),
    mockCtorArgs: [] as unknown[][]
}));

vi.mock('multiplayer-framework/client', () => ({
    WebSocketClient: class MockWebSocketClient {
        connected = true;
        constructor(...args: unknown[]) {
            mockCtorArgs.push(args);
        }
        connect = mockConnect;
        disconnect = mockDisconnect;
        onConnectionChange = mockOnConnectionChange;
        onConnected = mockOnConnected;
        onGameUpdate = mockOnGameUpdate;
        onGameStarted = mockOnGameStarted;
        onPlayerJoined = mockOnPlayerJoined;
        on = mockOn;
    }
}));

vi.mock('svelte', () => ({
    onMount: (fn: () => void | (() => void)) => {
        fn();
    }
}));

import { useWaitingRoomSync } from './useWaitingRoomSync';

async function flushPromises() {
    await Promise.resolve();
    await Promise.resolve();
}

describe('useWaitingRoomSync', () => {
    beforeEach(() => {
        mockConnect.mockClear();
        mockDisconnect.mockClear();
        mockOnGameUpdate.mockClear();
        mockOnGameStarted.mockClear();
        mockOnPlayerJoined.mockClear();
        mockOn.mockClear();
        mockCtorArgs.length = 0;
    });

    it('connects and wires roster-related handlers when enabled', async () => {
        const fetchState = vi.fn();
        useWaitingRoomSync({
            gameId: () => 'game-1',
            wsConfig: { workerUrl: 'https://worker.example' } as never,
            enabled: () => true,
            pollMode: () => 'waiting',
            fetchState
        });

        await flushPromises();

        expect(mockConnect).toHaveBeenCalledWith('game-1');
        expect(mockCtorArgs[0]?.[2]).toBe(false);
        expect(mockOnGameUpdate).toHaveBeenCalled();
        expect(mockOnGameStarted).toHaveBeenCalled();
        expect(mockOnPlayerJoined).toHaveBeenCalled();
        expect(mockOn).toHaveBeenCalledWith('playerLeft', expect.any(Function));
    });

    it('refetches once when the tab becomes visible again while connected', async () => {
        const fetchState = vi.fn();
        useWaitingRoomSync({
            gameId: () => 'game-1',
            wsConfig: { workerUrl: 'https://worker.example' } as never,
            enabled: () => true,
            pollMode: () => 'waiting',
            fetchState
        });

        await flushPromises();
        fetchState.mockClear();

        Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
        document.dispatchEvent(new Event('visibilitychange'));
        await flushPromises();

        expect(fetchState).toHaveBeenCalled();
    });

    it('refetches on gameUpdate while waiting even when onGameUpdate is provided', async () => {
        const fetchState = vi.fn();
        const onGameUpdate = vi.fn();
        useWaitingRoomSync({
            gameId: () => 'game-1',
            wsConfig: { workerUrl: 'https://worker.example' } as never,
            enabled: () => true,
            pollMode: () => 'waiting',
            fetchState,
            onGameUpdate
        });

        await flushPromises();

        const gameUpdateHandler = mockOnGameUpdate.mock.calls[0]![0] as (data: unknown) => void;
        gameUpdateHandler({ status: 'PENDING' });

        expect(onGameUpdate).toHaveBeenCalledWith({ status: 'PENDING' });
        expect(fetchState).toHaveBeenCalled();
    });

    it('does not refetch on gameUpdate while playing when onGameUpdate is provided', async () => {
        const fetchState = vi.fn();
        const onGameUpdate = vi.fn();
        useWaitingRoomSync({
            gameId: () => 'game-1',
            wsConfig: { workerUrl: 'https://worker.example' } as never,
            enabled: () => true,
            pollMode: () => 'playing',
            fetchState,
            onGameUpdate
        });

        await flushPromises();

        const gameUpdateHandler = mockOnGameUpdate.mock.calls[0]![0] as (data: unknown) => void;
        fetchState.mockClear();
        gameUpdateHandler({ board: [] });

        expect(onGameUpdate).toHaveBeenCalledWith({ board: [] });
        expect(fetchState).not.toHaveBeenCalled();
    });

    it('does not poll: fetches only on connect and WebSocket events', async () => {
        vi.useFakeTimers();
        try {
            const fetchState = vi.fn();
            useWaitingRoomSync({
                gameId: () => 'game-1',
                wsConfig: { workerUrl: 'https://worker.example' } as never,
                enabled: () => true,
                pollMode: () => 'waiting',
                fetchState
            });

            await vi.advanceTimersByTimeAsync(60_000);

            expect(fetchState).not.toHaveBeenCalled();
        } finally {
            vi.useRealTimers();
        }
    });

    it('refetches on gameUpdate while playing when no onGameUpdate handler is provided', async () => {
        const fetchState = vi.fn();
        useWaitingRoomSync({
            gameId: () => 'game-1',
            wsConfig: { workerUrl: 'https://worker.example' } as never,
            enabled: () => true,
            pollMode: () => 'playing',
            fetchState
        });

        await flushPromises();

        const gameUpdateHandler = mockOnGameUpdate.mock.calls[0]![0] as (data: unknown) => void;
        fetchState.mockClear();
        gameUpdateHandler({ rematchGameId: 'next' });

        expect(fetchState).toHaveBeenCalled();
    });
});
