import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
    const socketInstances: Array<{
        emit: (name: string) => void;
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

        onPlayerJoined(callback: () => void): void {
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

        emit(name: string): void {
            this.callbacks[name]?.();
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

vi.mock('$lib/composables/waitingRoomApi', () => ({
    fetchWaitingRoomGame: mocks.fetchWaitingRoomGame,
    startWaitingRoomGame: mocks.startWaitingRoomGame,
    leaveWaitingRoomGame: mocks.leaveWaitingRoomGame
}));

vi.mock('$lib/composables/waiting-room/waitingRoomCreator', () => ({
    loadWaitingRoomCreator: mocks.loadWaitingRoomCreator,
    clearWaitingRoomCreator: mocks.clearWaitingRoomCreator
}));

vi.mock('$lib/client/websocket/GameWebSocketClient', () => ({
    GameWebSocketClient: mocks.MockGameWebSocketClient
}));

vi.mock('multiplayer-framework/shared', () => ({
    logger: mocks.logger
}));

import { useWaitingRoom } from '../useWaitingRoom';

describe('useWaitingRoom', () => {
    beforeEach(() => {
        mocks.fetchWaitingRoomGame.mockReset();
        mocks.startWaitingRoomGame.mockReset();
        mocks.leaveWaitingRoomGame.mockReset();
        mocks.loadWaitingRoomCreator.mockReset();
        mocks.clearWaitingRoomCreator.mockReset();
        mocks.logger.warn.mockReset();
        mocks.logger.error.mockReset();
        mocks.socketInstances.length = 0;

        vi.stubGlobal(
            'CustomEvent',
            class CustomEvent<T> {
                detail: T;

                constructor(_name: string, init: { detail: T }) {
                    this.detail = init.detail;
                }
            }
        );
    });

    function createComposable() {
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
            dispatch,
            getOngameStarted: () => onGameStarted,
            getOngameLeft: () => onGameLeft,
            setGame: (value) => {
                game = value;
            },
            setLoading: (value) => {
                loading = value;
            },
            setError: (value) => {
                error = value;
            },
            setIsConnected: (value) => {
                isConnected = value;
            },
            setCurrentPlayerId: (value) => {
                currentPlayerId = value;
            },
            setIsCreator: (value) => {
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
