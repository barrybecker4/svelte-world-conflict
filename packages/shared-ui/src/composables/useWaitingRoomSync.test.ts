import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockConnect = vi.fn().mockResolvedValue(undefined);
const mockDisconnect = vi.fn();
const mockOnConnectionChange = vi.fn();
const mockOnConnected = vi.fn();
const mockOnGameUpdate = vi.fn();
const mockOnGameStarted = vi.fn();
const mockOnPlayerJoined = vi.fn();
const mockOn = vi.fn();

vi.mock('multiplayer-framework/client', () => ({
    WebSocketClient: vi.fn().mockImplementation(() => ({
        connect: mockConnect,
        disconnect: mockDisconnect,
        onConnectionChange: mockOnConnectionChange,
        onConnected: mockOnConnected,
        onGameUpdate: mockOnGameUpdate,
        onGameStarted: mockOnGameStarted,
        onPlayerJoined: mockOnPlayerJoined,
        on: mockOn
    }))
}));

vi.mock('svelte', () => ({
    onMount: (fn: () => void) => fn(),
    onDestroy: (_fn: () => void) => {}
}));

import { useWaitingRoomSync } from './useWaitingRoomSync';

describe('useWaitingRoomSync', () => {
    beforeEach(() => {
        mockConnect.mockClear();
        mockDisconnect.mockClear();
        mockOnGameUpdate.mockClear();
        mockOnGameStarted.mockClear();
        mockOnPlayerJoined.mockClear();
        mockOn.mockClear();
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

        await Promise.resolve();

        expect(mockConnect).toHaveBeenCalledWith('game-1');
        expect(mockOnGameUpdate).toHaveBeenCalled();
        expect(mockOnGameStarted).toHaveBeenCalled();
        expect(mockOnPlayerJoined).toHaveBeenCalled();
        expect(mockOn).toHaveBeenCalledWith('playerLeft', expect.any(Function));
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

        await Promise.resolve();

        const gameUpdateHandler = mockOnGameUpdate.mock.calls[0][0] as (data: unknown) => void;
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

        await Promise.resolve();

        const gameUpdateHandler = mockOnGameUpdate.mock.calls[0][0] as (data: unknown) => void;
        fetchState.mockClear();
        gameUpdateHandler({ board: [] });

        expect(onGameUpdate).toHaveBeenCalledWith({ board: [] });
        expect(fetchState).not.toHaveBeenCalled();
    });
});
