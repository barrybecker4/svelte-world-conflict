import { logger } from 'multiplayer-framework/shared';
import { GameWebSocketClient } from '#lib/client/websocket/GameWebSocketClient.js';
import type { PlayerRecord } from '#lib/game/types.js';
import { fetchWaitingRoomGame } from '#lib/composables/waitingRoomApi.js';
import {
    performLeaveWaitingRoomRequest,
    performStartWaitingRoomGame
} from '#lib/composables/waiting-room/waitingRoomActions.js';
import { fireWaitingRoomLeft, fireWaitingRoomStarted } from '#lib/composables/waiting-room/waitingRoomEvents.js';
import { loadWaitingRoomCreator } from '#lib/composables/waiting-room/waitingRoomCreator.js';
import { registerWaitingRoomConnectionHandlers } from '#lib/composables/waiting-room/waitingRoomConnection.js';
import { startWaitingRoomPolling } from '#lib/composables/waiting-room/waitingRoomPolling.js';
import type { WaitingRoomGame } from '#lib/composables/waiting-room/waitingRoomTypes.js';

export type { WaitingRoomGame };

export interface UseWaitingRoomParams {
    getGameId: () => string;
    getSpectate?: () => boolean;
    /** Latest waiting-room snapshot; used to merge roster from WebSocket when GET may lag KV. */
    getGame?: () => WaitingRoomGame | null;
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

export function useWaitingRoom(params: UseWaitingRoomParams): UseWaitingRoomReturn {
    const {
        getGameId,
        getGame,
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
    let previewing = false;
    let destroyed = false;

    function notifyGameStarted(): void {
        if (hasStarted) return;
        if (previewing) {
            setError('This game has already started.');
            return;
        }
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
            await performStartWaitingRoomGame(gameId);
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
        if (previewing || params.getSpectate?.()) {
            notifyGameLeft();
            return;
        }
        const gameId = getGameId();
        const creator = loadWaitingRoomCreator(gameId);
        const playerId = creator.playerId;
        if (!playerId) {
            notifyGameLeft();
            return;
        }

        try {
            const { serverError } = await performLeaveWaitingRoomRequest(gameId, playerId);
            if (serverError) {
                logger.warn('Failed to leave game:', serverError);
            }
        } catch (error) {
            logger.error('Failed to leave game:', error);
        } finally {
            notifyGameLeft();
        }
    }

    function applyPendingSnapshotFromPlayerJoined(data: unknown): void {
        if (!getGame) return;
        if (!data || typeof data !== 'object') return;
        const snap = data as {
            players?: PlayerRecord[];
            roomCode?: string;
            pendingConfiguration?: WaitingRoomGame['pendingConfiguration'];
        };
        if (!Array.isArray(snap.players)) return;
        const current = getGame();
        if (current) {
            setGame({
                ...current,
                players: snap.players,
                roomCode: snap.roomCode ?? current.roomCode,
                pendingConfiguration: snap.pendingConfiguration ?? current.pendingConfiguration
            });
            return;
        }
        setGame({
            status: 'PENDING',
            players: snap.players,
            roomCode: snap.roomCode,
            pendingConfiguration: snap.pendingConfiguration
        });
    }

    function setupWebSocketHandlers(): void {
        if (!webSocketClient) return;
        registerWaitingRoomConnectionHandlers(webSocketClient, {
            onGameStarted: () => {
                notifyGameStarted();
                void refreshGame();
            },
            onPlayerJoined: (payload: unknown) => {
                applyPendingSnapshotFromPlayerJoined(payload);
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
        const gameId = getGameId();
        const spectate = params.getSpectate?.() ?? false;
        const creator = spectate ? null : loadWaitingRoomCreator(gameId, getGame?.()?.players);
        previewing = !spectate && creator?.playerSlotIndex == null;
        setCurrentPlayerId(creator?.playerSlotIndex ?? null);
        setIsCreator(creator?.isCreator ?? false);
        const playerId = creator?.playerId ?? undefined;
        try {
            webSocketClient = new GameWebSocketClient(playerId);
            setupWebSocketHandlers();
            await webSocketClient.connect(gameId);
            if (destroyed) return;
            updateConnectionState(true);
        } catch (error) {
            if (destroyed) return;
            updateConnectionState(false);
            logger.error('Failed to connect WebSocket:', error);
        }

        stopPolling = startWaitingRoomPolling(refreshGame);
        await refreshGame();
    }

    function destroy(): void {
        destroyed = true;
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
