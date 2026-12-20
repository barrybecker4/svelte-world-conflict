import { describe, expect, it, vi } from 'vitest';
import {
    createFakeDoStorage,
    createTickRoomHost,
    TICK_ROOM_STORAGE_KEY,
    type TickRoomAdapter,
    type TickRoomNotifyPort,
    type TickRoomSharedStorePort
} from 'multiplayer-framework/worker/tickRoomHost';
import { createInitialState } from '#lib/game/state/SplashStateFactory.js';
import { reduceSplash } from '#lib/game/actions/reduce.js';
import type { SplashAction } from '#lib/game/actions/types.js';
import type { SplashState } from '#lib/game/entities/gameTypes.js';
import { splashIdleTimeout } from '#lib/server/room/idleTimeoutPolicy.js';
import { validateResign } from '#lib/server/room/validateResign.js';
import type { GameRecord } from '#lib/server/storage/types.js';

type SplashRecord = GameRecord;

function createFakeWebSocketPair(): {
    client: WebSocket;
    server: WebSocket;
    sendToServer: (data: unknown) => Promise<void>;
    serverMessages: unknown[];
} {
    type MessageHandler = (event: { data: string }) => void | Promise<void>;
    let onMessage: MessageHandler | null = null;
    const serverMessages: unknown[] = [];

    const server = {
        accept() {},
        addEventListener(type: string, handler: MessageHandler) {
            if (type === 'message') onMessage = handler;
        },
        send(payload: string) {
            serverMessages.push(JSON.parse(payload));
        }
    };

    const client = {
        send() {}
    };

    return {
        client: client as unknown as WebSocket,
        server: server as unknown as WebSocket,
        serverMessages,
        async sendToServer(data: unknown) {
            await onMessage?.({ data: JSON.stringify(data) });
        }
    };
}

function makePlayers(count: number) {
    return Array.from({ length: count }, (_, slotIndex) => ({
        slotIndex,
        name: `P${slotIndex}`,
        color: '#51B8FF',
        isAI: false,
        stealVolume: 0,
        ownDrained: 0
    }));
}

function makeRecord(playerCount = 3): SplashRecord {
    const players = makePlayers(playerCount);
    const gameState = createInitialState('splash-idle', players, { matchMinutes: 2 });
    gameState.phase = 'playing';
    // Host ticks use wall-clock Date.now() (not the fake host clock).
    const now = Date.now();
    gameState.matchStartedAt = now;
    gameState.matchEndsAt = now + 120_000;
    gameState.countdownEndsAt = 0;
    return {
        gameId: 'splash-idle',
        status: 'ACTIVE',
        createdAt: 1,
        lastUpdateAt: 1_000,
        gameType: 'MULTIPLAYER',
        playMode: 'room',
        players,
        gameState
    };
}

describe('Splash idle presence — warn then per-seat resign', () => {
    function setup(opts?: { presenceMs?: number; presenceWarnMs?: number }) {
        const doStorage = createFakeDoStorage();
        const notifier: TickRoomNotifyPort<SplashState, SplashAction> = {
            gameSnapshot: vi.fn(async () => {}),
            gameAction: vi.fn(async () => {}),
            gameEnded: vi.fn(async () => {})
        };
        const sharedStore: TickRoomSharedStorePort<SplashRecord> = {
            save: vi.fn(async () => {})
        };
        const wsPair = createFakeWebSocketPair();
        let clock = 10_000;

        const presenceMs = opts?.presenceMs ?? 20_000;
        const presenceWarnMs = opts?.presenceWarnMs ?? 10_000;

        const adapter: TickRoomAdapter<{ unused: true }, SplashRecord, SplashState, SplashAction> = {
            roomName: 'SplashIdleTestRoom',
            tickMs: 100,
            reduce: reduceSplash,
            isQuiescent: () => false,
            createTickAction: () => ({ type: 'tickFrame' }),
            parseClientAction: () => null,
            validateResign,
            getKvNamespace: () => ({ put: async () => {} }),
            kvKeyPrefix: 'splash_game:',
            getNotifyWorkerUrl: () => 'http://worker',
            idleTimeout: {
                ...splashIdleTimeout,
                presenceMs,
                presenceWarnMs
            }
        };

        const host = createTickRoomHost(
            {
                gameId: 'splash-idle',
                doStorage,
                kv: { put: async () => {} },
                notifier,
                sharedStore,
                now: () => clock,
                createWebSocketPair: () => ({ client: wsPair.client, server: wsPair.server })
            },
            adapter,
            { unused: true }
        );

        return {
            host,
            doStorage,
            wsPair,
            advance: (ms: number) => {
                clock += ms;
            }
        };
    }

    it('broadcasts playerAway before resigning a silent seat', async () => {
        const { host, wsPair, advance } = setup();

        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord(2) })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=splash-idle')).catch(() => undefined);
        await wsPair.sendToServer({ type: 'subscribe', slotIndex: 0 });
        wsPair.serverMessages.length = 0;

        advance(10_000);
        await wsPair.sendToServer({ type: 'ping', timestamp: 1 });
        await host.alarm();

        const away = wsPair.serverMessages.find(
            (m): m is { type: string; slotIndex: number; resignInMs: number } =>
                !!m && typeof m === 'object' && (m as { type?: string }).type === 'playerAway'
        );
        expect(away).toBeDefined();
        expect(away?.slotIndex).toBe(1);
        expect(away?.resignInMs).toBeGreaterThan(0);
    });

    it('resigns only the silent seat; match continues for other present players', async () => {
        const { host, doStorage, wsPair, advance } = setup();

        await host.fetch(
            new Request('https://room/start', {
                method: 'POST',
                body: JSON.stringify({ gameRecord: makeRecord(3) })
            })
        );
        await host.fetch(new Request('https://room/websocket?gameId=splash-idle')).catch(() => undefined);
        await wsPair.sendToServer({ type: 'subscribe', slotIndex: 0 });

        advance(19_000);
        await wsPair.sendToServer({ type: 'ping', timestamp: 1 });
        await wsPair.sendToServer({ type: 'subscribe', slotIndex: 2 });
        await wsPair.sendToServer({ type: 'subscribe', slotIndex: 0 });
        await host.alarm();

        advance(2_000);
        await wsPair.sendToServer({ type: 'ping', timestamp: 1 });
        await wsPair.sendToServer({ type: 'subscribe', slotIndex: 2 });
        await wsPair.sendToServer({ type: 'subscribe', slotIndex: 0 });
        await host.alarm();

        const stored = await doStorage.get<SplashRecord>(TICK_ROOM_STORAGE_KEY);
        expect(stored?.gameState?.phase).toBe('playing');
        expect(stored?.gameState?.seats.find(s => s.slotIndex === 1)?.active).toBe(false);
        expect(stored?.gameState?.seats.find(s => s.slotIndex === 0)?.active).toBe(true);
        expect(stored?.gameState?.seats.find(s => s.slotIndex === 2)?.active).toBe(true);
    });
});
