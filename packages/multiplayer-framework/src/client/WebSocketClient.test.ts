import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { WebSocketClient } from './WebSocketClient';
import type { WebSocketConfig, BaseMessage } from '../shared';
import { logger } from '../shared';

// Mock window for buildWebSocketUrl (must be set before imports that use it)
if (typeof global.window === 'undefined') {
    global.window = {
        location: {
            hostname: 'localhost',
            port: '5173'
        }
    } as any;
}

// Node vitest environment has no DOM CloseEvent.
if (typeof (global as any).CloseEvent === 'undefined') {
    (global as any).CloseEvent = class CloseEvent extends Event {
        code: number;
        reason: string;
        wasClean: boolean;
        constructor(type: string, init?: { code?: number; reason?: string; wasClean?: boolean }) {
            super(type);
            this.code = init?.code ?? 0;
            this.reason = init?.reason ?? '';
            this.wasClean = init?.wasClean ?? false;
        }
    };
}

// Mock WebSocket
class MockWebSocket {
    static CONNECTING = 0;
    static OPEN = 1;
    static CLOSING = 2;
    static CLOSED = 3;

    readyState: number = MockWebSocket.CONNECTING;
    url: string;
    onopen: ((event: Event) => void) | null = null;
    onclose: ((event: CloseEvent) => void) | null = null;
    onerror: ((event: Event) => void) | null = null;
    onmessage: ((event: MessageEvent) => void) | null = null;
    sentMessages: string[] = [];

    constructor(url: string) {
        this.url = url;
        // Simulate async connection
        setTimeout(() => {
            if (this.readyState === MockWebSocket.CONNECTING) {
                this.readyState = MockWebSocket.OPEN;
                if (this.onopen) {
                    this.onopen(new Event('open'));
                }
            }
        }, 10);
    }

    send(data: string): void {
        this.sentMessages.push(data);
    }

    close(code?: number, reason?: string): void {
        this.readyState = MockWebSocket.CLOSING;
        setTimeout(() => {
            this.readyState = MockWebSocket.CLOSED;
            if (this.onclose) {
                this.onclose(new CloseEvent('close', { code: code || 1000, reason }));
            }
        }, 10);
    }

    // Helper methods for testing
    simulateOpen(): void {
        this.readyState = MockWebSocket.OPEN;
        if (this.onopen) {
            this.onopen(new Event('open'));
        }
    }

    simulateClose(code: number = 1000, reason?: string): void {
        this.readyState = MockWebSocket.CLOSED;
        if (this.onclose) {
            this.onclose(new CloseEvent('close', { code, reason }));
        }
    }

    simulateError(): void {
        if (this.onerror) {
            this.onerror(new Event('error'));
        }
    }

    simulateMessage(data: any): void {
        if (this.onmessage) {
            this.onmessage(new MessageEvent('message', { data: JSON.stringify(data) }));
        }
    }
}

// Store original WebSocket
const OriginalWebSocket = global.WebSocket;

describe('WebSocketClient', () => {
    let mockWs: MockWebSocket | null = null;
    const mockConfig: WebSocketConfig = {
        workerUrl: 'test-worker.workers.dev',
        localHost: 'localhost:8787'
    };

    beforeEach(() => {
        // Replace global WebSocket with our mock
        global.WebSocket = MockWebSocket as any;
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
        global.WebSocket = OriginalWebSocket;
        mockWs = null;
    });

    describe('constructor', () => {
        it('should create client with config', () => {
            const client = new WebSocketClient(mockConfig);
            expect(client).toBeDefined();
            expect(client.connected).toBe(false);
        });

        it('should create client with playerId', () => {
            const client = new WebSocketClient(mockConfig, 'player-123');
            expect(client).toBeDefined();
        });
    });

    describe('connection state', () => {
        it('should track connection state', () => {
            const client = new WebSocketClient(mockConfig);
            expect(client.connected).toBe(false);
        });

        it('should provide connection state getter', () => {
            const client = new WebSocketClient(mockConfig);
            expect(typeof client.connected).toBe('boolean');
        });
    });

    describe('onConnectionChange', () => {
        it('should call callback immediately with current state', () => {
            const client = new WebSocketClient(mockConfig);
            const callback = vi.fn();

            client.onConnectionChange(callback);

            expect(callback).toHaveBeenCalledOnce();
            expect(callback).toHaveBeenCalledWith(false);
        });

        it('should return unsubscribe function', () => {
            const client = new WebSocketClient(mockConfig);
            const callback = vi.fn();

            const unsubscribe = client.onConnectionChange(callback);
            expect(typeof unsubscribe).toBe('function');

            unsubscribe();
            // Should not be called again after unsubscribe
            const callCount = callback.mock.calls.length;
            // Trigger a connection change
            client.connect('test-game').catch(() => {});
            vi.advanceTimersByTime(20);
            expect(callback.mock.calls.length).toBe(callCount);
        });

        it('should notify callbacks on connection state changes', async () => {
            const client = new WebSocketClient(mockConfig);
            const callback = vi.fn();

            client.onConnectionChange(callback);
            callback.mockClear(); // Clear initial call

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            expect(callback).toHaveBeenCalledWith(true);
        });
    });

    describe('connect', () => {
        it('should establish WebSocket connection', async () => {
            const client = new WebSocketClient(mockConfig);

            const connectPromise = client.connect('test-game-123');
            vi.advanceTimersByTime(20);
            await connectPromise;

            expect(client.connected).toBe(true);
            expect(client.isConnected()).toBe(true);
        });

        it('should send subscribe message on connection', async () => {
            const client = new WebSocketClient(mockConfig);

            const connectPromise = client.connect('test-game-123');
            vi.advanceTimersByTime(20);
            await connectPromise;

            // Get the mock WebSocket instance
            const ws = (client as any).ws as MockWebSocket;
            expect(ws.sentMessages.length).toBeGreaterThan(0);
            const subscribeMsg = JSON.parse(ws.sentMessages[0]);
            expect(subscribeMsg.type).toBe('subscribe');
            expect(subscribeMsg.gameId).toBe('test-game-123');
        });

        it('should include playerId in subscribe message if provided', async () => {
            const client = new WebSocketClient(mockConfig, 'player-456');

            const connectPromise = client.connect('test-game-123');
            vi.advanceTimersByTime(20);
            await connectPromise;

            const ws = (client as any).ws as MockWebSocket;
            const subscribeMsg = JSON.parse(ws.sentMessages[0]);
            expect(subscribeMsg.playerId).toBe('player-456');
        });

        it('should not include playerId in subscribe message if not provided', async () => {
            const client = new WebSocketClient(mockConfig);

            const connectPromise = client.connect('test-game-123');
            vi.advanceTimersByTime(20);
            await connectPromise;

            const ws = (client as any).ws as MockWebSocket;
            const subscribeMsg = JSON.parse(ws.sentMessages[0]);
            expect(subscribeMsg.playerId).toBeUndefined();
        });

        it('should disconnect existing connection before reconnecting', async () => {
            const client = new WebSocketClient(mockConfig);

            // First connection
            const connectPromise1 = client.connect('game-1');
            vi.advanceTimersByTime(20);
            await connectPromise1;

            const ws1 = (client as any).ws as MockWebSocket;
            const initialReadyState = ws1.readyState;

            // Second connection should close first
            const connectPromise2 = client.connect('game-2');
            vi.advanceTimersByTime(5);
            // First connection should be closing
            expect(ws1.readyState).toBe(MockWebSocket.CLOSING);

            vi.advanceTimersByTime(20);
            await connectPromise2;
        });

        it('should timeout if connection takes too long', async () => {
            const client = new WebSocketClient(mockConfig);

            // Create a WebSocket that never opens
            const originalWebSocket = global.WebSocket;
            class SlowWebSocket {
                static CONNECTING = 0;
                static OPEN = 1;
                static CLOSING = 2;
                static CLOSED = 3;

                readyState: number = SlowWebSocket.CONNECTING;
                url: string;
                onopen: ((event: Event) => void) | null = null;
                onclose: ((event: CloseEvent) => void) | null = null;
                onerror: ((event: Event) => void) | null = null;
                onmessage: ((event: MessageEvent) => void) | null = null;
                sentMessages: string[] = [];

                constructor(url: string) {
                    this.url = url;
                    // Intentionally never opens - no setTimeout
                }

                send(data: string): void {
                    this.sentMessages.push(data);
                }

                close(code?: number, reason?: string): void {
                    this.readyState = SlowWebSocket.CLOSED;
                }
            }
            global.WebSocket = SlowWebSocket as any;

            const connectPromise = client.connect('test-game');

            // Advance past timeout (10000ms)
            vi.advanceTimersByTime(10001);

            await expect(connectPromise).rejects.toThrow('WebSocket connection timeout');

            global.WebSocket = originalWebSocket;
        });

        it('should reject on connection error', async () => {
            const client = new WebSocketClient(mockConfig);

            // Create a WebSocket that errors immediately
            const originalWebSocket = global.WebSocket;
            class ErrorWebSocket extends MockWebSocket {
                constructor(url: string) {
                    super(url);
                    setTimeout(() => {
                        this.simulateError();
                    }, 5);
                }
            }
            global.WebSocket = ErrorWebSocket as any;

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(10);

            await expect(connectPromise).rejects.toThrow('WebSocket connection failed');

            global.WebSocket = originalWebSocket;
        });

        it('should reject if WebSocket closes before connecting', async () => {
            const client = new WebSocketClient(mockConfig);

            // Create a WebSocket that closes immediately
            const originalWebSocket = global.WebSocket;
            class ClosingWebSocket extends MockWebSocket {
                constructor(url: string) {
                    super(url);
                    setTimeout(() => {
                        this.simulateClose(1006);
                    }, 5);
                }
            }
            global.WebSocket = ClosingWebSocket as any;

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(10);

            await expect(connectPromise).rejects.toThrow('WebSocket closed before connection established');

            global.WebSocket = originalWebSocket;
        });
    });

    describe('disconnect', () => {
        it('should close WebSocket connection', async () => {
            const client = new WebSocketClient(mockConfig);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            expect(client.connected).toBe(true);

            client.disconnect();

            expect(client.connected).toBe(false);
            expect(client.isConnected()).toBe(false);
        });

        it('should clear callbacks on disconnect', async () => {
            const client = new WebSocketClient(mockConfig);
            const callback = vi.fn();

            client.onGameUpdate(callback);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            // Store reference to ws and message handler before disconnect
            const ws = (client as any).ws as MockWebSocket;
            const messageHandler = (client as any).messageHandler;

            // Verify callback works before disconnect
            ws.simulateMessage({ type: 'gameUpdate', gameId: 'test', gameState: { test: 'before' } });
            expect(callback).toHaveBeenCalledTimes(1);
            callback.mockClear();

            client.disconnect();

            // After disconnect, ws is null, so we can't simulate messages through it
            // Instead, verify that callbacks are cleared by directly calling the message handler
            // If callbacks were cleared, the callback should not be called
            messageHandler.handleMessage({ type: 'gameUpdate', gameId: 'test', gameState: { test: 'after' } } as any);
            expect(callback).not.toHaveBeenCalled();
        });

        it('should stop keep-alive on disconnect', async () => {
            const client = new WebSocketClient(mockConfig);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            client.startKeepAlive(1000);
            const ws = (client as any).ws as MockWebSocket;
            const initialMessageCount = ws.sentMessages.length;

            client.disconnect();

            // Advance time - no more keep-alive messages should be sent
            vi.advanceTimersByTime(2000);
            expect(ws.sentMessages.length).toBe(initialMessageCount);
        });
    });

    describe('isConnected', () => {
        it('should return false when not connected', () => {
            const client = new WebSocketClient(mockConfig);
            expect(client.isConnected()).toBe(false);
        });

        it('should return true when connected', async () => {
            const client = new WebSocketClient(mockConfig);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            expect(client.isConnected()).toBe(true);
        });

        it('should return false after disconnect', async () => {
            const client = new WebSocketClient(mockConfig);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            client.disconnect();
            expect(client.isConnected()).toBe(false);
        });
    });

    describe('send', () => {
        it('should send message when connected', async () => {
            const client = new WebSocketClient(mockConfig);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            const message: BaseMessage = { type: 'test-message' };
            client.send(message);

            const ws = (client as any).ws as MockWebSocket;
            const sentMessages = ws.sentMessages.map((msg: string) => JSON.parse(msg));
            const testMessage = sentMessages.find((msg: any) => msg.type === 'test-message');
            expect(testMessage).toBeDefined();
        });

        it('should not send message when not connected', () => {
            const client = new WebSocketClient(mockConfig);

            const message: BaseMessage = { type: 'test-message' };
            client.send(message);

            const ws = (client as any).ws;
            expect(ws).toBeNull();
        });

        it('should handle send errors gracefully', async () => {
            const client = new WebSocketClient(mockConfig);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            const ws = (client as any).ws as MockWebSocket;
            // Make send throw an error
            const originalSend = ws.send;
            ws.send = vi.fn(() => {
                throw new Error('Send failed');
            });

            const message: BaseMessage = { type: 'test-message' };
            // Should not throw
            expect(() => client.send(message)).not.toThrow();

            ws.send = originalSend;
        });
    });

    describe('message handling', () => {
        it('should handle incoming messages', async () => {
            const client = new WebSocketClient(mockConfig);
            const callback = vi.fn();

            client.onGameUpdate(callback);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            const ws = (client as any).ws as MockWebSocket;
            ws.simulateMessage({
                type: 'gameUpdate',
                gameId: 'test-game',
                gameState: { test: 'data' }
            });

            expect(callback).toHaveBeenCalledWith({ test: 'data' }, expect.any(Object));
        });

        it('should handle malformed JSON messages', async () => {
            const client = new WebSocketClient(mockConfig);
            const errorCallback = vi.fn();

            client.onError(errorCallback);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            const ws = (client as any).ws as MockWebSocket;
            // Simulate malformed message
            if (ws.onmessage) {
                ws.onmessage(new MessageEvent('message', { data: 'invalid json{' }));
            }

            expect(errorCallback).toHaveBeenCalledWith('Failed to parse message');
        });

        it('should handle different message types', async () => {
            const client = new WebSocketClient(mockConfig);
            const gameStartedCallback = vi.fn();
            const playerJoinedCallback = vi.fn();
            const gameEndedCallback = vi.fn();

            client.onGameStarted(gameStartedCallback);
            client.onPlayerJoined(playerJoinedCallback);
            client.onGameEnded(gameEndedCallback);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            const ws = (client as any).ws as MockWebSocket;
            const gameState = { test: 'data' };

            ws.simulateMessage({ type: 'gameStarted', gameId: 'test', gameState });
            ws.simulateMessage({ type: 'playerJoined', gameId: 'test', gameState });
            ws.simulateMessage({ type: 'gameEnded', gameId: 'test', gameState });

            expect(gameStartedCallback).toHaveBeenCalledWith(gameState);
            expect(playerJoinedCallback).toHaveBeenCalledWith(gameState);
            expect(gameEndedCallback).toHaveBeenCalledWith(gameState);
        });

        it('should handle custom message types', async () => {
            const client = new WebSocketClient(mockConfig);
            const customCallback = vi.fn();

            client.on('customType', customCallback);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            const ws = (client as any).ws as MockWebSocket;
            ws.simulateMessage({
                type: 'customType',
                gameId: 'test',
                gameState: { custom: 'data' }
            });

            expect(customCallback).toHaveBeenCalledWith({ custom: 'data' });
        });
    });

    describe('connection callbacks', () => {
        it('should trigger connected callback on connection', async () => {
            const client = new WebSocketClient(mockConfig);
            const callback = vi.fn();

            client.onConnected(callback);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            expect(callback).toHaveBeenCalledOnce();
        });

        it('should trigger disconnected callback on close', async () => {
            const client = new WebSocketClient(mockConfig);
            const callback = vi.fn();

            client.onDisconnected(callback);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            const ws = (client as any).ws as MockWebSocket;
            ws.simulateClose();

            vi.advanceTimersByTime(20);
            expect(callback).toHaveBeenCalledOnce();
        });

        it('should trigger error callback on error', async () => {
            const client = new WebSocketClient(mockConfig);
            const callback = vi.fn();

            client.onError(callback);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            const ws = (client as any).ws as MockWebSocket;
            ws.simulateError();

            // Error callback should be called
            expect(callback).toHaveBeenCalled();
        });
    });

    describe('keep-alive', () => {
        it('should auto-start keepalive on connect', async () => {
            const client = new WebSocketClient(mockConfig);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            const ws = (client as any).ws as MockWebSocket;
            const countAfterConnect = ws.sentMessages.length;

            // Advance past the initial 1s keepalive delay
            vi.advanceTimersByTime(1001);

            const pingMessages = ws.sentMessages
                .slice(countAfterConnect)
                .map((msg: string) => JSON.parse(msg))
                .filter((msg: any) => msg.type === 'ping');
            expect(pingMessages.length).toBeGreaterThan(0);
        });

        it('should send ping messages at interval', async () => {
            const client = new WebSocketClient(mockConfig);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            client.startKeepAlive(1000);
            const ws = (client as any).ws as MockWebSocket;
            const initialCount = ws.sentMessages.length;

            // Advance past initial 1s delay
            vi.advanceTimersByTime(1001);
            expect(ws.sentMessages.length).toBeGreaterThan(initialCount);

            // Check that ping was sent
            const pingMessages = ws.sentMessages
                .map((msg: string) => JSON.parse(msg))
                .filter((msg: any) => msg.type === 'ping');
            expect(pingMessages.length).toBeGreaterThan(0);
        });

        it('should stop sending pings when disconnected', async () => {
            const client = new WebSocketClient(mockConfig);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            client.startKeepAlive(1000);
            const ws = (client as any).ws as MockWebSocket;
            const countBeforeDisconnect = ws.sentMessages.length;

            client.disconnect();

            vi.advanceTimersByTime(2000);
            expect(ws.sentMessages.length).toBe(countBeforeDisconnect);
        });

        it('should replace existing keep-alive when called again', async () => {
            const client = new WebSocketClient(mockConfig);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            client.startKeepAlive(1000);
            const ws = (client as any).ws as MockWebSocket;
            const firstIntervalCount = ws.sentMessages.length;

            // Start again with different interval
            client.startKeepAlive(500);
            vi.advanceTimersByTime(600);

            // Should have more messages (faster interval)
            expect(ws.sentMessages.length).toBeGreaterThan(firstIntervalCount);
        });

        it('should not send pings when not connected', () => {
            const client = new WebSocketClient(mockConfig);

            client.startKeepAlive(1000);
            vi.advanceTimersByTime(2000);

            const ws = (client as any).ws;
            expect(ws).toBeNull();
        });
    });

    describe('auto-reconnect', () => {
        it('should auto-reconnect on unexpected close', async () => {
            // Deterministic full-jitter: always pick the max of the range.
            const client = new WebSocketClient(mockConfig, undefined, true, () => 0.999);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            expect(client.isConnected()).toBe(true);

            // Simulate unexpected close (e.g., network drop)
            const ws = (client as any).ws as MockWebSocket;
            ws.simulateClose(1006, 'Abnormal closure');

            expect(client.isConnected()).toBe(false);

            // First attempt: delay ∈ [0, 500]; with random≈1 → ~499ms + MockWebSocket open
            vi.advanceTimersByTime(520);

            expect(client.isConnected()).toBe(true);
        });

        it('should keep retrying beyond five failed attempts', async () => {
            const client = new WebSocketClient(mockConfig, undefined, true, () => 0);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            const originalWebSocket = global.WebSocket;
            class FailWebSocket {
                static CONNECTING = 0;
                static OPEN = 1;
                static CLOSING = 2;
                static CLOSED = 3;
                readyState = FailWebSocket.CONNECTING;
                url: string;
                onopen: ((event: Event) => void) | null = null;
                onclose: ((event: CloseEvent) => void) | null = null;
                onerror: ((event: Event) => void) | null = null;
                onmessage: ((event: MessageEvent) => void) | null = null;
                sentMessages: string[] = [];
                constructor(url: string) {
                    this.url = url;
                    setTimeout(() => {
                        this.onerror?.(new Event('error'));
                    }, 5);
                }
                send(): void {}
                close(): void {
                    this.readyState = FailWebSocket.CLOSED;
                }
            }
            global.WebSocket = FailWebSocket as any;

            const ws = (client as any).ws as MockWebSocket;
            ws.simulateClose(1006);

            // Drive more than the old max of 5 attempts (immediate-ish with random=0).
            // Flush microtasks between timer advances so failed connects can reschedule.
            for (let i = 0; i < 12; i++) {
                vi.advanceTimersByTime(50);
                await Promise.resolve();
                await Promise.resolve();
            }

            expect(client.getReconnectStatus().attempt).toBeGreaterThanOrEqual(6);
            expect(client.getReconnectStatus().reconnecting).toBe(true);

            global.WebSocket = originalWebSocket;
            client.disconnect();
        });

        it('should keep retrying after handshake timeouts (no permanent give-up)', async () => {
            // Playtest #537: hung handshakes hit the 10s waitForConnection timeout; the client
            // must keep scheduling attempts instead of stopping after a handful of failures.
            const client = new WebSocketClient(mockConfig, undefined, false, () => 0);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            const originalWebSocket = global.WebSocket;
            let created = 0;
            class HangUntilTimeoutWebSocket {
                static CONNECTING = 0;
                static OPEN = 1;
                static CLOSING = 2;
                static CLOSED = 3;
                readyState = HangUntilTimeoutWebSocket.CONNECTING;
                url: string;
                onopen: ((event: Event) => void) | null = null;
                onclose: ((event: CloseEvent) => void) | null = null;
                onerror: ((event: Event) => void) | null = null;
                onmessage: ((event: MessageEvent) => void) | null = null;
                constructor(url: string) {
                    this.url = url;
                    created += 1;
                }
                send(): void {}
                close(): void {
                    this.readyState = HangUntilTimeoutWebSocket.CLOSED;
                }
            }
            global.WebSocket = HangUntilTimeoutWebSocket as any;

            const ws = (client as any).ws as MockWebSocket;
            ws.simulateClose(1006);

            // Each attempt waits 10s for timeout, then a microtask reschedules (delay 0 with random=0).
            for (let i = 0; i < 7; i++) {
                await vi.advanceTimersByTimeAsync(10_050);
                await Promise.resolve();
                await Promise.resolve();
            }

            expect(created).toBeGreaterThanOrEqual(6);
            expect(client.getReconnectStatus().attempt).toBeGreaterThanOrEqual(6);
            expect(client.getReconnectStatus().reconnecting).toBe(true);
            expect(client.isConnected()).toBe(false);

            global.WebSocket = originalWebSocket;
            client.disconnect();
        });

        it('should preserve subscribe extras across auto-reconnect', async () => {
            const client = new WebSocketClient(mockConfig, undefined, true, () => 0);

            const connectPromise = client.connect('test-game', { slotIndex: '2' });
            vi.advanceTimersByTime(20);
            await connectPromise;

            const ws = (client as any).ws as MockWebSocket;
            ws.simulateClose(1006);

            vi.advanceTimersByTime(50);
            await Promise.resolve();
            vi.advanceTimersByTime(20);

            const newWs = (client as any).ws as MockWebSocket;
            const subscribeMsg = JSON.parse(newWs.sentMessages[0]);
            expect(subscribeMsg.slotIndex).toBe('2');
        });

        it('should not auto-reconnect after intentional disconnect', async () => {
            const client = new WebSocketClient(mockConfig);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            client.disconnect();

            // Advance well past the reconnect delay
            vi.advanceTimersByTime(5000);

            expect(client.isConnected()).toBe(false);
        });

        it('should cancel pending reconnect when disconnect is called', async () => {
            const client = new WebSocketClient(mockConfig);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            // Simulate unexpected close (schedules reconnect)
            const ws = (client as any).ws as MockWebSocket;
            ws.simulateClose(1006);

            // Call disconnect before reconnect fires
            client.disconnect();

            // Advance past reconnect delay
            vi.advanceTimersByTime(5000);

            expect(client.isConnected()).toBe(false);
        });

        it('should reconnect immediately on requestReconnect', async () => {
            const client = new WebSocketClient(mockConfig, undefined, true, () => 0.999);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            const ws = (client as any).ws as MockWebSocket;
            ws.simulateClose(1006);
            expect(client.isConnected()).toBe(false);

            client.requestReconnect();
            vi.advanceTimersByTime(20);
            expect(client.isConnected()).toBe(true);
        });

        it('requestReconnect aborts a stuck CONNECTING handshake instead of coalescing', async () => {
            const client = new WebSocketClient(mockConfig, undefined, true, () => 0);

            const originalWebSocket = global.WebSocket;
            let socketCount = 0;
            class StuckThenOpenWebSocket {
                static CONNECTING = 0;
                static OPEN = 1;
                static CLOSING = 2;
                static CLOSED = 3;
                readyState = StuckThenOpenWebSocket.CONNECTING;
                url: string;
                onopen: ((event: Event) => void) | null = null;
                onclose: ((event: CloseEvent) => void) | null = null;
                onerror: ((event: Event) => void) | null = null;
                onmessage: ((event: MessageEvent) => void) | null = null;
                readonly index: number;
                constructor(url: string) {
                    this.url = url;
                    this.index = ++socketCount;
                    // First handshake never opens (simulates "closed before established" storms).
                    // Later sockets open normally so tap-to-reconnect can recover.
                    if (this.index > 1) {
                        setTimeout(() => {
                            if (this.readyState === StuckThenOpenWebSocket.CONNECTING) {
                                this.readyState = StuckThenOpenWebSocket.OPEN;
                                this.onopen?.(new Event('open'));
                            }
                        }, 10);
                    }
                }
                send(): void {}
                close(code?: number, reason?: string): void {
                    if (
                        this.readyState === StuckThenOpenWebSocket.CLOSED ||
                        this.readyState === StuckThenOpenWebSocket.CLOSING
                    ) {
                        return;
                    }
                    this.readyState = StuckThenOpenWebSocket.CLOSING;
                    const closeCode = code ?? 1000;
                    const closeReason = reason ?? '';
                    setTimeout(() => {
                        this.readyState = StuckThenOpenWebSocket.CLOSED;
                        this.onclose?.(new CloseEvent('close', { code: closeCode, reason: closeReason }));
                    }, 0);
                }
            }
            global.WebSocket = StuckThenOpenWebSocket as any;

            const first = client.connect('test-game');
            const firstRejected = expect(first).rejects.toThrow();
            await Promise.resolve();
            expect(socketCount).toBe(1);
            expect(client.isConnected()).toBe(false);

            // Tap-to-reconnect must tear down the stuck CONNECTING socket and start a new one.
            client.requestReconnect();
            await firstRejected;
            await vi.advanceTimersByTimeAsync(0);
            await Promise.resolve();
            await Promise.resolve();
            await vi.advanceTimersByTimeAsync(20);

            expect(socketCount).toBeGreaterThanOrEqual(2);
            expect(client.isConnected()).toBe(true);

            global.WebSocket = originalWebSocket;
            client.disconnect();
        });

        it('cleans up a failed CONNECTING socket so the next connect does not close it mid-handshake', async () => {
            const client = new WebSocketClient(mockConfig, undefined, true, () => 0);
            const originalWebSocket = global.WebSocket;
            const closedWhileConnecting: string[] = [];
            let created = 0;

            class FailOnFirstWebSocket {
                static CONNECTING = 0;
                static OPEN = 1;
                static CLOSING = 2;
                static CLOSED = 3;
                readyState = FailOnFirstWebSocket.CONNECTING;
                url: string;
                onopen: ((event: Event) => void) | null = null;
                onclose: ((event: CloseEvent) => void) | null = null;
                onerror: ((event: Event) => void) | null = null;
                onmessage: ((event: MessageEvent) => void) | null = null;
                constructor(url: string) {
                    this.url = url;
                    created += 1;
                    const n = created;
                    setTimeout(() => {
                        if (n === 1) {
                            this.onerror?.(new Event('error'));
                            this.readyState = FailOnFirstWebSocket.CLOSED;
                            this.onclose?.(new CloseEvent('close', { code: 1006, reason: 'failed' }));
                        } else if (this.readyState === FailOnFirstWebSocket.CONNECTING) {
                            this.readyState = FailOnFirstWebSocket.OPEN;
                            this.onopen?.(new Event('open'));
                        }
                    }, 5);
                }
                send(): void {}
                close(): void {
                    if (this.readyState === FailOnFirstWebSocket.CONNECTING) {
                        closedWhileConnecting.push(this.url);
                    }
                    this.readyState = FailOnFirstWebSocket.CLOSED;
                }
            }
            global.WebSocket = FailOnFirstWebSocket as any;

            const first = client.connect('test-game');
            const firstRejected = expect(first).rejects.toThrow();
            await vi.advanceTimersByTimeAsync(10);
            await firstRejected;
            // Failure path detaches the socket; flush the deferred scheduleReconnect microtask.
            await Promise.resolve();
            await Promise.resolve();

            // Next scheduled reconnect should not need to close a leftover CONNECTING socket.
            await vi.advanceTimersByTimeAsync(50);
            await Promise.resolve();
            await vi.advanceTimersByTimeAsync(20);

            expect(closedWhileConnecting).toEqual([]);
            expect(created).toBeGreaterThanOrEqual(2);
            expect(client.isConnected()).toBe(true);

            global.WebSocket = originalWebSocket;
            client.disconnect();
        });
    });

    describe('computeReconnectDelayMs', () => {
        it('uses full jitter within the exponential cap', async () => {
            const { computeReconnectDelayMs, RECONNECT_BASE_DELAY_MS, RECONNECT_MAX_DELAY_MS } =
                await import('./WebSocketClient');
            expect(computeReconnectDelayMs(0, () => 0)).toBe(0);
            expect(computeReconnectDelayMs(0, () => 0.999)).toBe(Math.floor(0.999 * RECONNECT_BASE_DELAY_MS));
            expect(computeReconnectDelayMs(10, () => 0.999)).toBe(Math.floor(0.999 * RECONNECT_MAX_DELAY_MS));
        });
    });

    describe('edge cases', () => {
        it('should handle rapid connect/disconnect cycles', async () => {
            const client = new WebSocketClient(mockConfig);

            for (let i = 0; i < 5; i++) {
                const connectPromise = client.connect(`game-${i}`);
                vi.advanceTimersByTime(20);
                await connectPromise;
                client.disconnect();
                vi.advanceTimersByTime(10);
            }

            expect(client.connected).toBe(false);
        });

        it('should handle multiple connection state callbacks', async () => {
            const client = new WebSocketClient(mockConfig);
            const callbacks = [vi.fn(), vi.fn(), vi.fn()];

            callbacks.forEach(cb => client.onConnectionChange(cb));

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            callbacks.forEach(cb => {
                expect(cb).toHaveBeenCalledWith(true);
            });
        });

        it('should reject when WebSocket is null in waitForOpen', async () => {
            const client = new WebSocketClient(mockConfig);
            (client as any).ws = null;

            await expect((client as any).waitForOpen()).rejects.toThrow('WebSocket not initialized');
        });
    });

    describe('Page Visibility API', () => {
        let mockDocument: any;
        let visibilityChangeListeners: Array<() => void>;

        beforeEach(() => {
            visibilityChangeListeners = [];
            mockDocument = {
                hidden: false,
                addEventListener: vi.fn((event: string, handler: () => void) => {
                    if (event === 'visibilitychange') {
                        visibilityChangeListeners.push(handler);
                    }
                }),
                removeEventListener: vi.fn((event: string, handler: () => void) => {
                    if (event === 'visibilitychange') {
                        const index = visibilityChangeListeners.indexOf(handler);
                        if (index > -1) {
                            visibilityChangeListeners.splice(index, 1);
                        }
                    }
                })
            };
            global.document = mockDocument as any;
        });

        afterEach(() => {
            delete (global as any).document;
        });

        it('should set up visibility handler on connect', async () => {
            const client = new WebSocketClient(mockConfig);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            expect(mockDocument.addEventListener).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
        });

        it('should disconnect when tab becomes hidden', async () => {
            const client = new WebSocketClient(mockConfig);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            expect(client.isConnected()).toBe(true);

            // Simulate tab becoming hidden
            mockDocument.hidden = true;
            visibilityChangeListeners.forEach(handler => handler());

            vi.advanceTimersByTime(10); // Allow disconnect to complete

            expect(client.isConnected()).toBe(false);
        });

        it('should reconnect when tab becomes visible again', async () => {
            const client = new WebSocketClient(mockConfig);

            const connectPromise1 = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise1;

            // Simulate tab becoming hidden (soft close preserves gameId and callbacks)
            mockDocument.hidden = true;
            visibilityChangeListeners.forEach(handler => handler());
            vi.advanceTimersByTime(10);

            expect(client.isConnected()).toBe(false);

            // Simulate tab becoming visible - visibility handler auto-reconnects
            mockDocument.hidden = false;
            visibilityChangeListeners.forEach(handler => handler());

            // Allow the auto-reconnect to complete (MockWebSocket opens after 10ms)
            vi.advanceTimersByTime(20);

            expect(client.isConnected()).toBe(true);
        });

        it('should preserve gameId during visibility soft close', async () => {
            const client = new WebSocketClient(mockConfig);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            // Simulate tab becoming hidden (soft close)
            mockDocument.hidden = true;
            visibilityChangeListeners.forEach(handler => handler());
            vi.advanceTimersByTime(10);

            // gameId should be preserved for reconnection
            expect((client as any).gameId).toBe('test-game');
            expect(client.isConnected()).toBe(false);
        });

        it('should not reconnect if gameId is not set when tab becomes visible', async () => {
            const client = new WebSocketClient(mockConfig);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            // Explicit disconnect clears gameId and removes visibility handler
            client.disconnect();

            // Simulate tab becoming visible (handler was removed by disconnect)
            mockDocument.hidden = false;
            visibilityChangeListeners.forEach(handler => handler());
            vi.advanceTimersByTime(10);

            // Should not reconnect without gameId
            expect(client.isConnected()).toBe(false);
        });

        it('should still listen for visibility when soft-disconnect is disabled (tick rooms)', async () => {
            const client = new WebSocketClient(mockConfig, undefined, false);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            expect(mockDocument.addEventListener).toHaveBeenCalledWith('visibilitychange', expect.any(Function));

            // Soft-disconnect disabled: hiding the tab must not close the socket.
            mockDocument.hidden = true;
            visibilityChangeListeners.forEach(handler => handler());
            vi.advanceTimersByTime(10);
            expect(client.isConnected()).toBe(true);
        });

        it('should reconnect immediately when tab becomes visible after unexpected close', async () => {
            const client = new WebSocketClient(mockConfig, undefined, false, () => 0.999);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            const ws = (client as any).ws as MockWebSocket;
            ws.simulateClose(1006);
            expect(client.isConnected()).toBe(false);

            mockDocument.hidden = false;
            visibilityChangeListeners.forEach(handler => handler());
            vi.advanceTimersByTime(20);

            expect(client.isConnected()).toBe(true);
        });

        it('should not set up visibility handler in non-browser environment', async () => {
            delete (global as any).document;
            const client = new WebSocketClient(mockConfig);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            // Should not throw and should connect normally
            expect(client.isConnected()).toBe(true);
        });

        it('should clean up visibility handler on disconnect', async () => {
            const client = new WebSocketClient(mockConfig);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            const handlerCount = visibilityChangeListeners.length;
            expect(handlerCount).toBeGreaterThan(0);

            client.disconnect();

            expect(mockDocument.removeEventListener).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
        });

        it('should handle visibility change when already disconnected', async () => {
            const client = new WebSocketClient(mockConfig);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            // Disconnect manually
            client.disconnect();
            expect(client.isConnected()).toBe(false);

            // Simulate tab becoming hidden (should not cause issues)
            mockDocument.hidden = true;
            visibilityChangeListeners.forEach(handler => handler());
            vi.advanceTimersByTime(10);

            // Should still be disconnected
            expect(client.isConnected()).toBe(false);
        });

        it('should handle visibility change when already connected', async () => {
            const client = new WebSocketClient(mockConfig);

            const connectPromise = client.connect('test-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            expect(client.isConnected()).toBe(true);

            // Simulate tab becoming visible while already connected (should not reconnect)
            mockDocument.hidden = false;
            const wsBefore = (client as any).ws;
            visibilityChangeListeners.forEach(handler => handler());
            vi.advanceTimersByTime(10);

            // Should still be connected with same WebSocket
            expect(client.isConnected()).toBe(true);
            expect((client as any).ws).toBe(wsBefore);
        });
    });

    describe('gameId diagnostics', () => {
        it('includes gameId when dropping a stale connection', async () => {
            const warnSpy = vi.spyOn(logger, 'warn').mockImplementation(() => {});
            const client = new WebSocketClient(mockConfig);

            const connectPromise = client.connect('sn-current-game');
            vi.advanceTimersByTime(20);
            await connectPromise;

            client.dropStaleConnection('No pong for 4 pings');

            expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('gameId=sn-current-game'));
            warnSpy.mockRestore();
        });

        it('includes gameId on operational close', async () => {
            const debugSpy = vi.spyOn(logger, 'debug').mockImplementation(() => {});
            const client = new WebSocketClient(mockConfig);

            const connectPromise = client.connect('sn-close-game');
            vi.advanceTimersByTime(20);
            await connectPromise;
            debugSpy.mockClear();

            const ws = (client as any).ws as MockWebSocket;
            ws.simulateClose(1000, 'bye');

            expect(debugSpy).toHaveBeenCalledWith(expect.stringContaining('gameId=sn-close-game'));
            debugSpy.mockRestore();
        });

        it('connects to a newer gameId when a different connect is requested mid-flight', async () => {
            const client = new WebSocketClient(mockConfig);

            const first = client.connect('sn-old-game');
            const second = client.connect('sn-new-game');
            await vi.advanceTimersByTimeAsync(40);
            await first;
            await vi.advanceTimersByTimeAsync(40);
            await second;

            expect(client.isConnected()).toBe(true);
            expect((client as any).gameId).toBe('sn-new-game');
            const ws = (client as any).ws as MockWebSocket;
            expect(ws.url).toContain('sn-new-game');
        });
    });
});
