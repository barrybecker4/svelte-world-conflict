import { writable, type Writable } from 'svelte/store';
import type { WebSocketConfig } from 'multiplayer-framework/shared';
import { useChannelSubscription } from './useChannelSubscription.svelte';

/** Compatibility name: selects the gameUpdate policy, never a timer. */
export type WaitingRoomPollMode = 'waiting' | 'playing' | 'none';

export interface UseWaitingRoomSyncOptions<TGameState = unknown> {
    gameId: () => string;
    wsConfig: WebSocketConfig;
    playerId?: () => string | undefined;
    enabled: () => boolean;
    pollMode: () => WaitingRoomPollMode;
    fetchState: () => void | Promise<void>;
    onGameUpdate?: (data: TGameState) => void | Promise<void>;
    onGameStarted?: () => void;
    onConnectionChange?: (connected: boolean) => void;
    onError?: (error: Error) => void;
}

export interface UseWaitingRoomSyncResult {
    wsConnected: Writable<boolean>;
    reconnect: () => Promise<void>;
    disconnect: () => void;
}

export function useWaitingRoomSync<TGameState = unknown>(
    options: UseWaitingRoomSyncOptions<TGameState>
): UseWaitingRoomSyncResult {
    const { gameId, wsConfig, enabled, playerId, pollMode, fetchState, onGameUpdate, onGameStarted } = options;
    const wsConnected = writable(false);
    const { reconnect, disconnect } = useChannelSubscription({
        config: wsConfig,
        channel: () => (enabled() ? gameId() : undefined),
        playerId,
        refresh: fetchState,
        onConnectionChange(connected) {
            wsConnected.set(connected);
            options.onConnectionChange?.(connected);
        },
        onError: options.onError,
        subscribe(client, run) {
            client.onGameUpdate(data => {
                // ADR 0011: playing deltas may omit the roster, so always refetch while waiting.
                if (onGameUpdate) run(() => onGameUpdate(data as TGameState));
                if (!onGameUpdate || pollMode() === 'waiting') run(fetchState);
            });
            client.onGameStarted(() => {
                if (onGameStarted) run(onGameStarted);
                run(fetchState);
            });
            client.onPlayerJoined(() => run(fetchState));
            client.on('playerLeft', () => run(fetchState));
        }
    });
    return { wsConnected, reconnect, disconnect };
}
