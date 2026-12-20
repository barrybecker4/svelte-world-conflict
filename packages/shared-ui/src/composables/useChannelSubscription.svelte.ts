import { untrack } from 'svelte';
import { WebSocketClient } from 'multiplayer-framework/client';
import { logger, type WebSocketConfig } from 'multiplayer-framework/shared';

type Action = () => void | Promise<void>;

interface ChannelOptions {
    config: WebSocketConfig;
    channel: () => string | undefined;
    playerId?: () => string | undefined;
    refresh: Action;
    subscribe: (client: WebSocketClient, run: (action: Action) => void) => void;
    onConnectionChange?: (connected: boolean) => void;
    onError?: (error: Error) => void;
}

export function useChannelSubscription(options: ChannelOptions) {
    // Only these two values identify a subscription. View, roster and phase changes
    // that produce the same channel and player must not tear down a live socket.
    const channel = $derived(options.channel());
    const playerId = $derived(channel ? options.playerId?.() : undefined);
    let client: WebSocketClient | undefined;
    let onVisibilityChange: (() => void) | undefined;
    let connected = $state(false);

    function setConnected(next: boolean) {
        if (connected === next) return;
        connected = next;
        options.onConnectionChange?.(next);
    }

    function disconnect() {
        if (onVisibilityChange) document.removeEventListener('visibilitychange', onVisibilityChange);
        onVisibilityChange = undefined;
        const previous = client;
        client = undefined;
        previous?.disconnect();
        setConnected(false);
    }

    async function connect(id: string, player?: string) {
        const socket = new WebSocketClient(options.config, player, false);
        client = socket;
        function report(cause: unknown) {
            if (client !== socket) return;
            const error = cause instanceof Error ? cause : new Error(String(cause));
            if (options.onError) options.onError(error);
            else logger.error('Live update failed:', error);
        }

        async function run(action: Action) {
            if (client !== socket) return;
            try {
                await action();
            } catch (error) {
                report(error);
            }
        }

        let handshakeError = false;
        socket.onError(message => {
            if (!socket.connected) handshakeError = true;
            report(message);
        });
        socket.onConnectionChange(value => {
            if (client === socket) setConnected(value);
        });
        // onConnectionChange(true) precedes subscribe; only onConnected takes a snapshot.
        socket.onConnected(() => void run(options.refresh));
        // The framework already reconnects dropped sockets on visibility/online.
        onVisibilityChange = () => {
            if (!document.hidden && socket.connected) void run(options.refresh);
        };
        document.addEventListener('visibilitychange', onVisibilityChange);
        options.subscribe(socket, run);
        try {
            await socket.connect(id);
        } catch (error) {
            // The framework owns backoff, including for the very first handshake.
            if (!handshakeError) report(error);
        }
    }

    async function reconnect() {
        if (!channel || typeof window === 'undefined') return;
        if (!client) await connect(channel, playerId);
        else if (!client.connected) client.requestReconnect();
    }

    $effect(() => {
        const id = channel;
        if (!id) return;
        const player = playerId;
        untrack(() => void connect(id, player));
        return disconnect;
    });

    return { isConnected: () => connected, reconnect, disconnect };
}
