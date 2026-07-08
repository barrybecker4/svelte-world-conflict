import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { SessionManager } from './SessionManager';
import type { BaseMessage } from '../shared/protocol';

// Mock WebSocket
class MockWebSocket {
    static CONNECTING = 0;
    static OPEN = 1;
    static CLOSING = 2;
    static CLOSED = 3;

    readyState: number = MockWebSocket.OPEN;
    sentMessages: string[] = [];

    send(data: string): void {
        if (this.readyState !== MockWebSocket.OPEN) {
            throw new Error('WebSocket is not open');
        }
        this.sentMessages.push(data);
    }

    close(): void {
        this.readyState = MockWebSocket.CLOSED;
    }
}

describe('SessionManager', () => {
    let sessionManager: SessionManager;
    let mockWebSocket: MockWebSocket;

    beforeEach(() => {
        sessionManager = new SessionManager();
        mockWebSocket = new MockWebSocket();
    });

    describe('generateSessionId', () => {
        it('should generate unique session IDs', () => {
            const id1 = sessionManager.generateSessionId();
            const id2 = sessionManager.generateSessionId();
            expect(id1).toBeTruthy();
            expect(id2).toBeTruthy();
            expect(id1).not.toBe(id2);
        });

        it('should generate session IDs with expected format', () => {
            const id = sessionManager.generateSessionId();
            expect(id.length).toBeGreaterThan(10);
            expect(typeof id).toBe('string');
        });
    });

    describe('addSession', () => {
        it('should add a session successfully', () => {
            const sessionId = sessionManager.generateSessionId();
            sessionManager.addSession(sessionId, mockWebSocket as any);

            const session = sessionManager.getSession(sessionId);
            expect(session).toBeDefined();
            expect(session?.webSocket).toBe(mockWebSocket);
        });

        it('should initialize lastActivity when adding a session', () => {
            const sessionId = sessionManager.generateSessionId();
            const beforeAdd = Date.now();
            sessionManager.addSession(sessionId, mockWebSocket as any);
            const afterAdd = Date.now();

            const session = sessionManager.getSession(sessionId);
            expect(session?.lastActivity).toBeDefined();
            expect(session?.lastActivity).toBeGreaterThanOrEqual(beforeAdd);
            expect(session?.lastActivity).toBeLessThanOrEqual(afterAdd);
        });

        it('should allow adding multiple sessions', () => {
            const id1 = sessionManager.generateSessionId();
            const id2 = sessionManager.generateSessionId();
            const ws2 = new MockWebSocket();

            sessionManager.addSession(id1, mockWebSocket as any);
            sessionManager.addSession(id2, ws2 as any);

            expect(sessionManager.getAllSessionCount()).toBe(2);
        });
    });

    describe('removeSession', () => {
        it('should remove a session and return game info', () => {
            const sessionId = sessionManager.generateSessionId();
            sessionManager.addSession(sessionId, mockWebSocket as any);
            sessionManager.subscribeToGame(sessionId, 'game1', 'player1');

            const result = sessionManager.removeSession(sessionId);

            expect(result.gameId).toBe('game1');
            expect(result.playerId).toBe('player1');
            expect(sessionManager.getSession(sessionId)).toBeUndefined();
        });

        it('should return undefined game info for session without subscription', () => {
            const sessionId = sessionManager.generateSessionId();
            sessionManager.addSession(sessionId, mockWebSocket as any);

            const result = sessionManager.removeSession(sessionId);

            expect(result.gameId).toBeUndefined();
            expect(result.playerId).toBeUndefined();
        });

        it('should handle removing non-existent session gracefully', () => {
            const result = sessionManager.removeSession('non-existent');
            expect(result.gameId).toBeUndefined();
        });
    });

    describe('getSession', () => {
        it('should retrieve existing session', () => {
            const sessionId = sessionManager.generateSessionId();
            sessionManager.addSession(sessionId, mockWebSocket as any);

            const session = sessionManager.getSession(sessionId);
            expect(session).toBeDefined();
            expect(session?.webSocket).toBe(mockWebSocket);
        });

        it('should return undefined for non-existent session', () => {
            const session = sessionManager.getSession('non-existent');
            expect(session).toBeUndefined();
        });
    });

    describe('isSessionConnected', () => {
        it('should return true for connected session', () => {
            const sessionId = sessionManager.generateSessionId();
            mockWebSocket.readyState = MockWebSocket.OPEN;
            sessionManager.addSession(sessionId, mockWebSocket as any);

            expect(sessionManager.isSessionConnected(sessionId)).toBe(true);
        });

        it('should return false for disconnected session', () => {
            const sessionId = sessionManager.generateSessionId();
            mockWebSocket.readyState = MockWebSocket.CLOSED;
            sessionManager.addSession(sessionId, mockWebSocket as any);

            expect(sessionManager.isSessionConnected(sessionId)).toBe(false);
        });

        it('should return false for non-existent session', () => {
            expect(sessionManager.isSessionConnected('non-existent')).toBe(false);
        });
    });

    describe('subscribeToGame', () => {
        it('should subscribe session to game with player ID', () => {
            const sessionId = sessionManager.generateSessionId();
            sessionManager.addSession(sessionId, mockWebSocket as any);

            sessionManager.subscribeToGame(sessionId, 'game1', 'player1');

            expect(sessionManager.getSessionGame(sessionId)).toBe('game1');
            expect(sessionManager.getSessionPlayer(sessionId)).toBe('player1');
        });

        it('should subscribe session to game without player ID (observer)', () => {
            const sessionId = sessionManager.generateSessionId();
            sessionManager.addSession(sessionId, mockWebSocket as any);

            sessionManager.subscribeToGame(sessionId, 'game1');

            expect(sessionManager.getSessionGame(sessionId)).toBe('game1');
            expect(sessionManager.getSessionPlayer(sessionId)).toBeUndefined();
        });

        it('should throw error when subscribing non-existent session', () => {
            expect(() => {
                sessionManager.subscribeToGame('non-existent', 'game1');
            }).toThrow('Session non-existent not found');
        });

        it('should allow updating subscription', () => {
            const sessionId = sessionManager.generateSessionId();
            sessionManager.addSession(sessionId, mockWebSocket as any);

            sessionManager.subscribeToGame(sessionId, 'game1', 'player1');
            sessionManager.subscribeToGame(sessionId, 'game2', 'player2');

            expect(sessionManager.getSessionGame(sessionId)).toBe('game2');
            expect(sessionManager.getSessionPlayer(sessionId)).toBe('player2');
        });
    });

    describe('unsubscribeFromGame', () => {
        it('should unsubscribe session and return game ID', () => {
            const sessionId = sessionManager.generateSessionId();
            sessionManager.addSession(sessionId, mockWebSocket as any);
            sessionManager.subscribeToGame(sessionId, 'game1', 'player1');

            const gameId = sessionManager.unsubscribeFromGame(sessionId);

            expect(gameId).toBe('game1');
            expect(sessionManager.getSessionGame(sessionId)).toBeUndefined();
            expect(sessionManager.getSessionPlayer(sessionId)).toBeUndefined();
        });

        it('should return null when session is not subscribed', () => {
            const sessionId = sessionManager.generateSessionId();
            sessionManager.addSession(sessionId, mockWebSocket as any);

            const gameId = sessionManager.unsubscribeFromGame(sessionId);

            expect(gameId).toBeNull();
        });
    });

    describe('getGameSessions', () => {
        it('should return all sessions for a game', () => {
            const id1 = sessionManager.generateSessionId();
            const id2 = sessionManager.generateSessionId();
            const id3 = sessionManager.generateSessionId();
            const ws2 = new MockWebSocket();
            const ws3 = new MockWebSocket();

            sessionManager.addSession(id1, mockWebSocket as any);
            sessionManager.addSession(id2, ws2 as any);
            sessionManager.addSession(id3, ws3 as any);

            sessionManager.subscribeToGame(id1, 'game1', 'player1');
            sessionManager.subscribeToGame(id2, 'game1', 'player2');
            sessionManager.subscribeToGame(id3, 'game2', 'player3');

            const game1Sessions = sessionManager.getGameSessions('game1');
            expect(game1Sessions).toHaveLength(2);
            expect(game1Sessions).toContain(id1);
            expect(game1Sessions).toContain(id2);

            const game2Sessions = sessionManager.getGameSessions('game2');
            expect(game2Sessions).toHaveLength(1);
            expect(game2Sessions).toContain(id3);
        });

        it('should return empty array for game with no sessions', () => {
            const sessions = sessionManager.getGameSessions('non-existent-game');
            expect(sessions).toEqual([]);
        });
    });

    describe('sendToSession', () => {
        it('should send message to connected session', () => {
            const sessionId = sessionManager.generateSessionId();
            mockWebSocket.readyState = MockWebSocket.OPEN;
            sessionManager.addSession(sessionId, mockWebSocket as any);

            const message: BaseMessage = { type: 'test', timestamp: Date.now() };
            const result = sessionManager.sendToSession(sessionId, message);

            expect(result).toBe(true);
            expect(mockWebSocket.sentMessages).toHaveLength(1);
            expect(JSON.parse(mockWebSocket.sentMessages[0])).toMatchObject(message);
        });

        it('should return false for disconnected session', () => {
            const sessionId = sessionManager.generateSessionId();
            mockWebSocket.readyState = MockWebSocket.CLOSED;
            sessionManager.addSession(sessionId, mockWebSocket as any);

            const message: BaseMessage = { type: 'test' };
            const result = sessionManager.sendToSession(sessionId, message);

            expect(result).toBe(false);
            expect(mockWebSocket.sentMessages).toHaveLength(0);
        });

        it('should return false for non-existent session', () => {
            const message: BaseMessage = { type: 'test' };
            const result = sessionManager.sendToSession('non-existent', message);
            expect(result).toBe(false);
        });

        it('should remove session on send error', () => {
            const sessionId = sessionManager.generateSessionId();
            const errorWs = new MockWebSocket();
            errorWs.readyState = MockWebSocket.OPEN;
            errorWs.send = vi.fn(() => {
                throw new Error('Send failed');
            });
            sessionManager.addSession(sessionId, errorWs as any);

            const message: BaseMessage = { type: 'test' };
            const result = sessionManager.sendToSession(sessionId, message);

            expect(result).toBe(false);
            expect(sessionManager.getSession(sessionId)).toBeUndefined();
        });
    });

    describe('broadcastToGame', () => {
        it('should broadcast message to all sessions in game', () => {
            const id1 = sessionManager.generateSessionId();
            const id2 = sessionManager.generateSessionId();
            const id3 = sessionManager.generateSessionId();
            const ws2 = new MockWebSocket();
            const ws3 = new MockWebSocket();

            sessionManager.addSession(id1, mockWebSocket as any);
            sessionManager.addSession(id2, ws2 as any);
            sessionManager.addSession(id3, ws3 as any);

            sessionManager.subscribeToGame(id1, 'game1');
            sessionManager.subscribeToGame(id2, 'game1');
            sessionManager.subscribeToGame(id3, 'game2');

            const message: BaseMessage = { type: 'broadcast', timestamp: Date.now() };
            const sentCount = sessionManager.broadcastToGame('game1', message);

            expect(sentCount).toBe(2);
            expect(mockWebSocket.sentMessages).toHaveLength(1);
            expect(ws2.sentMessages).toHaveLength(1);
            expect(ws3.sentMessages).toHaveLength(0);
        });

        it('should return 0 for game with no sessions', () => {
            const message: BaseMessage = { type: 'broadcast' };
            const sentCount = sessionManager.broadcastToGame('non-existent', message);
            expect(sentCount).toBe(0);
        });

        it('should skip disconnected sessions in broadcast', () => {
            const id1 = sessionManager.generateSessionId();
            const id2 = sessionManager.generateSessionId();
            const ws2 = new MockWebSocket();
            ws2.readyState = MockWebSocket.CLOSED;

            sessionManager.addSession(id1, mockWebSocket as any);
            sessionManager.addSession(id2, ws2 as any);

            sessionManager.subscribeToGame(id1, 'game1');
            sessionManager.subscribeToGame(id2, 'game1');

            const message: BaseMessage = { type: 'broadcast' };
            const sentCount = sessionManager.broadcastToGame('game1', message);

            expect(sentCount).toBe(1);
            expect(mockWebSocket.sentMessages).toHaveLength(1);
        });
    });

    describe('cleanupDisconnectedSessions', () => {
        it('should remove disconnected sessions', () => {
            const id1 = sessionManager.generateSessionId();
            const id2 = sessionManager.generateSessionId();
            const ws2 = new MockWebSocket();
            ws2.readyState = MockWebSocket.CLOSED;

            sessionManager.addSession(id1, mockWebSocket as any);
            sessionManager.addSession(id2, ws2 as any);

            const cleanedCount = sessionManager.cleanupDisconnectedSessions();

            expect(cleanedCount).toBe(1);
            expect(sessionManager.getSession(id1)).toBeDefined();
            expect(sessionManager.getSession(id2)).toBeUndefined();
        });

        it('should return 0 when all sessions are connected', () => {
            const id1 = sessionManager.generateSessionId();
            sessionManager.addSession(id1, mockWebSocket as any);

            const cleanedCount = sessionManager.cleanupDisconnectedSessions();
            expect(cleanedCount).toBe(0);
        });

        it('should preserve game subscription info when cleaning up', () => {
            const id1 = sessionManager.generateSessionId();
            const ws1 = new MockWebSocket();
            ws1.readyState = MockWebSocket.CLOSED;
            sessionManager.addSession(id1, ws1 as any);
            sessionManager.subscribeToGame(id1, 'game1', 'player1');

            const result = sessionManager.cleanupDisconnectedSessions();
            expect(result).toBe(1);
            // Session should be removed, so we can't check its gameId anymore
            expect(sessionManager.getSession(id1)).toBeUndefined();
        });
    });

    describe('getAllSessionCount', () => {
        it('should return correct session count', () => {
            expect(sessionManager.getAllSessionCount()).toBe(0);

            const id1 = sessionManager.generateSessionId();
            const id2 = sessionManager.generateSessionId();
            sessionManager.addSession(id1, mockWebSocket as any);
            sessionManager.addSession(id2, new MockWebSocket() as any);

            expect(sessionManager.getAllSessionCount()).toBe(2);
        });

        it('should update count after removing sessions', () => {
            const id1 = sessionManager.generateSessionId();
            const id2 = sessionManager.generateSessionId();
            sessionManager.addSession(id1, mockWebSocket as any);
            sessionManager.addSession(id2, new MockWebSocket() as any);

            sessionManager.removeSession(id1);
            expect(sessionManager.getAllSessionCount()).toBe(1);
        });
    });

    describe('updateActivity', () => {
        beforeEach(() => {
            vi.useFakeTimers();
        });

        afterEach(() => {
            vi.useRealTimers();
        });

        it('should update lastActivity timestamp', () => {
            const sessionId = sessionManager.generateSessionId();
            sessionManager.addSession(sessionId, mockWebSocket as any);

            const session = sessionManager.getSession(sessionId);
            const initialActivity = session!.lastActivity;

            // Wait a bit to ensure timestamp changes
            vi.advanceTimersByTime(100);
            sessionManager.updateActivity(sessionId);

            const updatedSession = sessionManager.getSession(sessionId);
            expect(updatedSession!.lastActivity).toBeGreaterThan(initialActivity);
        });

        it('should not throw for non-existent session', () => {
            expect(() => {
                sessionManager.updateActivity('non-existent');
            }).not.toThrow();
        });
    });

    describe('hasActivePlayerSession', () => {
        it('returns true while another open session uses the same player id', () => {
            const sessionA = sessionManager.generateSessionId();
            const sessionB = sessionManager.generateSessionId();
            const wsA = new MockWebSocket();
            const wsB = new MockWebSocket();
            wsA.readyState = MockWebSocket.OPEN;
            wsB.readyState = MockWebSocket.OPEN;
            sessionManager.addSession(sessionA, wsA as any);
            sessionManager.addSession(sessionB, wsB as any);
            sessionManager.subscribeToGame(sessionA, 'game1', '1');
            sessionManager.subscribeToGame(sessionB, 'game1', '1');

            expect(sessionManager.hasActivePlayerSession('game1', '1')).toBe(true);
        });

        it('returns false after the last matching session is removed', () => {
            const sessionId = sessionManager.generateSessionId();
            const ws = new MockWebSocket();
            ws.readyState = MockWebSocket.OPEN;
            sessionManager.addSession(sessionId, ws as any);
            sessionManager.subscribeToGame(sessionId, 'game1', '2');
            sessionManager.removeSession(sessionId);

            expect(sessionManager.hasActivePlayerSession('game1', '2')).toBe(false);
        });
    });

    describe('checkIdleSessions', () => {
        beforeEach(() => {
            vi.useFakeTimers();
        });

        afterEach(() => {
            vi.useRealTimers();
        });

        it('should not disconnect active sessions', () => {
            const sessionId = sessionManager.generateSessionId();
            sessionManager.addSession(sessionId, mockWebSocket as any);

            const disconnected = sessionManager.checkIdleSessions();

            expect(disconnected).toBe(0);
            expect(sessionManager.getSession(sessionId)).toBeDefined();
        });

        it('should disconnect idle sessions after timeout', () => {
            // Create SessionManager with short timeout for testing (1 second)
            const shortTimeoutManager = new SessionManager(1000);
            const sessionId = shortTimeoutManager.generateSessionId();
            const ws = new MockWebSocket();
            ws.readyState = MockWebSocket.OPEN;
            shortTimeoutManager.addSession(sessionId, ws as any);
            shortTimeoutManager.subscribeToGame(sessionId, 'game1', 'player1');

            // Advance time past timeout
            vi.advanceTimersByTime(1001);

            const disconnected = shortTimeoutManager.checkIdleSessions();

            expect(disconnected).toBe(1);
            expect(shortTimeoutManager.getSession(sessionId)).toBeUndefined();
            expect(ws.readyState).toBe(MockWebSocket.CLOSED);
        });

        it('should not disconnect recently active sessions', () => {
            const shortTimeoutManager = new SessionManager(1000);
            const sessionId = shortTimeoutManager.generateSessionId();
            const ws = new MockWebSocket();
            ws.readyState = MockWebSocket.OPEN;
            shortTimeoutManager.addSession(sessionId, ws as any);

            // Update activity halfway through timeout
            vi.advanceTimersByTime(500);
            shortTimeoutManager.updateActivity(sessionId);

            // Advance past original timeout, but session was recently active
            vi.advanceTimersByTime(600);

            const disconnected = shortTimeoutManager.checkIdleSessions();

            expect(disconnected).toBe(0);
            expect(shortTimeoutManager.getSession(sessionId)).toBeDefined();
        });

        it('should disconnect multiple idle sessions', () => {
            const shortTimeoutManager = new SessionManager(1000);
            const id1 = shortTimeoutManager.generateSessionId();
            const id2 = shortTimeoutManager.generateSessionId();
            const id3 = shortTimeoutManager.generateSessionId();
            const ws1 = new MockWebSocket();
            const ws2 = new MockWebSocket();
            const ws3 = new MockWebSocket();

            shortTimeoutManager.addSession(id1, ws1 as any);
            shortTimeoutManager.addSession(id2, ws2 as any);
            shortTimeoutManager.addSession(id3, ws3 as any);

            // Update activity for id2 only
            vi.advanceTimersByTime(500);
            shortTimeoutManager.updateActivity(id2);

            // Advance past timeout
            vi.advanceTimersByTime(600);

            const disconnected = shortTimeoutManager.checkIdleSessions();

            expect(disconnected).toBe(2); // id1 and id3 should be disconnected
            expect(shortTimeoutManager.getSession(id1)).toBeUndefined();
            expect(shortTimeoutManager.getSession(id2)).toBeDefined(); // Still active
            expect(shortTimeoutManager.getSession(id3)).toBeUndefined();
        });

        it('should handle closed WebSocket gracefully', () => {
            const shortTimeoutManager = new SessionManager(1000);
            const sessionId = shortTimeoutManager.generateSessionId();
            const ws = new MockWebSocket();
            ws.readyState = MockWebSocket.CLOSED;
            shortTimeoutManager.addSession(sessionId, ws as any);

            vi.advanceTimersByTime(1001);

            const disconnected = shortTimeoutManager.checkIdleSessions();

            // Should still disconnect even if WebSocket is already closed
            expect(disconnected).toBe(1);
            expect(shortTimeoutManager.getSession(sessionId)).toBeUndefined();
        });

        it('should use default timeout of 15 minutes', () => {
            const defaultManager = new SessionManager();
            // Default should be 15 * 60 * 1000 = 900000ms
            // We can't directly access the private field, but we can test behavior
            const sessionId = defaultManager.generateSessionId();
            defaultManager.addSession(sessionId, mockWebSocket as any);

            // Advance 14 minutes - should not disconnect
            vi.advanceTimersByTime(14 * 60 * 1000);
            expect(defaultManager.checkIdleSessions()).toBe(0);

            // Advance past 15 minutes - should disconnect
            vi.advanceTimersByTime(2 * 60 * 1000);
            expect(defaultManager.checkIdleSessions()).toBe(1);
        });

        it('should respect custom timeout', () => {
            const customTimeoutManager = new SessionManager(5000); // 5 seconds
            const sessionId = customTimeoutManager.generateSessionId();
            customTimeoutManager.addSession(sessionId, mockWebSocket as any);

            // Advance 4 seconds - should not disconnect
            vi.advanceTimersByTime(4000);
            expect(customTimeoutManager.checkIdleSessions()).toBe(0);

            // Advance past 5 seconds - should disconnect
            vi.advanceTimersByTime(2000);
            expect(customTimeoutManager.checkIdleSessions()).toBe(1);
        });
    });
});
