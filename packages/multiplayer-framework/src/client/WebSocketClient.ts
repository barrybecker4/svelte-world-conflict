import { MessageHandler } from './MessageHandler';
import type { WebSocketConfig } from '../shared';
import { buildWebSocketUrl, logger } from '../shared';
import type { BaseMessage, SubscribeMessage, PingMessage, StandardMessage } from '../shared';

/**
 * Generic WebSocket client for multiplayer communication
 * @template TGameState - The type of the game state received from the server
 * @template TOutgoingMessage - The type of messages that can be sent to the server
 */
/** Full-jitter reconnect: random delay in [0, min(base*2^attempt, cap)]. */
export const RECONNECT_BASE_DELAY_MS = 500;
export const RECONNECT_MAX_DELAY_MS = 8000;

export type ReconnectStatus = {
    /** True while a reconnect timer is pending or a reconnect connect() is in flight. */
    reconnecting: boolean;
    /** 1-based count of reconnect attempts since the last successful open (0 when live). */
    attempt: number;
};

export class WebSocketClient<TGameState = unknown, TOutgoingMessage extends BaseMessage = BaseMessage> {
    private ws: WebSocket | null = null;
    private gameId: string | null = null;
    private readonly playerId: string | null = null;
    private messageHandler: MessageHandler<TGameState>;
    private connectionTimeout: ReturnType<typeof setTimeout> | null = null;
    private readonly config: WebSocketConfig;
    private _connected: boolean = false;
    private connectionChangeCallbacks: Set<(connected: boolean) => void> = new Set();
    private reconnectStatusCallbacks: Set<(status: ReconnectStatus) => void> = new Set();
    private visibilityChangeHandler: (() => void) | null = null;
    private onlineHandler: (() => void) | null = null;
    private pageshowHandler: ((event: PageTransitionEvent) => void) | null = null;
    private enableVisibilityDisconnect: boolean = true;
    private intentionalClose: boolean = false;
    private reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
    private subscribeExtras: Record<string, unknown> = {};
    /** Preserved across auto-reconnect so seat/slot extras survive without a second connect. */
    private lastSubscribeExtras: Record<string, unknown> = {};
    private connectPromise: Promise<void> | null = null;
    /** gameId of the in-flight `connect` (set before `doConnect` mutates `this.gameId`). */
    private pendingConnectGameId: string | null = null;
    private reconnectAttempt = 0;
    private reconnecting = false;
    /** Injectable RNG for deterministic reconnect-delay tests. */
    private readonly random: () => number;

    constructor(
        config: WebSocketConfig,
        playerId?: string,
        enableVisibilityDisconnect: boolean = true,
        random: () => number = Math.random
    ) {
        this.config = config;
        this.playerId = playerId || null;
        this.messageHandler = new MessageHandler<TGameState>();
        this.enableVisibilityDisconnect = enableVisibilityDisconnect;
        this.random = random;
    }

    /**
     * Get the current connection state
     */
    get connected(): boolean {
        return this._connected;
    }

    /**
     * Subscribe to connection state changes
     * @param callback - Called whenever connection state changes
     * @returns Unsubscribe function
     */
    onConnectionChange(callback: (connected: boolean) => void): () => void {
        this.connectionChangeCallbacks.add(callback);
        callback(this._connected);
        return () => {
            this.connectionChangeCallbacks.delete(callback);
        };
    }

    /**
     * Subscribe to reconnect progress (attempt count / whether a retry is in flight).
     * Useful for "Reconnecting… (attempt N)" / "Tap to reconnect" UI.
     */
    onReconnectStatus(callback: (status: ReconnectStatus) => void): () => void {
        this.reconnectStatusCallbacks.add(callback);
        callback(this.getReconnectStatus());
        return () => {
            this.reconnectStatusCallbacks.delete(callback);
        };
    }

    getReconnectStatus(): ReconnectStatus {
        return {
            reconnecting: this.reconnecting,
            attempt: this.reconnectAttempt
        };
    }

    private setConnected(value: boolean): void {
        if (this._connected !== value) {
            this._connected = value;
            this.connectionChangeCallbacks.forEach(cb => cb(value));
        }
    }

    private setReconnecting(value: boolean): void {
        if (this.reconnecting === value) return;
        this.reconnecting = value;
        this.emitReconnectStatus();
    }

    private emitReconnectStatus(): void {
        const status = this.getReconnectStatus();
        this.reconnectStatusCallbacks.forEach(cb => cb(status));
    }

    /**
     * Connect to WebSocket server for a specific game
     */
    async connect(gameId: string, subscribeExtras?: Record<string, unknown>): Promise<void> {
        while (this.connectPromise) {
            // Same target: coalesce concurrent callers onto the in-flight connect.
            if (this.pendingConnectGameId === gameId || this.gameId === gameId) {
                return this.connectPromise;
            }
            // Different gameId: wait for the in-flight connect to settle, then
            // reconnect to the requested id (do not stay on the stale socket).
            try {
                await this.connectPromise;
            } catch {
                // Prior connect failed; proceed to the new gameId.
            }
        }
        if (this.isConnected() && this.gameId === gameId) {
            if (subscribeExtras !== undefined) {
                this.subscribeExtras = subscribeExtras;
            }
            return;
        }
        this.pendingConnectGameId = gameId;
        this.connectPromise = this.doConnect(gameId, subscribeExtras).finally(() => {
            this.connectPromise = null;
            this.pendingConnectGameId = null;
        });
        return this.connectPromise;
    }

    private async doConnect(gameId: string, subscribeExtras?: Record<string, unknown>): Promise<void> {
        if (subscribeExtras !== undefined) {
            this.lastSubscribeExtras = { ...subscribeExtras };
            this.subscribeExtras = { ...subscribeExtras };
        } else {
            this.subscribeExtras = { ...this.lastSubscribeExtras };
        }
        this.clearReconnectTimeout();
        this.intentionalClose = false;

        if (this.ws) {
            logger.debug('Disconnecting existing WebSocket before reconnecting');
            // Handlers already settled for a prior successful socket; for a leftover
            // failed socket, handlers were cleared in the failure path.
            this.detachSocket({ close: true, closeReason: 'Reconnecting' });
        }

        this.gameId = gameId;

        try {
            const wsUrl = buildWebSocketUrl(gameId, this.config);
            logger.debug('Connecting to WebSocket:', wsUrl);

            this.ws = new WebSocket(wsUrl);
            this.setupMessageHandler();
            await this.waitForConnection();
            this.reconnectAttempt = 0;
            this.setReconnecting(false);
            this.emitReconnectStatus();
            this.startKeepAlive();
            this.setupLifecycleHandlers();
        } catch (error) {
            this.clearConnectionTimeout();
            // Drop a leftover CONNECTING/CLOSING socket so the next attempt does not
            // call close() on it (browser: "WebSocket is closed before the connection
            // is established") and so tap-to-reconnect cannot coalesce onto a corpse.
            this.detachSocket({ close: true });
            if (!this.intentionalClose && this.gameId) {
                // cleanup() from timeout may have removed listeners; restore so
                // visibility / online / pageshow can still kick an immediate retry.
                this.setupLifecycleHandlers();
                // Defer until connect()'s finally clears connectPromise, otherwise
                // scheduleReconnect would no-op and retries would stop after one failure.
                const gameId = this.gameId;
                queueMicrotask(() => {
                    if (!this.intentionalClose && this.gameId === gameId && !this.isConnected()) {
                        this.scheduleReconnect();
                    }
                });
            }
            throw error;
        }
    }

    /**
     * Set up message handler
     */
    private setupMessageHandler(): void {
        if (!this.ws) return;

        this.ws.onmessage = event => {
            try {
                const message = JSON.parse(event.data) as StandardMessage<TGameState>;
                logger.debug('WebSocket message received:', {
                    type: message.type,
                    gameId: 'gameId' in message ? message.gameId : undefined,
                    hasGameState: 'gameState' in message
                });
                this.messageHandler.handleMessage(message);
            } catch (error) {
                logger.error('Error parsing WebSocket message:', error);
                this.messageHandler.triggerError('Failed to parse message');
            }
        };
    }

    /**
     * Set up operational handlers that persist after connection
     */
    private setupOperationalHandlers(): void {
        if (!this.ws) return;

        this.setupMessageHandler();

        this.ws.onclose = event => {
            const closedGameId = this.gameId ?? 'none';
            logger.debug(
                `WebSocket closed: gameId=${closedGameId}, code=${event.code}, reason=${event.reason || 'none'}`
            );
            this.setConnected(false);
            this.stopKeepAlive();
            this.messageHandler.triggerDisconnected();

            if (!this.intentionalClose && this.gameId) {
                this.scheduleReconnect();
            }
            this.intentionalClose = false;
        };
    }

    /**
     * Wait for connection to establish, fail, or timeout
     */
    private waitForConnection(): Promise<void> {
        return Promise.race([this.waitForOpen(), this.waitForFailure(), this.waitForTimeout(10000)]);
    }

    private waitForOpen(): Promise<void> {
        return new Promise((resolve, reject) => {
            if (!this.ws) {
                reject(new Error('WebSocket not initialized'));
                return;
            }

            this.ws.onopen = () => {
                logger.debug('WebSocket connected');
                this.clearConnectionTimeout();
                this.setConnected(true);
                this.setupOperationalHandlers();

                const subscribeMessage: SubscribeMessage = {
                    type: 'subscribe',
                    gameId: this.gameId!,
                    ...this.subscribeExtras
                };
                if (this.playerId) {
                    subscribeMessage.playerId = this.playerId;
                    logger.debug(`Subscribing with playerId: ${this.playerId}`);
                } else {
                    logger.debug('Subscribing without playerId (observer mode)');
                }
                this.sendRaw(subscribeMessage);
                this.subscribeExtras = {};
                this.messageHandler.triggerConnected();

                resolve();
            };
        });
    }

    private waitForFailure(): Promise<void> {
        return new Promise((_, reject) => {
            if (!this.ws) {
                reject(new Error('WebSocket not initialized'));
                return;
            }

            this.ws.onerror = error => {
                logger.error('WebSocket error:', error);
                this.clearConnectionTimeout();
                this.messageHandler.triggerError('WebSocket connection failed');
                reject(new Error('WebSocket connection failed'));
            };

            this.ws.onclose = event => {
                const closedGameId = this.gameId ?? 'none';
                logger.debug(`WebSocket closed: gameId=${closedGameId}, code=${event.code}`);
                this.clearConnectionTimeout();
                this.setConnected(false);
                this.messageHandler.triggerDisconnected();
                reject(new Error(`WebSocket closed before connection established: ${event.code}`));
            };
        });
    }

    private waitForTimeout(ms: number): Promise<void> {
        return new Promise((_, reject) => {
            this.connectionTimeout = setTimeout(() => {
                if (this.ws?.readyState !== WebSocket.OPEN) {
                    logger.error('WebSocket connection timeout');
                    this.cleanup();
                    reject(new Error('WebSocket connection timeout'));
                }
            }, ms);
        });
    }

    private clearConnectionTimeout(): void {
        if (this.connectionTimeout) {
            clearTimeout(this.connectionTimeout);
            this.connectionTimeout = null;
        }
    }

    private cleanup(): void {
        this.clearConnectionTimeout();
        this.clearReconnectTimeout();
        this.stopKeepAlive();
        this.removeLifecycleHandlers();
        this.setConnected(false);
        this.detachSocket({ close: true, closeReason: 'Client cleanup' });
    }

    /**
     * Detach the current socket without touching reconnect/gameId state.
     * When `close` is true, closes OPEN/CONNECTING sockets after nulling handlers.
     */
    private detachSocket(options?: { close?: boolean; closeReason?: string }): void {
        if (!this.ws) return;
        const ws = this.ws;
        ws.onopen = null;
        ws.onclose = null;
        ws.onerror = null;
        ws.onmessage = null;
        this.ws = null;
        this.setConnected(false);
        if (options?.close && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
            try {
                ws.close(1000, options.closeReason ?? 'Reconnecting');
            } catch {
                // Already closing or closed.
            }
        }
    }

    /**
     * Force-fail an in-flight handshake so immediate reconnect does not coalesce onto
     * a stuck CONNECTING WebSocket (tap-to-reconnect / visibility / online).
     */
    private abortInFlightHandshake(reason = 'Reconnect requested'): void {
        if (!this.ws || this.ws.readyState !== WebSocket.CONNECTING) return;
        const ws = this.ws;
        const inFlight = this.connectPromise;
        logger.debug(`Aborting in-flight WebSocket handshake: ${reason}`);
        // Attach before rejecting so abort is never an unhandled rejection.
        if (inFlight) {
            void inFlight.catch(() => {
                /* aborted handshake */
            });
        }
        // Prefer onclose so waitForFailure rejects with a close reason.
        try {
            ws.onclose?.(new CloseEvent('close', { code: 4001, reason, wasClean: false }));
        } catch {
            // Listener may throw; still close below.
        }
        try {
            ws.close(4001, reason);
        } catch {
            // Already closing or closed.
        }
        // If handlers were already cleared, ensure we do not keep a CONNECTING corpse.
        if (this.ws === ws) {
            this.detachSocket({ close: false });
        }
    }

    disconnect(): void {
        logger.debug('Disconnecting WebSocket');
        this.intentionalClose = true;
        this.reconnectAttempt = 0;
        this.setReconnecting(false);
        this.stopKeepAlive();
        this.setConnected(false);
        this.cleanup();
        this.gameId = null;
        this.lastSubscribeExtras = {};
        this.subscribeExtras = {};
        this.messageHandler.clearCallbacks();
    }

    /**
     * Immediately attempt to reconnect (e.g. "Tap to reconnect", tab visible, network online).
     * No-op when already connected, intentionally closed, or no gameId.
     */
    requestReconnect(): void {
        if (!this.gameId || this.isConnected()) return;
        // Clear soft-close / prior intentional flag so lifecycle and tap-to-reconnect work.
        this.intentionalClose = false;
        this.scheduleReconnect({ immediate: true });
    }

    /**
     * Treat a socket that stopped answering (half-open) as dead: drop it without waiting
     * for a close handshake and start the normal auto-reconnect.
     */
    dropStaleConnection(reason = 'Stale connection'): void {
        if (!this.ws || !this.gameId) return;
        const closedGameId = this.gameId;
        logger.warn(`Dropping stale WebSocket: gameId=${closedGameId}, reason=${reason}`);
        const ws = this.ws;
        ws.onopen = null;
        ws.onclose = null;
        ws.onerror = null;
        ws.onmessage = null;
        try {
            ws.close(4000, reason);
        } catch {
            // Already closing or closed.
        }
        this.ws = null;
        this.stopKeepAlive();
        this.setConnected(false);
        this.messageHandler.triggerDisconnected();
        this.scheduleReconnect();
    }

    isConnected(): boolean {
        return this.ws?.readyState === WebSocket.OPEN;
    }

    send(message: TOutgoingMessage): void {
        this.sendRaw(message);
    }

    private sendRaw(message: BaseMessage): void {
        if (this.isConnected()) {
            try {
                this.ws!.send(JSON.stringify(message));
                logger.debug('Sent WebSocket message:', message.type);
            } catch (error) {
                logger.error('Error sending WebSocket message:', error);
            }
        } else {
            logger.warn('Cannot send message: WebSocket not connected (state:', this.ws?.readyState, ')');
        }
    }

    private keepAliveInterval: number | null = null;
    private keepAliveInitialTimeout: ReturnType<typeof setTimeout> | null = null;

    startKeepAlive(intervalMs: number = 30000): void {
        if (this.keepAliveInterval) {
            clearInterval(this.keepAliveInterval);
        }
        if (this.keepAliveInitialTimeout) {
            clearTimeout(this.keepAliveInitialTimeout);
        }

        const keepAlive = () => {
            if (this.isConnected()) {
                const pingMessage: PingMessage = { type: 'ping', timestamp: Date.now() };
                this.sendRaw(pingMessage);
            }
        };

        this.keepAliveInitialTimeout = setTimeout(keepAlive, 1000);
        this.keepAliveInterval = setInterval(keepAlive, intervalMs) as unknown as number;
    }

    private stopKeepAlive(): void {
        if (this.keepAliveInterval) {
            clearInterval(this.keepAliveInterval);
            this.keepAliveInterval = null;
        }
        if (this.keepAliveInitialTimeout) {
            clearTimeout(this.keepAliveInitialTimeout);
            this.keepAliveInitialTimeout = null;
        }
    }

    /**
     * Schedule the next reconnect with full-jitter exponential backoff.
     * Keeps retrying indefinitely until connected or disconnect() is called.
     */
    private scheduleReconnect(options?: { immediate?: boolean }): void {
        const gameId = this.gameId;
        if (!gameId || this.intentionalClose) return;
        if (this.isConnected()) return;

        if (options?.immediate) {
            this.clearReconnectTimeout();
            // Abort a stuck CONNECTING attempt so connect() cannot coalesce onto it.
            this.abortInFlightHandshake('Immediate reconnect');
        } else if (this.reconnectTimeout) {
            return;
        }

        const delay = options?.immediate ? 0 : computeReconnectDelayMs(this.reconnectAttempt, this.random);
        this.reconnectAttempt++;
        this.setReconnecting(true);
        this.emitReconnectStatus();
        logger.debug(`Scheduling reconnect attempt ${this.reconnectAttempt} in ${delay}ms`);

        this.reconnectTimeout = setTimeout(() => {
            this.reconnectTimeout = null;
            if (this.intentionalClose || this.isConnected() || this.gameId !== gameId) {
                if (this.isConnected()) this.setReconnecting(false);
                return;
            }
            logger.debug('Attempting auto-reconnect');
            this.connect(gameId).catch(error => {
                logger.error('Auto-reconnect failed:', error);
                // Next attempt is scheduled from doConnect's failure path (microtask).
            });
        }, delay);
    }

    private clearReconnectTimeout(): void {
        if (this.reconnectTimeout) {
            clearTimeout(this.reconnectTimeout);
            this.reconnectTimeout = null;
        }
    }

    onGameUpdate(callback: (data: TGameState, message?: StandardMessage<TGameState>) => void): void {
        this.messageHandler.onGameUpdate(callback);
    }

    onGameStarted(callback: (data: TGameState) => void): void {
        this.messageHandler.onGameStarted(callback);
    }

    onPlayerJoined(callback: (data: TGameState) => void): void {
        this.messageHandler.onPlayerJoined(callback);
    }

    onGameEnded(callback: (data: TGameState) => void): void {
        this.messageHandler.onGameEnded(callback);
    }

    onError(callback: (error: string) => void): void {
        this.messageHandler.onError(callback);
    }

    onConnected(callback: () => void): void {
        this.messageHandler.onConnected(callback);
    }

    onDisconnected(callback: () => void): void {
        this.messageHandler.onDisconnected(callback);
    }

    on<TPayload = unknown>(messageType: string, callback: (data: TPayload) => void): void {
        this.messageHandler.on<TPayload>(messageType, callback);
    }

    /**
     * Always listen for visibility / pageshow / online so room clients can recover after
     * phone lock or network blips. Soft-disconnect on hide only when enableVisibilityDisconnect.
     */
    private setupLifecycleHandlers(): void {
        this.removeLifecycleHandlers();

        if (typeof document !== 'undefined') {
            this.visibilityChangeHandler = () => {
                if (document.hidden) {
                    if (this.enableVisibilityDisconnect && this.isConnected()) {
                        logger.debug('Tab hidden - disconnecting WebSocket to save resources');
                        // Soft-close: skip auto-reconnect in onclose; keep gameId for later.
                        this.intentionalClose = true;
                        this.stopKeepAlive();
                        if (this.ws) {
                            this.ws.close(1000, 'Tab hidden');
                        }
                    }
                } else if (!this.isConnected() && this.gameId) {
                    logger.debug('Tab visible - reconnecting WebSocket');
                    this.intentionalClose = false;
                    this.scheduleReconnect({ immediate: true });
                }
            };
            document.addEventListener('visibilitychange', this.visibilityChangeHandler);
        }

        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
            this.pageshowHandler = () => {
                if (!this.isConnected() && this.gameId) {
                    logger.debug('pageshow - reconnecting WebSocket');
                    this.intentionalClose = false;
                    this.scheduleReconnect({ immediate: true });
                }
            };
            window.addEventListener('pageshow', this.pageshowHandler as EventListener);

            this.onlineHandler = () => {
                if (!this.isConnected() && this.gameId) {
                    logger.debug('Network online - reconnecting WebSocket');
                    this.intentionalClose = false;
                    this.scheduleReconnect({ immediate: true });
                }
            };
            window.addEventListener('online', this.onlineHandler);
        }
    }

    private removeLifecycleHandlers(): void {
        if (this.visibilityChangeHandler && typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', this.visibilityChangeHandler);
            this.visibilityChangeHandler = null;
        }
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            if (this.pageshowHandler) {
                window.removeEventListener('pageshow', this.pageshowHandler as EventListener);
                this.pageshowHandler = null;
            }
            if (this.onlineHandler) {
                window.removeEventListener('online', this.onlineHandler);
                this.onlineHandler = null;
            }
        }
    }
}

/** Full jitter: delay ∈ [0, min(base·2^attempt, cap)]. */
export function computeReconnectDelayMs(
    attempt: number,
    random: () => number = Math.random,
    baseMs = RECONNECT_BASE_DELAY_MS,
    capMs = RECONNECT_MAX_DELAY_MS
): number {
    const exp = Math.min(baseMs * Math.pow(2, Math.max(0, attempt)), capMs);
    return Math.floor(random() * exp);
}
