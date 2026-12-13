import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TickRoomWebSocketClient } from './tickRoomWebSocketClient';

type Inner = {
    isConnected: () => boolean;
    send: ReturnType<typeof vi.fn>;
    dropStaleConnection: ReturnType<typeof vi.fn>;
    messageHandler: { handleMessage: (message: unknown) => void };
};

function createClient() {
    const client = new TickRoomWebSocketClient({ url: 'ws://localhost:1', isLocal: true } as never);
    const inner = (client as unknown as { client: Inner }).client;
    inner.isConnected = () => true;
    inner.send = vi.fn();
    inner.dropStaleConnection = vi.fn();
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
