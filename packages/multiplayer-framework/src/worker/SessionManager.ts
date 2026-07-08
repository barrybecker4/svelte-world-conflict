import type { BaseMessage } from '../shared/protocol';

/**
 * Session info including game subscription and player identity
 */
export interface SessionInfo {
    webSocket: WebSocket;
    gameId?: string;
    playerId?: string;
    lastActivity: number; // Timestamp of last non-ping activity
}

/**
 * Result of removing a session
 */
export interface SessionRemovalResult {
    gameId?: string;
    playerId?: string;
}

/**
 * Manages WebSocket sessions and game subscriptions
 */
export class SessionManager {
    private sessions: Map<string, SessionInfo>;
    private readonly idleTimeoutMs: number;

    constructor(idleTimeoutMs: number = 15 * 60 * 1000) {
        // Default: 15 minutes idle timeout
        this.sessions = new Map();
        this.idleTimeoutMs = idleTimeoutMs;
    }

    generateSessionId(): string {
        return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
    }

    addSession(sessionId: string, webSocket: WebSocket): void {
        this.sessions.set(sessionId, {
            webSocket,
            lastActivity: Date.now()
        });
        // Reduced logging to prevent memory accumulation
        console.log(`[SM] Add ${sessionId.substring(0, 8)} (total: ${this.sessions.size})`);
    }

    removeSession(sessionId: string): SessionRemovalResult {
        const session = this.sessions.get(sessionId);
        const result: SessionRemovalResult = {
            gameId: session?.gameId,
            playerId: session?.playerId
        };

        this.sessions.delete(sessionId);

        // Reduced logging - only log if we actually removed something
        if (session) {
            console.log(`[SM] Remove ${sessionId.substring(0, 8)} (remaining: ${this.sessions.size})`);
        }

        return result;
    }

    getSession(sessionId: string): SessionInfo | undefined {
        return this.sessions.get(sessionId);
    }

    isSessionConnected(sessionId: string): boolean {
        const session = this.sessions.get(sessionId);
        return session !== undefined && session.webSocket.readyState === WebSocket.OPEN;
    }

    subscribeToGame(sessionId: string, gameId: string, playerId?: string): void {
        const session = this.sessions.get(sessionId);
        if (!session) {
            throw new Error(`Session ${sessionId} not found`);
        }

        session.gameId = gameId;
        if (playerId) {
            session.playerId = playerId;
            // Reduced logging
            console.log(`[SM] ${sessionId.substring(0, 8)} → ${gameId.substring(0, 12)} as ${playerId}`);
        }
    }

    unsubscribeFromGame(sessionId: string): string | null {
        const session = this.sessions.get(sessionId);
        if (session?.gameId) {
            const gameId = session.gameId;
            session.gameId = undefined;
            session.playerId = undefined;
            // Reduced logging
            return gameId;
        }
        return null;
    }

    getSessionGame(sessionId: string): string | undefined {
        return this.sessions.get(sessionId)?.gameId;
    }

    getSessionPlayer(sessionId: string): string | undefined {
        return this.sessions.get(sessionId)?.playerId;
    }

    getGameSessions(gameId: string): string[] {
        const gameSessions: string[] = [];
        for (const [sessionId, session] of this.sessions.entries()) {
            if (session.gameId === gameId) {
                gameSessions.push(sessionId);
            }
        }
        return gameSessions;
    }

    hasActivePlayerSession(gameId: string, playerId: string): boolean {
        for (const session of this.sessions.values()) {
            if (
                session.gameId === gameId &&
                session.playerId === playerId &&
                session.webSocket.readyState === WebSocket.OPEN
            ) {
                return true;
            }
        }
        return false;
    }

    /**
     * Send a typed message to a specific session
     * @template TMessage - The type of message being sent
     */
    sendToSession<TMessage extends BaseMessage>(sessionId: string, message: TMessage): boolean {
        // Fast path: serialize once here, but avoid verbose logging (large messages can be frequent).
        const session = this.sessions.get(sessionId);
        if (session && session.webSocket.readyState === WebSocket.OPEN) {
            try {
                const serialized = JSON.stringify(message);
                session.webSocket.send(serialized);
                return true;
            } catch (error) {
                console.error(`Error sending to session ${sessionId}:`, error);
                this.removeSession(sessionId);
                return false;
            }
        } else {
            console.warn(
                `⚠Cannot send to session ${sessionId}: WebSocket not open (readyState: ${session?.webSocket.readyState})`
            );
            return false;
        }
    }

    /**
     * Send a pre-serialized message to a specific session.
     * This avoids re-running JSON.stringify per recipient during broadcasts.
     */
    private sendSerializedToSession(sessionId: string, serialized: string): boolean {
        const session = this.sessions.get(sessionId);
        if (session && session.webSocket.readyState === WebSocket.OPEN) {
            try {
                session.webSocket.send(serialized);
                return true;
            } catch (error) {
                console.error(`Error sending to session ${sessionId}:`, error);
                this.removeSession(sessionId);
                return false;
            }
        }
        return false;
    }

    /**
     * Broadcast a typed message to all sessions in a game
     * @template TMessage - The type of message being broadcast
     */
    broadcastToGame<TMessage extends BaseMessage>(gameId: string, message: TMessage): number {
        let sentCount = 0;
        const gameSessions = this.getGameSessions(gameId);

        if (gameSessions.length === 0) {
            return 0;
        }

        let serialized: string;
        try {
            serialized = JSON.stringify(message);
        } catch (error) {
            console.error(`Error serializing broadcast message for game ${gameId}:`, error);
            return 0;
        }

        for (const sessionId of gameSessions) {
            if (this.sendSerializedToSession(sessionId, serialized)) {
                sentCount++;
            }
        }

        return sentCount;
    }

    cleanupDisconnectedSessions(): number {
        let cleanedCount = 0;

        for (const [sessionId, session] of this.sessions.entries()) {
            if (session.webSocket.readyState !== WebSocket.OPEN) {
                this.removeSession(sessionId);
                cleanedCount++;
            }
        }

        // Reduced logging - only log if significant cleanup happened
        if (cleanedCount > 0) {
            console.log(`[SM] Cleaned ${cleanedCount} disconnected (remaining: ${this.sessions.size})`);
        }

        return cleanedCount;
    }

    getAllSessionCount(): number {
        return this.sessions.size;
    }

    /**
     * Update the last activity timestamp for a session
     * Should be called for non-ping messages (pings are keep-alive, not real activity)
     */
    updateActivity(sessionId: string): void {
        const session = this.sessions.get(sessionId);
        if (session) {
            session.lastActivity = Date.now();
        }
    }

    /**
     * Check for idle sessions and disconnect them
     * @returns Number of sessions disconnected
     */
    checkIdleSessions(): number {
        const now = Date.now();
        let disconnectedCount = 0;
        const sessionsToDisconnect: string[] = [];

        for (const [sessionId, session] of this.sessions.entries()) {
            const idleTime = now - session.lastActivity;
            if (idleTime > this.idleTimeoutMs) {
                sessionsToDisconnect.push(sessionId);
            }
        }

        // Disconnect idle sessions
        for (const sessionId of sessionsToDisconnect) {
            const session = this.sessions.get(sessionId);
            if (session) {
                // Reduced logging - only log essential info
                const idleTime = Math.round((now - session.lastActivity) / 1000);
                console.log(
                    `[SM] Idle ${sessionId.substring(0, 8)}: ${idleTime}s (game=${session.gameId?.substring(0, 12) || 'none'})`
                );
                try {
                    session.webSocket.close(1000, 'Idle timeout');
                } catch (e) {
                    // Ignore errors - session may already be closed
                }
                this.removeSession(sessionId);
                disconnectedCount++;
            }
        }

        // Reduced logging - only log if sessions were disconnected
        if (disconnectedCount > 0) {
            console.log(`[SM] Disconnected ${disconnectedCount} idle (remaining: ${this.sessions.size})`);
        }

        return disconnectedCount;
    }
}
