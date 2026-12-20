import { describe, expect, it, vi } from 'vitest';
import {
    createFakeDoStorage,
    createTickRoomHost,
    TICK_ROOM_STORAGE_KEY,
    type TickRoomAdapter,
    type TickRoomNotifyPort,
    type TickRoomSharedStorePort
} from 'multiplayer-framework/worker/tickRoomHost';
import { createInitialState } from '#lib/game/state/TankBattleStateFactory.js';
import { reduceTankBattle } from '#lib/game/actions/reduce.js';
import type { TankBattleAction } from '#lib/game/actions/types.js';
import type { TankBattleState } from '#lib/game/entities/gameTypes.js';
import { tankBattleIdleTimeout } from '#lib/server/room/idleTimeoutPolicy.js';
import type { GameRecord } from '#lib/server/storage/types.js';

type TankRecord = GameRecord;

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
        color: '#ff0000',
        isAI: false
    }));
}

function makeRecord(playerCount = 3): TankRecord {
    const players = makePlayers(playerCount);
    const gameState = createInitialState('tb-idle', 'arena-open', players);
    gameState.phase = 'playing';
    gameState.countdownTicksRemaining = 0;
    return {
        gameId: 'tb-idle',
        status: 'ACTIVE',
        createdAt: 1,
        lastUpdateAt: 1_000,
        gameType: 'MULTIPLAYER',
        playMode: 'room',
        players,
        gameState
    };
}

describe('Tank Battle idle presence — warn then per-seat resign', () => {
    function setup(opts?: { presenceMs?: number; presenceWarnMs?: number }) {
        const doStorage = createFakeDoStorage();
        const notifier: TickRoomNotifyPort<TankBattleState, TankBattleAction> = {
            gameSnapshot: vi.fn(async () => {}),
            gameAction: vi.fn(async () => {}),
            gameEnded: vi.fn(async () => {})
        };
        const sharedStore: TickRoomSharedStorePort<TankRecord> = {
            save: vi.fn(async () => {})
        };
        const wsPair = createFakeWebSocketPair();
        let clock = 10_000;

        const presenceMs = opts?.presenceMs ?? 20_000;
        const presenceWarnMs = opts?.presenceWarnMs ?? 10_000;

        const adapter: TickRoomAdapter<{ unused: true }, TankRecord, TankBattleState, TankBattleAction> =
            {
                roomName: 'TankBattleIdleTestRoom',
                tickMs: 33,
                reduce: reduceTankBattle,
                isQuiescent: () => false,
                createTickAction: () => ({ type: 'tickFrame' }),
                parseClientAction: () => null,
                validateResign(record, slotIndex) {
                    if (!record.gameState || record.gameState.phase !== 'playing') {
                        return { ok: false, status: 400, error: 'Game not active' };
                    }
                    const tank = record.gameState.tanks[slotIndex];
                    if (!tank) {
                        return { ok: false, status: 400, error: 'Player not found' };
                    }
                    if (!tank.alive) {
                        return { ok: false, status: 400, error: 'Tank already destroyed' };
                    }
                    return { ok: true, action: { type: 'resign', slotIndex } };
                },
                getKvNamespace: () => ({ put: async () => {} }),
                kvKeyPrefix: 'tb_game:',
                getNotifyWorkerUrl: () => 'http://worker',
                idleTimeout: {
                    ...tankBattleIdleTimeout,
                    presenceMs,
                    presenceWarnMs
                }
            };

        const host = createTickRoomHost(
            {
                gameId: 'tb-idle',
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
        await host.fetch(new Request('https://room/websocket?gameId=tb-idle')).catch(() => undefined);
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
        await host.fetch(new Request('https://room/websocket?gameId=tb-idle')).catch(() => undefined);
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

        const stored = await doStorage.get<TankRecord>(TICK_ROOM_STORAGE_KEY);
        expect(stored?.gameState?.phase).toBe('playing');
        expect(stored?.gameState?.tanks[1]?.alive).toBe(false);
        expect(stored?.gameState?.tanks[0]?.alive).toBe(true);
        expect(stored?.gameState?.tanks[2]?.alive).toBe(true);
        expect(stored?.gameState?.endReason).toBeUndefined();
    });
});
