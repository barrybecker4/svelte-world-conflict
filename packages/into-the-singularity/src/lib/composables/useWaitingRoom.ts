import { logger } from 'multiplayer-framework/shared';
import { GameWebSocketClient } from '$lib/client/websocket/GameWebSocketClient';
import {
    fetchWaitingRoomGame,
    startWaitingRoomGame,
    leaveWaitingRoomGame
} from '$lib/composables/waitingRoomApi';
import { fireWaitingRoomLeft, fireWaitingRoomStarted } from '$lib/composables/waiting-room/waitingRoomEvents';
import {
    loadWaitingRoomCreator,
    clearWaitingRoomCreator
} from '$lib/composables/waiting-room/waitingRoomCreator';
import { registerWaitingRoomConnectionHandlers } from '$lib/composables/waiting-room/waitingRoomConnection';
import { startWaitingRoomPolling } from '$lib/composables/waiting-room/waitingRoomPolling';
import type { WaitingRoomGame } from '$lib/composables/waiting-room/waitingRoomTypes';

export type { WaitingRoomGame };

export interface UseWaitingRoomParams {
    getGameId: () => string;
    dispatch: (event: string, detail?: unknown) => void;
    getOngameStarted?: () => ((event: CustomEvent<{ gameId: string }>) => void) | undefined;
    getOngameLeft?: () => (() => void) | undefined;
    setGame: (game: WaitingRoomGame | null) => void;
    setLoading: (value: boolean) => void;
    setError: (value: string | null) => void;
    setIsConnected: (value: boolean) => void;
    setCurrentPlayerId: (value: number | null) => void;
    setIsCreator: (value: boolean) => void;
}

export interface UseWaitingRoomReturn {
    refreshGame: () => Promise<void>;
    handleStartGame: () => Promise<void>;
    handleLeaveGame: () => Promise<void>;
    mount: () => Promise<void>;
    destroy: () => void;
}

function requireActiveWaitingRoomStatus(status: string | undefined): void {
    if (status === 'ACTIVE') return;
    throw new Error('Game did not enter ACTIVE state');
}

export function useWaitingRoom(params: UseWaitingRoomParams): UseWaitingRoomReturn {
    const {
        getGameId,
        dispatch,
        getOngameStarted,
        getOngameLeft,
        setGame,
        setLoading,
        setError,
        setIsConnected,
        setCurrentPlayerId,
        setIsCreator
    } = params;

    let stopPolling: (() => void) | null = null;
    let webSocketClient: GameWebSocketClient | null = null;
    let hasStarted = false;

    function notifyGameStarted(): void {
        if (hasStarted) return;
        hasStarted = true;
        fireWaitingRoomStarted(dispatch, getGameId(), getOngameStarted);
    }

    function notifyGameLeft(): void {
        fireWaitingRoomLeft(dispatch, getOngameLeft);
    }

    function updateConnectionState(isConnected: boolean): void {
        setIsConnected(isConnected);
    }

    async function refreshGame(): Promise<void> {
        const gameId = getGameId();
        try {
            const data = await fetchWaitingRoomGame(gameId);
            if (data.status === 'ACTIVE') {
                notifyGameStarted();
                return;
            }
            setGame(data);
        } catch (error) {
            logger.warn('Failed to refresh game:', error);
        }
    }

    async function handleStartGame(): Promise<void> {
        const gameId = getGameId();
        setLoading(true);
        setError(null);
        try {
            const result = await startWaitingRoomGame(gameId);
            requireActiveWaitingRoomStatus(result.status);
            notifyGameStarted();
        } catch (error) {
            logger.error('[WaitingRoom] Start game error:', error);
            const message = error instanceof Error ? error.message : 'Failed to start game';
            setError(message);
        } finally {
            setLoading(false);
        }
    }

    async function handleLeaveGame(): Promise<void> {
        const gameId = getGameId();
        const creator = loadWaitingRoomCreator(gameId);
        const playerId = creator.playerId;
        if (!playerId) {
            notifyGameLeft();
            return;
        }

        try {
            const leaveResult = await leaveWaitingRoomGame(gameId, playerId);
            if (leaveResult == null) clearWaitingRoomCreator(gameId);
            if (leaveResult?.error) {
                logger.warn('Failed to leave game:', leaveResult.error);
            }
        } catch (error) {
            logger.error('Failed to leave game:', error);
        } finally {
            notifyGameLeft();
        }
    }

    function applyCreatorInfo(): void {
        const gameId = getGameId();
        const creator = loadWaitingRoomCreator(gameId);
        setCurrentPlayerId(creator.playerSlotIndex);
        setIsCreator(creator.isCreator);
    }

    function setupWebSocketHandlers(): void {
        if (!webSocketClient) return;
        registerWaitingRoomConnectionHandlers(webSocketClient, {
            onGameStarted: () => {
                notifyGameStarted();
                void refreshGame();
            },
            onPlayerJoined: () => {
                void refreshGame();
            },
            onPlayerLeft: () => {
                void refreshGame();
            },
            onConnected: () => {
                updateConnectionState(true);
            },
            onDisconnected: () => {
                updateConnectionState(false);
            },
            onError: () => {
                updateConnectionState(false);
            }
        });
    }

    async function mount(): Promise<void> {
        applyCreatorInfo();
        const gameId = getGameId();
        const creator = loadWaitingRoomCreator(gameId);
        const playerId = creator.playerId ?? undefined;
        try {
            webSocketClient = new GameWebSocketClient(playerId);
            setupWebSocketHandlers();
            await webSocketClient.connect(gameId);
            updateConnectionState(true);
        } catch (error) {
            updateConnectionState(false);
            logger.error('Failed to connect WebSocket:', error);
        }

        stopPolling = startWaitingRoomPolling(refreshGame);
        await refreshGame();
    }

    function destroy(): void {
        stopPolling?.();
        stopPolling = null;
        updateConnectionState(false);
        if (webSocketClient != null) {
            webSocketClient.disconnect();
            webSocketClient = null;
        }
    }

    return { refreshGame, handleStartGame, handleLeaveGame, mount, destroy };
}
