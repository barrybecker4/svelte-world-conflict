import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installCustomEventStub, resetWaitingRoomMocks } from './support/waitingRoomTestSupport';

const mocks = vi.hoisted(() => {
    const socketInstances: Array<{
        emit: (name: string, data?: unknown) => void;
    }> = [];

    class MockGameWebSocketClient {
        connect = vi.fn(async (gameId: string) => {
            this.connectedGameId = gameId;
            this.callbacks.connected?.();
        });

        disconnect = vi.fn(() => {
            this.callbacks.disconnected?.();
        });

        callbacks: Record<string, (...args: unknown[]) => void> = {};
        connectedGameId: string | null = null;

        constructor(public readonly playerId?: string) {
            socketInstances.push(this);
        }

        onGameStarted(callback: () => void): void {
            this.callbacks.gameStarted = callback;
        }

        onGameUpdate(callback: (data: unknown) => void): void {
            this.callbacks.gameUpdate = callback;
        }

        onPlayerJoined(callback: (data?: unknown) => void): void {
            this.callbacks.playerJoined = callback;
        }

        on(messageType: string, callback: () => void): void {
            this.callbacks[messageType] = callback;
        }

        onConnected(callback: () => void): void {
            this.callbacks.connected = callback;
        }

        onDisconnected(callback: () => void): void {
            this.callbacks.disconnected = callback;
        }

        onError(callback: () => void): void {
            this.callbacks.error = callback;
        }

        emit(name: string, data?: unknown): void {
            this.callbacks[name]?.(data);
        }
    }

    return {
        fetchWaitingRoomGame: vi.fn(),
        startWaitingRoomGame: vi.fn(),
        leaveWaitingRoomGame: vi.fn(),
        loadWaitingRoomCreator: vi.fn(),
        clearWaitingRoomCreator: vi.fn(),
        logger: {
            warn: vi.fn(),
            error: vi.fn()
        },
        socketInstances,
        MockGameWebSocketClient
    };
});

vi.mock('#lib/composables/waitingRoomApi.js', () => ({
    fetchWaitingRoomGame: mocks.fetchWaitingRoomGame,
    startWaitingRoomGame: mocks.startWaitingRoomGame,
    leaveWaitingRoomGame: mocks.leaveWaitingRoomGame
}));

vi.mock('#lib/composables/waiting-room/waitingRoomCreator.js', () => ({
    loadWaitingRoomCreator: mocks.loadWaitingRoomCreator,
    clearWaitingRoomCreator: mocks.clearWaitingRoomCreator
}));

vi.mock('#lib/client/websocket/GameWebSocketClient.js', () => ({
    GameWebSocketClient: mocks.MockGameWebSocketClient
}));

vi.mock('multiplayer-framework/shared', () => ({
    logger: mocks.logger
}));

import { useWaitingRoom } from '../useWaitingRoom';

describe('useWaitingRoom', () => {
    beforeEach(() => {
        resetWaitingRoomMocks(mocks);
        installCustomEventStub();
    });

    function createComposable(spectate = false) {
        let game: unknown = null;
        let loading = false;
        let error: string | null = null;
        let isConnected = false;
        let currentPlayerId: number | null = null;
        let isCreator = false;
        const dispatch = vi.fn();
        const onGameStarted = vi.fn();
        const onGameLeft = vi.fn();

        const waitingRoom = useWaitingRoom({
            getGameId: () => 'game-1',
            getSpectate: () => spectate,
            getGame: () => game as never,
            dispatch,
            getOngameStarted: () => onGameStarted,
            getOngameLeft: () => onGameLeft,
            setGame: value => {
                game = value;
            },
            setLoading: value => {
                loading = value;
            },
            setError: value => {
                error = value;
            },
            setIsConnected: value => {
                isConnected = value;
            },
            setCurrentPlayerId: value => {
                currentPlayerId = value;
            },
            setIsCreator: value => {
                isCreator = value;
            }
        });

        return {
            waitingRoom,
            dispatch,
            onGameStarted,
            onGameLeft,
            getState: () => ({
                game,
                loading,
                error,
                isConnected,
                currentPlayerId,
                isCreator
            })
        };
    }

    it('fires gameStarted once when start succeeds and refresh later reports ACTIVE', async () => {
        mocks.loadWaitingRoomCreator.mockReturnValue({
            playerId: 'player-1',
            playerSlotIndex: 2,
            isCreator: true
        });
        mocks.startWaitingRoomGame.mockResolvedValue({ status: 'ACTIVE' });
        mocks.fetchWaitingRoomGame.mockResolvedValue({ status: 'ACTIVE', players: [] });

        const subject = createComposable();
        await subject.waitingRoom.handleStartGame();
        await subject.waitingRoom.refreshGame();

        expect(subject.dispatch).toHaveBeenCalledTimes(1);
        expect(subject.dispatch).toHaveBeenCalledWith('gameStarted', { gameId: 'game-1' });
        expect(subject.onGameStarted).toHaveBeenCalledTimes(1);
        expect(subject.getState().error).toBeNull();
        expect(subject.getState().loading).toBe(false);
    });

    it('fails fast when start does not return ACTIVE', async () => {
        mocks.startWaitingRoomGame.mockResolvedValue({ status: 'PENDING' });

        const subject = createComposable();
        await subject.waitingRoom.handleStartGame();

        expect(subject.dispatch).not.toHaveBeenCalled();
        expect(subject.getState().error).toBe('Game did not enter ACTIVE state');
    });

    it('keeps connection state in sync during mount and disconnect', async () => {
        mocks.loadWaitingRoomCreator.mockReturnValue({
            playerId: 'player-1',
            playerSlotIndex: 1,
            isCreator: true
        });
        mocks.fetchWaitingRoomGame.mockResolvedValue({ status: 'PENDING', players: [] });

        const subject = createComposable();
        await subject.waitingRoom.mount();

        expect(subject.getState().isConnected).toBe(true);
        expect(subject.getState().currentPlayerId).toBe(1);
        expect(subject.getState().isCreator).toBe(true);

        mocks.socketInstances[0].emit('disconnected');
        expect(subject.getState().isConnected).toBe(false);

        subject.waitingRoom.destroy();
    });

    it('refreshes once per connect or roster event and never while idle', async () => {
        vi.useFakeTimers();
        const subject = createComposable();
        try {
            mocks.fetchWaitingRoomGame.mockResolvedValue({ status: 'PENDING', players: [] });
            await subject.waitingRoom.mount();
            expect(mocks.fetchWaitingRoomGame).toHaveBeenCalledTimes(1);
            const socket = mocks.socketInstances[0];
            socket.emit('gameUpdate');
            socket.emit('playerJoined');
            socket.emit('playerLeft');
            socket.emit('disconnected');
            socket.emit('connected');
            await vi.advanceTimersByTimeAsync(60_000);
            expect(mocks.fetchWaitingRoomGame).toHaveBeenCalledTimes(5);
        } finally {
            subject.waitingRoom.destroy();
            vi.useRealTimers();
        }
    });

    it('surfaces refresh and connection errors until recovery and ignores late responses', async () => {
        const subject = createComposable();
        mocks.fetchWaitingRoomGame.mockRejectedValueOnce(new Error('Snapshot failed'));
        await subject.waitingRoom.mount();
        expect(subject.getState().error).toBe('Snapshot failed');
        const socket = mocks.socketInstances[0];
        mocks.fetchWaitingRoomGame.mockResolvedValue({ status: 'PENDING', players: [] });
        socket.emit('gameUpdate');
        await Promise.resolve();
        expect(subject.getState().error).toBeNull();
        socket.emit('error', 'Socket failed');
        expect(subject.getState().error).toBe('Socket failed');
        socket.emit('connected');
        expect(subject.getState().error).toBeNull();
        socket.emit('gameUpdate', { status: 'CLOSED' });
        await Promise.resolve();
        expect(subject.getState().game).toBeNull();
        expect(subject.getState().error).toContain('closed');
        expect(subject.getState().isConnected).toBe(false);
        expect(subject.onGameStarted).not.toHaveBeenCalled();
    });

    it('stays in the room when leave fails', async () => {
        mocks.loadWaitingRoomCreator.mockReturnValue({ playerId: 'player-1', playerSlotIndex: 0, isCreator: true });
        mocks.leaveWaitingRoomGame.mockResolvedValue({ error: 'Leave failed' });
        const subject = createComposable();
        await subject.waitingRoom.handleLeaveGame();
        expect(subject.getState().error).toBe('Leave failed');
        expect(subject.onGameLeft).not.toHaveBeenCalled();
        expect(mocks.clearWaitingRoomCreator).not.toHaveBeenCalled();
    });

    it('receives host transfer and last-human closure without resubscribing', async () => {
        mocks.loadWaitingRoomCreator.mockReturnValue({ playerId: 'player-2', playerSlotIndex: 2, isCreator: false });
        mocks.fetchWaitingRoomGame.mockResolvedValueOnce({ status: 'PENDING', hostSlotIndex: 0, players: [] });
        const subject = createComposable();
        await subject.waitingRoom.mount();
        expect(subject.getState().isCreator).toBe(false);
        mocks.fetchWaitingRoomGame.mockResolvedValueOnce({ status: 'PENDING', hostSlotIndex: 2, players: [] });
        mocks.socketInstances[0].emit('gameUpdate');
        await Promise.resolve();
        expect(subject.getState().isCreator).toBe(true);
        expect(mocks.socketInstances).toHaveLength(1);
        mocks.socketInstances[0].emit('gameUpdate', { status: 'COMPLETED', players: [] });
        expect(subject.getState().error).toContain('closed');
        expect(subject.getState().isCreator).toBe(false);
        expect(subject.getState().isConnected).toBe(false);
    });

    it('keeps invitees in preview when another player starts and leaves without releasing a seat', async () => {
        mocks.loadWaitingRoomCreator.mockReturnValue({ playerId: null, playerSlotIndex: null, isCreator: false });
        mocks.fetchWaitingRoomGame.mockResolvedValue({ status: 'PENDING', players: [] });
        const subject = createComposable();
        await subject.waitingRoom.mount();
        mocks.socketInstances[0].emit('gameStarted');
        expect(subject.onGameStarted).not.toHaveBeenCalled();
        expect(subject.getState().error).toContain('already started');
        await subject.waitingRoom.handleLeaveGame();
        expect(mocks.leaveWaitingRoomGame).not.toHaveBeenCalled();
        expect(subject.onGameLeft).toHaveBeenCalledOnce();
        subject.waitingRoom.destroy();
    });

    it('keeps explicit spectator links read-only even with a stored participant', async () => {
        mocks.fetchWaitingRoomGame.mockResolvedValue({ status: 'PENDING', players: [] });
        const subject = createComposable(true);
        await subject.waitingRoom.mount();
        expect(mocks.loadWaitingRoomCreator).not.toHaveBeenCalled();
        mocks.socketInstances[0].emit('gameStarted');
        expect(subject.onGameStarted).toHaveBeenCalledOnce();
        await subject.waitingRoom.handleLeaveGame();
        expect(mocks.leaveWaitingRoomGame).not.toHaveBeenCalled();
        subject.waitingRoom.destroy();
    });

    it('clears creator info on successful leave and fires gameLeft', async () => {
        mocks.loadWaitingRoomCreator.mockReturnValue({
            playerId: 'player-1',
            playerSlotIndex: 0,
            isCreator: true
        });
        mocks.leaveWaitingRoomGame.mockResolvedValue(null);

        const subject = createComposable();
        await subject.waitingRoom.handleLeaveGame();

        expect(mocks.clearWaitingRoomCreator).toHaveBeenCalledWith('game-1');
        expect(subject.dispatch).toHaveBeenCalledWith('gameLeft');
        expect(subject.onGameLeft).toHaveBeenCalledTimes(1);
    });
});
