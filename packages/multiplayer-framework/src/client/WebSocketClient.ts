import { MessageHandler } from './MessageHandler';
import type { WebSocketConfig } from '../shared';
import { buildWebSocketUrl, logger } from '../shared';
import type { BaseMessage, SubscribeMessage, PingMessage, StandardMessage } from '../shared';

/**
 * Generic WebSocket client for multiplayer communication
 * @template TGameState - The type of the game state received from the server
 * @template TOutgoingMessage - The type of messages that can be sent to the server
 */
export class WebSocketClient<TGameState = unknown, TOutgoingMessage extends BaseMessage = BaseMessage> {
    private ws: WebSocket | null = null;
    private gameId: string | null = null;
    private readonly playerId: string | null = null;
    private messageHandler: MessageHandler<TGameState>;
    private connectionTimeout: ReturnType<typeof setTimeout> | null = null;
    private readonly config: WebSocketConfig;
    private _connected: boolean = false;
    private connectionChangeCallbacks: Set<(connected: boolean) => void> = new Set();
    private visibilityChangeHandler: (() => void) | null = null;
    private enableVisibilityDisconnect: boolean = true;
    private intentionalClose: boolean = false;
    private reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
    private subscribeExtras: Record<string, unknown> = {};
    private connectPromise: Promise<void> | null = null;
    /** gameId of the in-flight `connect` (set before `doConnect` mutates `this.gameId`). */
    private pendingConnectGameId: string | null = null;
    private reconnectAttempt = 0;
    private readonly maxReconnectAttempts = 5;

    constructor(config: WebSocketConfig, playerId?: string, enableVisibilityDisconnect: boolean = true) {
        this.config = config;
        this.playerId = playerId || null;
        this.messageHandler = new MessageHandler<TGameState>();
        this.enableVisibilityDisconnect = enableVisibilityDisconnect;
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

    private setConnected(value: boolean): void {
        if (this._connected !== value) {
            this._connected = value;
            this.connectionChangeCallbacks.forEach(cb => cb(value));
        }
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
        this.subscribeExtras = subscribeExtras ?? {};
        this.clearReconnectTimeout();
        this.intentionalClose = false;

        if (this.ws) {
            logger.debug('Disconnecting existing WebSocket before reconnecting');
            this.ws.onopen = null;
            this.ws.onclose = null;
            this.ws.onerror = null;
            this.ws.onmessage = null;

            if (this.ws.readyState !== WebSocket.CLOSED && this.ws.readyState !== WebSocket.CLOSING) {
                this.ws.close(1000, 'Reconnecting');
            }
            this.ws = null;
            this.setConnected(false);
        }

        this.gameId = gameId;

        try {
            const wsUrl = buildWebSocketUrl(gameId, this.config);
            logger.debug('Connecting to WebSocket:', wsUrl);

            this.ws = new WebSocket(wsUrl);
            this.setupMessageHandler();
            await this.waitForConnection();
            this.reconnectAttempt = 0;
            this.startKeepAlive();
            this.setupVisibilityHandler();
        } catch (error) {
            this.clearConnectionTimeout();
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
        this.removeVisibilityHandler();
        this.setConnected(false);
        if (this.ws) {
            this.ws.onopen = null;
            this.ws.onclose = null;
            this.ws.onerror = null;
            this.ws.onmessage = null;

            if (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) {
                this.ws.close(1000, 'Client cleanup');
            }
            this.ws = null;
        }
    }

    disconnect(): void {
        logger.debug('Disconnecting WebSocket');
        this.intentionalClose = true;
        this.reconnectAttempt = 0;
        this.stopKeepAlive();
        this.setConnected(false);
        this.cleanup();
        this.gameId = null;
        this.messageHandler.clearCallbacks();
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

    private scheduleReconnect(): void {
        if (this.reconnectTimeout) return;
        const gameId = this.gameId;
        if (!gameId) return;

        if (this.reconnectAttempt >= this.maxReconnectAttempts) {
            logger.warn('Max auto-reconnect attempts reached');
            return;
        }

        const delay = Math.min(2000 * Math.pow(2, this.reconnectAttempt), 30000);
        this.reconnectAttempt++;
        logger.debug(
            `Scheduling reconnect attempt ${this.reconnectAttempt}/${this.maxReconnectAttempts} in ${delay}ms`
        );

        this.reconnectTimeout = setTimeout(() => {
            this.reconnectTimeout = null;
            if (!this.isConnected() && this.gameId === gameId) {
                logger.debug('Attempting auto-reconnect');
                this.connect(gameId).catch(error => {
                    logger.error('Auto-reconnect failed:', error);
                });
            }
        }, delay);
    }

    private clearReconnectTimeout(): void {
        if (this.reconnectTimeout) {
            clearTimeout(this.reconnectTimeout);
            this.reconnectTimeout = null;
        }
    }

    private tryReconnectWithRetries(): void {
        const gameId = this.gameId;
        if (!gameId || this.isConnected()) return;

        const delays = [0, 2000, 6000];
        let attempt = 0;

        const tryOnce = (): void => {
            if (this.gameId !== gameId || this.isConnected()) return;

            logger.debug(
                attempt === 0
                    ? 'Tab visible - reconnecting WebSocket'
                    : `Reconnect retry ${attempt + 1}/${delays.length}`
            );
            this.connect(gameId)
                .then(() => {
                    if (this.isConnected()) logger.debug('Reconnected after tab visible');
                })
                .catch(error => {
                    logger.error('Reconnect attempt failed:', error);
                    attempt++;
                    if (attempt < delays.length) {
                        this.clearReconnectTimeout();
                        this.reconnectTimeout = setTimeout(tryOnce, delays[attempt]);
                    }
                });
        };

        tryOnce();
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

    private setupVisibilityHandler(): void {
        if (typeof document === 'undefined' || !this.enableVisibilityDisconnect) {
            return;
        }

        this.removeVisibilityHandler();

        this.visibilityChangeHandler = () => {
            if (document.hidden) {
                if (this.isConnected()) {
                    logger.debug('Tab hidden - disconnecting WebSocket to save resources');
                    this.intentionalClose = true;
                    this.stopKeepAlive();
                    if (this.ws) {
                        this.ws.close(1000, 'Tab hidden');
                    }
                }
            } else if (!this.isConnected() && this.gameId) {
                this.tryReconnectWithRetries();
            }
        };

        document.addEventListener('visibilitychange', this.visibilityChangeHandler);
    }

    private removeVisibilityHandler(): void {
        if (this.visibilityChangeHandler && typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', this.visibilityChangeHandler);
            this.visibilityChangeHandler = null;
        }
    }
}
