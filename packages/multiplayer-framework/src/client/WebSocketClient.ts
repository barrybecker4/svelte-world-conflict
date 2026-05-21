import { MessageHandler } from './MessageHandler';
import type { WebSocketConfig } from '../shared';
import { buildWebSocketUrl } from '../shared';
import type { BaseMessage, SubscribeMessage, PingMessage, StandardMessage } from '../shared';

/**
 * Generic WebSocket client for multiplayer communication
 * @template TGameState - The type of the game state received from the server
 * @template TOutgoingMessage - The type of messages that can be sent to the server
 */
export class WebSocketClient<TGameState = unknown, TOutgoingMessage extends BaseMessage = BaseMessage> {
    private ws: WebSocket | null = null;
    private gameId: string | null = null;
    private playerId: string | null = null;
    private messageHandler: MessageHandler<TGameState>;
    private connectionTimeout: ReturnType<typeof setTimeout> | null = null;
    private config: WebSocketConfig;
    private _connected: boolean = false;
    private connectionChangeCallbacks: Set<(connected: boolean) => void> = new Set();
    private visibilityChangeHandler: (() => void) | null = null;
    private enableVisibilityDisconnect: boolean = true;
    private intentionalClose: boolean = false;
    private reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
    private subscribeExtras: Record<string, unknown> = {};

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
        // Immediately call with current state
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
        this.subscribeExtras = subscribeExtras ?? {};
        // Clear any pending reconnect attempt
        this.clearReconnectTimeout();
        this.intentionalClose = false;

        // Disconnect existing connection if any
        if (this.ws) {
            console.log('Disconnecting existing WebSocket before reconnecting');
            // Detach handlers to prevent stale callbacks from old WebSocket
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
            console.log('Connecting to WebSocket:', wsUrl);

            this.ws = new WebSocket(wsUrl);

            // Set up message handler early (messages shouldn't arrive before OPEN, but be safe)
            this.setupMessageHandler();

            // Wait for connection to establish (one-time)
            // Note: operational onclose handler will be set up after successful connection
            await this.waitForConnection();

            // Auto-start keepalive to prevent idle connection drops
            this.startKeepAlive();

            // Set up visibility change handler after successful connection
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

        // Handle incoming messages (persists for lifetime of connection)
        this.ws.onmessage = event => {
            try {
                const message = JSON.parse(event.data) as StandardMessage<TGameState>;
                console.log('📨 WebSocket message received:', {
                    type: message.type,
                    gameId: 'gameId' in message ? message.gameId : undefined,
                    hasGameState: 'gameState' in message
                });
                this.messageHandler.handleMessage(message);
            } catch (error) {
                console.error('❌ Error parsing WebSocket message:', error);
                this.messageHandler.triggerError('Failed to parse message');
            }
        };
    }

    /**
     * Set up operational handlers that persist after connection
     */
    private setupOperationalHandlers(): void {
        if (!this.ws) return;

        // Set up message handler if not already set
        this.setupMessageHandler();

        // Handle disconnection (after successful connection)
        this.ws.onclose = event => {
            console.log(`🔌 WebSocket closed: code=${event.code}, reason=${event.reason || 'none'}`);
            this.setConnected(false);
            this.stopKeepAlive();
            this.messageHandler.triggerDisconnected();

            // Auto-reconnect on unexpected close (not from disconnect() or tab-hide)
            if (!this.intentionalClose && this.gameId) {
                this.scheduleReconnect();
            }
            this.intentionalClose = false;
        };
    }

    /**
     * Wait for connection to establish, fail, or timeout
     * Uses Promise.race to handle all outcomes
     */
    private waitForConnection(): Promise<void> {
        return Promise.race([this.waitForOpen(), this.waitForFailure(), this.waitForTimeout(10000)]);
    }

    /**
     * Resolves when WebSocket opens successfully
     */
    private waitForOpen(): Promise<void> {
        return new Promise(resolve => {
            if (!this.ws) {
                resolve();
                return;
            }

            this.ws.onopen = () => {
                console.log('WebSocket connected');
                this.clearConnectionTimeout();
                this.setConnected(true);

                // Restore operational handlers (waitForFailure may have overwritten onclose)
                this.setupOperationalHandlers();

                // Send subscribe message with optional playerId for disconnect tracking
                const subscribeMessage: SubscribeMessage = {
                    type: 'subscribe',
                    gameId: this.gameId!,
                    ...this.subscribeExtras
                };
                if (this.playerId) {
                    subscribeMessage.playerId = this.playerId;
                    console.log(`🆔 [WS] Subscribing with playerId: ${this.playerId}`);
                } else {
                    console.log(`⚠️ [WS] Subscribing WITHOUT playerId (observer mode)`);
                }
                this.sendRaw(subscribeMessage);
                this.subscribeExtras = {};
                this.messageHandler.triggerConnected();

                resolve();
            };
        });
    }

    /**
     * Rejects when WebSocket fails or closes before connecting
     */
    private waitForFailure(): Promise<void> {
        return new Promise((_, reject) => {
            if (!this.ws) {
                reject(new Error('WebSocket not initialized'));
                return;
            }

            // Temporarily override error handler for initial connection
            this.ws.onerror = error => {
                console.error('❌ WebSocket error:', error);
                this.clearConnectionTimeout();
                this.messageHandler.triggerError('WebSocket connection failed');
                reject(new Error('WebSocket connection failed'));
            };

            // Temporarily override close handler for initial connection
            this.ws.onclose = event => {
                console.log(`WebSocket closed: code=${event.code}`);
                this.clearConnectionTimeout();
                this.setConnected(false);
                this.messageHandler.triggerDisconnected();
                reject(new Error(`WebSocket closed before connection established: ${event.code}`));
            };
        });
    }

    /**
     * Rejects after timeout period
     */
    private waitForTimeout(ms: number): Promise<void> {
        return new Promise((_, reject) => {
            this.connectionTimeout = setTimeout(() => {
                if (this.ws?.readyState !== WebSocket.OPEN) {
                    console.error('❌ WebSocket connection timeout');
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
        console.log('Disconnecting WebSocket');
        this.intentionalClose = true;
        this.stopKeepAlive();
        this.setConnected(false);
        this.cleanup();
        this.gameId = null;
        this.messageHandler.clearCallbacks();
    }

    isConnected(): boolean {
        return this.ws?.readyState === WebSocket.OPEN;
    }

    /**
     * Send a typed message to the server
     * @param message - The message to send (must match TOutgoingMessage type)
     */
    send(message: TOutgoingMessage): void {
        this.sendRaw(message);
    }

    /**
     * Send a raw message (internal use for framework messages)
     */
    private sendRaw(message: BaseMessage): void {
        if (this.isConnected()) {
            try {
                this.ws!.send(JSON.stringify(message));
                console.log('📤 Sent WebSocket message:', message.type);
            } catch (error) {
                console.error('❌ Error sending WebSocket message:', error);
            }
        } else {
            console.warn('⚠️ Cannot send message: WebSocket not connected (state:', this.ws?.readyState, ')');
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
     * Schedule a reconnection attempt after an unexpected disconnect.
     * Simple single retry after a short delay.
     */
    private scheduleReconnect(): void {
        if (this.reconnectTimeout) return; // already scheduled
        const gameId = this.gameId;
        if (!gameId) return;

        console.log('Scheduling reconnect in 2s...');
        this.reconnectTimeout = setTimeout(() => {
            this.reconnectTimeout = null;
            if (!this.isConnected() && this.gameId === gameId) {
                console.log('Attempting auto-reconnect...');
                this.connect(gameId).catch(error => {
                    console.error('Auto-reconnect failed:', error);
                });
            }
        }, 2000);
    }

    private clearReconnectTimeout(): void {
        if (this.reconnectTimeout) {
            clearTimeout(this.reconnectTimeout);
            this.reconnectTimeout = null;
        }
    }

    /**
     * Try to reconnect (e.g. after tab visible), with retries on failure so transient
     * failures recover without user action.
     */
    private tryReconnectWithRetries(): void {
        const gameId = this.gameId;
        if (!gameId || this.isConnected()) return;

        const delays = [0, 2000, 6000]; // immediate, then 2s, then 6s
        let attempt = 0;

        const tryOnce = (): void => {
            if (this.gameId !== gameId || this.isConnected()) return;

            console.log(
                attempt === 0
                    ? '👁️ Tab visible - reconnecting WebSocket'
                    : `Reconnect retry ${attempt + 1}/${delays.length}`
            );
            this.connect(gameId)
                .then(() => {
                    if (this.isConnected()) console.log('Reconnected after tab visible');
                })
                .catch(error => {
                    console.error('Reconnect attempt failed:', error);
                    attempt++;
                    if (attempt < delays.length) {
                        this.reconnectTimeout = setTimeout(tryOnce, delays[attempt]);
                    }
                });
        };

        tryOnce();
    }

    // Delegate callback registration to MessageHandler with proper types
    onGameUpdate(callback: (data: TGameState, message?: any) => void): void {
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

    /**
     * Register a custom message type handler with typed payload
     * Allows extending the client with game-specific message types
     * @template TPayload - The expected type of the message payload
     * @param messageType - The message type to handle
     * @param callback - The callback function with typed payload
     */
    on<TPayload = unknown>(messageType: string, callback: (data: TPayload) => void): void {
        this.messageHandler.on<TPayload>(messageType, callback);
    }

    /**
     * Set up Page Visibility API handler to disconnect when tab is hidden
     * This reduces Cloudflare usage costs by disconnecting idle tabs
     */
    private setupVisibilityHandler(): void {
        // Only set up in browser environment
        if (typeof document === 'undefined' || !this.enableVisibilityDisconnect) {
            return;
        }

        // Remove existing handler if any
        this.removeVisibilityHandler();

        this.visibilityChangeHandler = () => {
            if (document.hidden) {
                // Tab is hidden - soft close to save resources (preserve gameId and callbacks for reconnection)
                if (this.isConnected()) {
                    console.log('👁️ Tab hidden - disconnecting WebSocket to save resources');
                    this.intentionalClose = true;
                    this.stopKeepAlive();
                    if (this.ws) {
                        this.ws.close(1000, 'Tab hidden');
                    }
                }
            } else {
                // Tab is visible again - reconnect if we have a gameId, with retries on failure
                if (!this.isConnected() && this.gameId) {
                    this.tryReconnectWithRetries();
                }
            }
        };

        document.addEventListener('visibilitychange', this.visibilityChangeHandler);
    }

    /**
     * Remove the visibility change handler
     */
    private removeVisibilityHandler(): void {
        if (this.visibilityChangeHandler && typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', this.visibilityChangeHandler);
            this.visibilityChangeHandler = null;
        }
    }
}
