import { SessionManager } from './SessionManager';
import { GameStateStore } from './GameStateStore';
import { getCorsHeaders } from './http-utils';
import type {
    BaseMessage,
    SubscribeMessage,
    SubscribedMessage,
    UnsubscribedMessage,
    PongMessage,
    ErrorMessage,
    NotificationPayload,
    NotificationResponse,
    PlayerEventPayload
} from '../shared/types';

/**
 * Environment bindings for the WebSocket worker
 */
export interface WebSocketServerEnv {
    WORKER_URL?: string;
    [key: string]: unknown;
}

/**
 * WebSocket Server Durable Object
 * Manages WebSocket connections and game state for a specific game
 */
/** Log notify at most every N to reduce heap churn on long-lived DO */
const NOTIFY_LOG_EVERY_N = 60;

export class WebSocketServer {
    private state: DurableObjectState;
    private env: WebSocketServerEnv;
    private sessionManager: SessionManager;
    private gameStateStore: GameStateStore;
    private readonly gameRecordStorageKey = 'gameRecord';
    private notifyCount = 0;

    constructor(state: DurableObjectState, env: WebSocketServerEnv) {
        this.state = state;
        this.env = env;
        this.sessionManager = new SessionManager();
        this.gameStateStore = new GameStateStore(state.storage, this.gameRecordStorageKey);
    }

    async fetch(request: Request): Promise<Response> {
        const url = new URL(request.url);

        // Check for idle sessions on each request (lightweight check)
        // This ensures idle connections are cleaned up even if no messages are received
        this.checkIdleConnections();

        if (url.pathname === '/websocket') {
            return this.handleWebSocketUpgrade(request);
        }

        if (url.pathname === '/notify' && request.method === 'POST') {
            return this.handleNotification(request);
        }

        // Strongly-consistent game record storage (used by the game app to avoid KV consistency issues)
        if (url.pathname === '/state') {
            return this.gameStateStore.handleRequest(request);
        }

        return new Response('Not found', { status: 404 });
    }

    handleWebSocketUpgrade(request: Request): Response {
        if (request.headers.get('Upgrade') !== 'websocket') {
            return new Response('Expected websocket', { status: 400 });
        }

        const webSocketPair = new WebSocketPair();
        const [client, server] = Object.values(webSocketPair);

        const sessionId = this.sessionManager.generateSessionId();
        server.accept();
        this.sessionManager.addSession(sessionId, server);

        // Extract request metadata for debugging cross-region issues
        const url = new URL(request.url);
        const gameId = url.searchParams.get('gameId') || 'unknown';
        const cfInfo = (request as Request & { cf?: Record<string, unknown> }).cf || {};

        // Reduced logging to prevent memory accumulation - only log essential info
        console.log(`[DO] Connect: ${sessionId.substring(0, 8)} game=${gameId.substring(0, 12)}`);

        // Create cleanup function to avoid memory leaks from closures
        const cleanupSession = (reason: string) => {
            const { gameId, playerId } = this.sessionManager.removeSession(sessionId);

            // If player was identified, notify the game application about the disconnect
            if (gameId && playerId) {
                // Don't await - fire and forget to avoid blocking cleanup
                this.notifyPlayerDisconnect(gameId, playerId).catch(err => {
                    console.error(`[DO] Error notifying disconnect for ${playerId}:`, err);
                });
            }
        };

        // Handle incoming messages
        const messageHandler = (event: MessageEvent) => {
            try {
                const message = JSON.parse(event.data as string) as BaseMessage;
                // Reduce logging verbosity - only log message type, not full objects
                if (message.type !== 'ping') {
                    console.log(`[DO] ${sessionId.substring(0, 8)}: ${message.type}`);
                }
                this.handleMessage(sessionId, message);
            } catch (error) {
                console.error(
                    `[DO] Parse error ${sessionId.substring(0, 8)}:`,
                    error instanceof Error ? error.message : String(error)
                );
                const errorMsg: ErrorMessage = {
                    type: 'error',
                    error: 'Invalid message format',
                    timestamp: Date.now()
                };
                this.sessionManager.sendToSession(sessionId, errorMsg);
            }
        };

        server.addEventListener('message', messageHandler);

        server.addEventListener('close', event => {
            console.log(`[DO] Close ${sessionId.substring(0, 8)}: code=${event.code}`);
            cleanupSession('close');
        });

        server.addEventListener('error', event => {
            console.error(
                `[DO] Error ${sessionId.substring(0, 8)}:`,
                event instanceof Error ? event.message : 'Unknown error'
            );
            cleanupSession('error');
        });

        // Return the client side of the WebSocket pair
        return new Response(null, {
            status: 101,
            webSocket: client
        });
    }

    /**
     * Handle HTTP notification requests (from the main app)
     */
    async handleNotification(request: Request): Promise<Response> {
        const corsHeaders = getCorsHeaders('POST, OPTIONS');

        try {
            let bodyText: string;
            if (request.headers.get('Content-Encoding') === 'gzip') {
                const buffer = await request.arrayBuffer();
                const stream = new DecompressionStream('gzip');
                const writer = stream.writable.getWriter();
                writer.write(buffer);
                writer.close();
                bodyText = await new Response(stream.readable).text();
            } else {
                bodyText = await request.text();
            }
            const body = JSON.parse(bodyText) as NotificationPayload;
            const { gameId, message } = body;

            if (!gameId || !message) {
                console.error('❌ [DO] Invalid notification request:', {
                    hasGameId: !!gameId,
                    hasMessage: !!message,
                    body
                });
                return new Response(
                    JSON.stringify({
                        error: 'Missing gameId or message'
                    }),
                    {
                        status: 400,
                        headers: corsHeaders
                    }
                );
            }

            const allSessions = this.sessionManager.getAllSessionCount();
            const gameSessions = this.sessionManager.getGameSessions(gameId);

            this.notifyCount++;
            if (this.notifyCount % NOTIFY_LOG_EVERY_N === 0) {
                const payloadSizeKB = Math.round(new TextEncoder().encode(JSON.stringify(message)).length / 1024);
                console.log(
                    `[DO] Notify ${gameId.substring(0, 12)}: type=${message.type} sessions=${gameSessions.length}/${allSessions} size=${payloadSizeKB}KB (every ${NOTIFY_LOG_EVERY_N})`
                );
            }

            const sentCount = this.sessionManager.broadcastToGame(gameId, message);

            if (sentCount === 0) {
                console.warn(
                    `[DO] No recipients for ${gameId.substring(0, 12)}: ${message.type} (found ${gameSessions.length} sessions)`
                );
            }

            const response: NotificationResponse & { totalSessions: number; gameSessions: number } = {
                success: true,
                sentCount,
                gameId,
                totalSessions: allSessions,
                gameSessions: gameSessions.length
            };

            return new Response(JSON.stringify(response), {
                status: 200,
                headers: corsHeaders
            });
        } catch (error) {
            console.error('❌ [DO] Error handling notification:', error);
            return new Response(
                JSON.stringify({
                    error: 'Error processing notification',
                    details: (error as Error).message
                }),
                {
                    status: 500,
                    headers: corsHeaders
                }
            );
        }
    }

    handleMessage(sessionId: string, message: BaseMessage): void {
        // Reduced logging - only log non-ping messages
        if (message.type !== 'ping') {
            const gameId = 'gameId' in message && typeof message.gameId === 'string' ? message.gameId : undefined;
            console.log(
                `[DO] ${sessionId.substring(0, 8)}: ${message.type}${gameId ? ` game=${gameId.substring(0, 12)}` : ''}`
            );
        }

        // Update activity for non-ping messages (pings are keep-alive, not real activity)
        // This allows us to distinguish between active users and idle connections
        if (message.type !== 'ping') {
            this.sessionManager.updateActivity(sessionId);
        }

        switch (message.type) {
            case 'subscribe': {
                const subscribeMsg = message as SubscribeMessage;
                this.handleSubscribe(sessionId, subscribeMsg.gameId, subscribeMsg.playerId);
                break;
            }

            case 'unsubscribe':
                this.handleUnsubscribe(sessionId);
                break;

            case 'ping': {
                const pongMsg: PongMessage = {
                    type: 'pong',
                    timestamp: Date.now()
                };
                this.sessionManager.sendToSession(sessionId, pongMsg);
                break;
            }

            default: {
                console.warn(`Unknown message type from ${sessionId}: ${message.type}`);
                const errorMsg: ErrorMessage = {
                    type: 'error',
                    error: `Unknown message type: ${message.type}`,
                    timestamp: Date.now()
                };
                this.sessionManager.sendToSession(sessionId, errorMsg);
            }
        }
    }

    handleSubscribe(sessionId: string, gameId: string, playerId?: string): void {
        if (!gameId) {
            console.error(`❌ [DO] Session ${sessionId} tried to subscribe without gameId`);
            const errorMsg: ErrorMessage = {
                type: 'error',
                error: 'Missing gameId',
                timestamp: Date.now()
            };
            this.sessionManager.sendToSession(sessionId, errorMsg);
            return;
        }

        const allSessions = this.sessionManager.getAllSessionCount();
        const existingGameSessions = this.sessionManager.getGameSessions(gameId);

        // Reduced logging - don't log full session arrays
        console.log(
            `[DO] Subscribe ${sessionId.substring(0, 8)} to ${gameId.substring(0, 12)}: ${playerId || 'observer'} (${existingGameSessions.length}/${allSessions} sessions)`
        );

        try {
            this.sessionManager.subscribeToGame(sessionId, gameId, playerId);
            const updatedGameSessions = this.sessionManager.getGameSessions(gameId);

            // Reduced logging
            console.log(
                `[DO] Subscribed ${sessionId.substring(0, 8)}: ${updatedGameSessions.length} sessions for ${gameId.substring(0, 12)}`
            );

            const subscribedMsg: SubscribedMessage = {
                type: 'subscribed',
                gameId,
                timestamp: Date.now()
            };
            this.sessionManager.sendToSession(sessionId, subscribedMsg);
        } catch (error) {
            console.error(`❌ [DO] Error subscribing session ${sessionId} to game ${gameId}:`, error);
            const errorMsg: ErrorMessage = {
                type: 'error',
                error: (error as Error).message,
                timestamp: Date.now()
            };
            this.sessionManager.sendToSession(sessionId, errorMsg);
        }
    }

    handleUnsubscribe(sessionId: string): void {
        const gameId = this.sessionManager.unsubscribeFromGame(sessionId);
        if (gameId) {
            console.log(`Session ${sessionId} unsubscribed from game ${gameId}`);
            const unsubscribedMsg: UnsubscribedMessage = {
                type: 'unsubscribed',
                gameId,
                timestamp: Date.now()
            };
            this.sessionManager.sendToSession(sessionId, unsubscribedMsg);
        }
    }

    /**
     * Check for idle connections and disconnect them
     * Called periodically to clean up inactive sessions
     */
    private checkIdleConnections(): void {
        this.sessionManager.checkIdleSessions();
        // Also clean up disconnected sessions that weren't properly removed
        this.sessionManager.cleanupDisconnectedSessions();
    }

    /**
     * Notify the game application that a player has disconnected
     * Uses convention-based endpoint: POST /api/game/{gameId}/player-event
     * This allows game-specific handling of disconnects (elimination, grace period, etc.)
     */
    async notifyPlayerDisconnect(gameId: string, playerId: string): Promise<void> {
        try {
            // Reduced logging
            console.log(`[DO] Disconnect ${playerId} from ${gameId.substring(0, 12)}`);

            // Build the notification URL
            // In production, this should point to the application's API
            // The env.WORKER_URL should be set to the application's base URL
            const baseUrl = this.env.WORKER_URL || 'http://localhost:5173';
            const url = `${baseUrl}/api/game/${gameId}/player-event`;

            const payload: PlayerEventPayload = {
                type: 'disconnect',
                playerId,
                timestamp: Date.now()
            };

            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            });

            if (!response.ok && response.status !== 404) {
                console.warn(`[DO] Disconnect notify failed: ${response.status}`);
            }
        } catch (error) {
            // Log but don't throw - disconnect notifications are best-effort
            console.error(`[DO] Disconnect notify error:`, error instanceof Error ? error.message : String(error));
        }
    }
}
