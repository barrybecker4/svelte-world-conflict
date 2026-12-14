import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_PENDING_ACTIONS, TickRoomWebSocketClient } from './tickRoomWebSocketClient';

type Inner = {
    isConnected: () => boolean;
    send: ReturnType<typeof vi.fn>;
    dropStaleConnection: ReturnType<typeof vi.fn>;
    messageHandler: { handleMessage: (message: unknown) => void };
    getReconnectStatus: () => { reconnecting: boolean; attempt: number };
    requestReconnect: ReturnType<typeof vi.fn>;
    onReconnectStatus: (cb: (status: { reconnecting: boolean; attempt: number }) => void) => () => void;
    onConnectionChange: (cb: (connected: boolean) => void) => () => void;
};

function createClient() {
    const client = new TickRoomWebSocketClient({ url: 'ws://localhost:1', isLocal: true } as never);
    const inner = (client as unknown as { client: Inner }).client;
    inner.isConnected = () => true;
    inner.send = vi.fn();
    inner.dropStaleConnection = vi.fn();
    inner.getReconnectStatus = () => ({ reconnecting: false, attempt: 0 });
    inner.requestReconnect = vi.fn();
    return { client, inner };
}

describe('TickRoomWebSocketClient ping/pong', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('reports RTT from room pongs', () => {
        const { client, inner } = createClient();
        const onRtt = vi.fn();
        client.onRttMeasured(onRtt);

        inner.messageHandler.handleMessage({ type: 'pong', timestamp: performance.now() - 40 });

        expect(onRtt).toHaveBeenCalledOnce();
        expect(onRtt.mock.calls[0]![0]).toBeGreaterThanOrEqual(40);
    });

    it('ignores keep-alive pongs stamped with Date.now()', () => {
        const { client, inner } = createClient();
        const onRtt = vi.fn();
        client.onRttMeasured(onRtt);

        inner.messageHandler.handleMessage({ type: 'pong', timestamp: Date.now() });

        expect(onRtt).not.toHaveBeenCalled();
    });

    it('drops a stale socket after repeated unanswered pings', () => {
        const { client, inner } = createClient();
        client.startPingInterval(1000);

        vi.advanceTimersByTime(4000);
        expect(inner.send).toHaveBeenCalledTimes(4);
        expect(inner.dropStaleConnection).not.toHaveBeenCalled();

        vi.advanceTimersByTime(1000);
        expect(inner.dropStaleConnection).toHaveBeenCalledOnce();
        client.stopPingInterval();
    });

    it('keeps a socket that answers pings', () => {
        const { client, inner } = createClient();
        client.startPingInterval(1000);

        for (let i = 0; i < 10; i++) {
            vi.advanceTimersByTime(1000);
            inner.messageHandler.handleMessage({ type: 'pong', timestamp: performance.now() });
        }

        expect(inner.dropStaleConnection).not.toHaveBeenCalled();
        client.stopPingInterval();
    });
});

describe('TickRoomWebSocketClient presence away', () => {
    it('forwards playerAway and playerBack', () => {
        const { client, inner } = createClient();
        const onAway = vi.fn();
        const onBack = vi.fn();
        client.onPlayerAway(onAway);
        client.onPlayerBack(onBack);

        inner.messageHandler.handleMessage({ type: 'playerAway', slotIndex: 2, resignInMs: 12_000 });
        inner.messageHandler.handleMessage({ type: 'playerBack', slotIndex: 2 });

        expect(onAway).toHaveBeenCalledWith(2, 12_000);
        expect(onBack).toHaveBeenCalledWith(2);
    });
});

describe('TickRoomWebSocketClient offline action queue', () => {
    it('queues actions while offline and returns false', () => {
        const { client, inner } = createClient();
        inner.isConnected = () => false;

        expect(client.submitAction({ type: 'turn' })).toBe(false);
        expect(client.getPendingActionCount()).toBe(1);
        expect(inner.send).not.toHaveBeenCalled();
    });

    it('drops oldest queued actions beyond the cap', () => {
        const { client, inner } = createClient();
        inner.isConnected = () => false;

        for (let i = 0; i < MAX_PENDING_ACTIONS + 3; i++) {
            client.submitAction({ i });
        }
        expect(client.getPendingActionCount()).toBe(MAX_PENDING_ACTIONS);
    });

    it('flushes the queue when the connection returns', () => {
        const { client, inner } = createClient();
        inner.isConnected = () => false;
        expect(client.submitAction({ type: 'a' })).toBe(false);
        expect(client.submitAction({ type: 'b' })).toBe(false);

        inner.isConnected = () => true;
        (client as unknown as { flushPendingActions: () => void }).flushPendingActions();

        expect(inner.send).toHaveBeenCalledTimes(2);
        expect(client.getPendingActionCount()).toBe(0);
    });

    it('sends immediately when connected', () => {
        const { client, inner } = createClient();
        expect(client.submitAction({ type: 'turn' })).toBe(true);
        expect(inner.send).toHaveBeenCalledWith({ type: 'submitAction', action: { type: 'turn' } });
    });
});
