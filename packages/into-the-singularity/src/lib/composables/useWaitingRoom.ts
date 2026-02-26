import { goto } from '$app/navigation';
import { logger } from 'multiplayer-framework/shared';
import { loadGameCreator } from '$lib/client/stores/clientStorage';
import { GameWebSocketClient } from '$lib/client/websocket/GameWebSocketClient';
import type { PendingGameConfiguration } from '$lib/game/types';
import {
    fetchWaitingRoomGame,
    startWaitingRoomGame,
    leaveWaitingRoomGame
} from '$lib/composables/waitingRoomApi';

export interface WaitingRoomGame {
    status: string;
    players: unknown[];
    pendingConfiguration?: PendingGameConfiguration;
}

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

function fireGameStarted(
    dispatch: (event: string, detail?: unknown) => void,
    gameId: string,
    getOngameStarted: (() => ((event: CustomEvent<{ gameId: string }>) => void) | undefined) | undefined
): void {
    dispatch('gameStarted', { gameId });
    const onGameStarted = getOngameStarted?.();
    if (onGameStarted) {
        const event = new CustomEvent('gameStarted', { detail: { gameId } });
        onGameStarted(event);
    }
}

function fireGameLeft(
    dispatch: (event: string) => void,
    getOngameLeft: (() => (() => void) | undefined) | undefined
): void {
    dispatch('gameLeft');
    const onGameLeft = getOngameLeft?.();
    if (onGameLeft) onGameLeft();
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

    let pollInterval: ReturnType<typeof setInterval> | null = null;
    let webSocketClient: GameWebSocketClient | null = null;

    async function refreshGame(): Promise<void> {
        const gameId = getGameId();
        try {
            const data = await fetchWaitingRoomGame(gameId);
            if (data.status === 'ACTIVE') {
                fireGameStarted(dispatch, gameId, getOngameStarted);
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
            if (result.status === 'ACTIVE') await refreshGame();
            fireGameStarted(dispatch, gameId, getOngameStarted);
            goto(`/game/${gameId}`);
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
        const creatorInfo = loadGameCreator(gameId);
        const playerId = creatorInfo?.playerId;
        if (!playerId) {
            fireGameLeft(dispatch, getOngameLeft);
            goto('/');
            return;
        }
        try {
            const leaveResult = await leaveWaitingRoomGame(gameId, playerId);
            if (leaveResult == null) {
                const { removeGameCreator } = await import('$lib/client/stores/clientStorage');
                removeGameCreator(gameId);
            }
            if (leaveResult?.error) {
                logger.warn('Failed to leave game:', leaveResult.error);
            }
        } catch (error) {
            logger.error('Failed to leave game:', error);
        } finally {
            fireGameLeft(dispatch, getOngameLeft);
            goto('/');
        }
    }

    function applyCreatorInfo(): void {
        const gameId = getGameId();
        const creatorInfo = loadGameCreator(gameId);
        if (!creatorInfo) return;
        setCurrentPlayerId(creatorInfo.playerSlotIndex ?? null);
        setIsCreator(creatorInfo.isCreator === true);
    }

    function setupWebSocketHandlers(gameId: string): void {
        if (!webSocketClient) return;
        webSocketClient.onGameStarted(() => {
            logger.debug('[WaitingRoom] gameStarted');
            fireGameStarted(dispatch, gameId, getOngameStarted);
            refreshGame();
        });
        webSocketClient.onPlayerJoined(() => refreshGame());
        webSocketClient.on('playerLeft', () => refreshGame());
    }

    async function mount(): Promise<void> {
        applyCreatorInfo();
        const gameId = getGameId();
        const creatorInfo = loadGameCreator(gameId);
        const playerId = creatorInfo?.playerId;
        try {
            webSocketClient = new GameWebSocketClient(playerId);
            setupWebSocketHandlers(gameId);
            await webSocketClient.connect(gameId);
            setIsConnected(true);
        } catch (error) {
            logger.error('Failed to connect WebSocket:', error);
        }
        pollInterval = setInterval(refreshGame, 2000);
        await refreshGame();
    }

    function destroy(): void {
        if (pollInterval != null) {
            clearInterval(pollInterval);
            pollInterval = null;
        }
        if (webSocketClient != null) {
            webSocketClient.disconnect();
            webSocketClient = null;
        }
    }

    return { refreshGame, handleStartGame, handleLeaveGame, mount, destroy };
}
