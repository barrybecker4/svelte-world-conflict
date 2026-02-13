import { goto } from '$app/navigation';
import { logger } from 'multiplayer-framework/shared';
import { loadGameCreator } from '$lib/client/stores/clientStorage';
import { GameWebSocketClient } from '$lib/client/websocket/GameWebSocketClient';
import type { PendingGameConfiguration } from '$lib/game/types';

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
    setLoading: (v: boolean) => void;
    setError: (v: string | null) => void;
    setIsConnected: (v: boolean) => void;
    setCurrentPlayerId: (v: number | null) => void;
    setIsCreator: (v: boolean) => void;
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
    let wsClient: GameWebSocketClient | null = null;

    async function refreshGame() {
        const gameId = getGameId();
        try {
            const response = await fetch(`/api/game/${gameId}`);
            if (!response.ok) throw new Error('Failed to load game');
            const data = (await response.json()) as WaitingRoomGame & { status: string };
            if (data.status === 'ACTIVE') {
                dispatch('gameStarted', { gameId });
                getOngameStarted?.()?.(new CustomEvent('gameStarted', { detail: { gameId } }));
            } else {
                setGame(data);
            }
        } catch (err) {
            logger.warn('Failed to refresh game:', err);
        }
    }

    async function handleStartGame() {
        const gameId = getGameId();
        setLoading(true);
        setError(null);
        try {
            const response = await fetch(`/api/game/${gameId}/start`, { method: 'POST' });
            if (!response.ok) {
                const errorData = (await response.json()) as { error?: string };
                throw new Error(errorData.error ?? 'Failed to start game');
            }
            const result = (await response.json()) as { status?: string };
            if (result.status === 'ACTIVE') await refreshGame();
            dispatch('gameStarted', { gameId });
            getOngameStarted?.()?.(new CustomEvent('gameStarted', { detail: { gameId } }));
            goto(`/game/${gameId}`);
        } catch (err) {
            logger.error('[WaitingRoom] Start game error:', err);
            setError(err instanceof Error ? err.message : 'Failed to start game');
        } finally {
            setLoading(false);
        }
    }

    async function handleLeaveGame() {
        const gameId = getGameId();
        const creatorInfo = loadGameCreator(gameId);
        const playerId = creatorInfo?.playerId;
        if (!playerId) {
            dispatch('gameLeft');
            getOngameLeft?.()?.();
            goto('/');
            return;
        }
        try {
            const response = await fetch(`/api/game/${gameId}/leave`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerId })
            });
            if (!response.ok) {
                const errorData = (await response.json()) as { error?: string };
                logger.warn('Failed to leave game:', errorData.error ?? 'Unknown error');
            } else {
                const { removeGameCreator } = await import('$lib/client/stores/clientStorage');
                removeGameCreator(gameId);
            }
        } catch (err) {
            logger.error('Failed to leave game:', err);
        } finally {
            dispatch('gameLeft');
            getOngameLeft?.()?.();
            goto('/');
        }
    }

    async function mount() {
        const gameId = getGameId();
        const creatorInfo = loadGameCreator(gameId);
        if (creatorInfo) {
            setCurrentPlayerId(creatorInfo.playerSlotIndex ?? null);
            setIsCreator(creatorInfo.isCreator === true);
        }
        try {
            const playerId = loadGameCreator(gameId)?.playerId;
            wsClient = new GameWebSocketClient(playerId);
            wsClient.onGameStarted(() => {
                logger.debug('[WaitingRoom] gameStarted');
                dispatch('gameStarted', { gameId });
                getOngameStarted?.()?.(new CustomEvent('gameStarted', { detail: { gameId } }));
                refreshGame();
            });
            wsClient.onPlayerJoined(() => refreshGame());
            wsClient.on('playerLeft', () => refreshGame());
            await wsClient.connect(gameId);
            setIsConnected(true);
        } catch (err) {
            logger.error('Failed to connect WebSocket:', err);
        }
        pollInterval = setInterval(refreshGame, 2000);
        await refreshGame();
    }

    function destroy() {
        if (pollInterval) {
            clearInterval(pollInterval);
            pollInterval = null;
        }
        wsClient?.disconnect();
        wsClient = null;
    }

    return { refreshGame, handleStartGame, handleLeaveGame, mount, destroy };
}
