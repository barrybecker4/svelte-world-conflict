import { getLobbyChannelId, type LobbyUpdateMessage, type WebSocketConfig } from 'multiplayer-framework/shared';
import { useChannelSubscription } from './useChannelSubscription.svelte';

export interface UseLobbyWebSocketOptions {
    config: WebSocketConfig;
    gameIdentifier: string;
    /** An absent message requests a snapshot on connect or visibility recovery. */
    onUpdate: (message?: LobbyUpdateMessage) => void | Promise<void>;
    enabled?: boolean | (() => boolean);
    onConnectionChange?: (connected: boolean) => void;
    onError?: (error: Error) => void;
}

export function useLobbyWebSocket(options: UseLobbyWebSocketOptions) {
    const { config, gameIdentifier, onUpdate, enabled = true, onConnectionChange, onError } = options;
    return useChannelSubscription({
        config,
        channel: () => {
            const active = typeof enabled === 'function' ? enabled() : enabled;
            return active ? getLobbyChannelId(gameIdentifier) : undefined;
        },
        refresh: () => onUpdate(undefined),
        subscribe(client, run) {
            client.on<LobbyUpdateMessage>('lobbyUpdate', message => run(() => onUpdate(message)));
        },
        onConnectionChange,
        onError
    });
}
