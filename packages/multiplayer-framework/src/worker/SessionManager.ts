import type { BaseMessage } from '../shared/types';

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
    return (
      Math.random().toString(36).substring(2, 15) +
      Math.random().toString(36).substring(2, 15)
    );
  }

  addSession(sessionId: string, webSocket: WebSocket): void {
    this.sessions.set(sessionId, { 
      webSocket, 
      lastActivity: Date.now() 
    });
    console.log(`Session ${sessionId} added`);
  }

  removeSession(sessionId: string): SessionRemovalResult {
    console.log(`Session ${sessionId} disconnected`);
    const session = this.sessions.get(sessionId);
    const result: SessionRemovalResult = {
      gameId: session?.gameId,
      playerId: session?.playerId
    };
    
    this.sessions.delete(sessionId);
    
    return result;
  }

  getSession(sessionId: string): SessionInfo | undefined {
    return this.sessions.get(sessionId);
  }

  isSessionConnected(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    return session !== undefined && session.webSocket.readyState === 1;
  }

  subscribeToGame(sessionId: string, gameId: string, playerId?: string): void {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    session.gameId = gameId;
    if (playerId) {
      session.playerId = playerId;
      console.log(`Session ${sessionId} subscribed to game ${gameId} as player ${playerId}`);
    } else {
      console.log(`Session ${sessionId} subscribed to game ${gameId} (no player ID - observer)`);
    }
  }

  unsubscribeFromGame(sessionId: string): string | null {
    const session = this.sessions.get(sessionId);
    if (session?.gameId) {
      const gameId = session.gameId;
      session.gameId = undefined;
      session.playerId = undefined;
      console.log(`Session ${sessionId} unsubscribed from game ${gameId}`);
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

  /**
   * Send a typed message to a specific session
   * @template TMessage - The type of message being sent
   */
  sendToSession<TMessage extends BaseMessage>(sessionId: string, message: TMessage): boolean {
    // Fast path: serialize once here, but avoid verbose logging (large messages can be frequent).
    const session = this.sessions.get(sessionId);
    // Use numeric constant 1 for OPEN state
    if (session && session.webSocket.readyState === 1) {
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
    if (session && session.webSocket.readyState === 1) {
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
      if (session.webSocket.readyState !== 1) {
        this.removeSession(sessionId);
        cleanedCount++;
      }
    }

    if (cleanedCount > 0) {
      console.log(`Cleaned up ${cleanedCount} disconnected sessions`);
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
        const idleTime = Math.round((now - session.lastActivity) / 1000);
        console.log(
          `⏱️ [DO] Disconnecting idle session ${sessionId} ` +
          `(idle for ${idleTime}s, gameId: ${session.gameId || 'none'}, playerId: ${session.playerId || 'none'})`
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

    if (disconnectedCount > 0) {
      console.log(`✅ [DO] Disconnected ${disconnectedCount} idle session(s)`);
    }

    return disconnectedCount;
  }
}
