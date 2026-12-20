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

    let webSocketClient: GameWebSocketClient | null = null;
    let connectionSnapshot: Promise<void> | undefined;
    let refreshSequence = 0;
    let syncError: 'connection' | 'refresh' | null = null;
    let playerSlotIndex: number | null = null;
    let hasStarted = false;
    let previewing = false;
    let destroyed = false;

    function closePreview(message: string) {
        destroy();
        previewing = true;
        setCurrentPlayerId(null);
        setIsCreator(false);
        setGame(null);
        setError(message);
    }

    function isClosed(data: unknown) {
        if (!data || typeof data !== 'object' || !('status' in data)) return false;
        // Singularity publishes a completed, empty roster when the last human leaves.
        return (
            data.status === 'CLOSED' ||
            (data.status === 'COMPLETED' && 'players' in data && Array.isArray(data.players) && !data.players.length)
        );
    }

    function notifyGameStarted(): void {
        if (destroyed || hasStarted) return;
        if (previewing) {
            closePreview('This game has already started.');
            return;
        }
        hasStarted = true;
        fireWaitingRoomStarted(dispatch, getGameId(), getOngameStarted);
    }

    function notifyGameLeft(): void {
        fireWaitingRoomLeft(dispatch, getOngameLeft);
    }

    async function refreshGame(): Promise<void> {
        if (destroyed) return;
        const gameId = getGameId();
        const sequence = ++refreshSequence;
        try {
            const data = await fetchWaitingRoomGame(gameId);
            if (destroyed || sequence !== refreshSequence || gameId !== getGameId()) return;
            if (isClosed(data)) {
                closePreview('This room has closed.');
                return;
            }
            if (data.status === 'ACTIVE') {
                notifyGameStarted();
                return;
            }
            if (syncError === 'refresh') {
                syncError = null;
                setError(null);
            }
            if (data.hostSlotIndex !== undefined) {
                setIsCreator(playerSlotIndex !== null && playerSlotIndex === data.hostSlotIndex);
            }
            setGame(data);
        } catch (error) {
            if (destroyed || sequence !== refreshSequence || gameId !== getGameId()) return;
            syncError = 'refresh';
            setError(error instanceof Error ? error.message : 'Failed to refresh game');
        }
    }

    async function handleStartGame(): Promise<void> {
        const gameId = getGameId();
        setLoading(true);
        syncError = null;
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

        syncError = null;
        try {
            const { serverError } = await performLeaveWaitingRoomRequest(gameId, playerId);
            if (serverError) {
                setError(serverError);
                return;
            }
            notifyGameLeft();
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Failed to leave game');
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
            onGameStarted: notifyGameStarted,
            onGameUpdate: payload => {
                if (destroyed) return;
                if (isClosed(payload)) {
                    closePreview('This room has closed.');
                    return;
                }
                void refreshGame();
            },
            onPlayerJoined: (payload: unknown) => {
                if (destroyed) return;
                applyPendingSnapshotFromPlayerJoined(payload);
                void refreshGame();
            },
            onPlayerLeft: () => {
                void refreshGame();
            },
            onConnected: () => {
                if (destroyed) return;
                setIsConnected(true);
                if (syncError === 'connection') {
                    syncError = null;
                    setError(null);
                }
                connectionSnapshot = refreshGame();
            },
            onDisconnected: () => {
                setIsConnected(false);
            },
            onError: message => {
                if (destroyed) return;
                syncError = 'connection';
                setError(message);
            }
        });
    }

    async function mount(): Promise<void> {
        const gameId = getGameId();
        const spectate = params.getSpectate?.() ?? false;
        const creator = spectate ? null : loadWaitingRoomCreator(gameId, getGame?.()?.players);
        playerSlotIndex = creator?.playerSlotIndex ?? null;
        previewing = !spectate && playerSlotIndex === null;
        setCurrentPlayerId(playerSlotIndex);
        setIsCreator(creator?.isCreator ?? false);
        const playerId = creator?.playerId ?? undefined;
        try {
            webSocketClient = new GameWebSocketClient(playerId);
            setupWebSocketHandlers();
            await webSocketClient.connect(gameId);
            await connectionSnapshot;
        } catch (error) {
            if (destroyed) return;
            setIsConnected(false);
            syncError = 'connection';
            setError(error instanceof Error ? error.message : 'Failed to connect to the waiting room');
            if (!getGame?.()) await refreshGame();
        }
    }

    function destroy(): void {
        destroyed = true;
        setIsConnected(false);
        if (webSocketClient != null) {
            webSocketClient.disconnect();
            webSocketClient = null;
        }
    }

    return { refreshGame, handleStartGame, handleLeaveGame, mount, destroy };
}
