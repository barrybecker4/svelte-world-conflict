import { describe, expect, it, vi } from 'vitest';
import type { GameStateData } from '#lib/game/types.js';
import type { GameWebSocketClient } from '#lib/client/websocket/GameWebSocketClient.js';
import {
    registerGameEndHandler,
    registerGameUpdateHandler,
    type GameEndCallback,
    type GameUpdateCallback
} from '../gameConnectionHandlers';

function createMockClient(): {
    client: GameWebSocketClient;
    emitUpdate: (data: GameStateData, message?: unknown) => void;
    emitEnded: (payload: unknown) => void;
} {
    let onGameUpdateCb: ((data: GameStateData, message?: unknown) => void) | undefined;
    let onGameEndedCb: ((payload: unknown) => void) | undefined;

    const client = {
        onGameUpdate(cb: (data: GameStateData, message?: unknown) => void) {
            onGameUpdateCb = cb;
        },
        onGameEnded(cb: (payload: unknown) => void) {
            onGameEndedCb = cb;
        }
    };

    return {
        client: client as unknown as GameWebSocketClient,
        emitUpdate(data, message) {
            onGameUpdateCb?.(data, message);
        },
        emitEnded(payload) {
            onGameEndedCb?.(payload);
        }
    };
}

describe('gameConnectionHandlers', () => {
    it('registerGameUpdateHandler passes lastUpdateAt in sync meta for non-ACTIVE legacy updates', () => {
        const { client, emitUpdate } = createMockClient();
        const onGameUpdate = vi.fn() as GameUpdateCallback;

        registerGameUpdateHandler(client, onGameUpdate);

        emitUpdate({ tickCount: 1 } as GameStateData, {
            status: 'COMPLETED',
            winnerCompanyId: 'w1',
            lastUpdateAt: 42
        });

        expect(onGameUpdate).toHaveBeenCalledWith({ tickCount: 1 }, expect.anything(), { lastUpdateAt: 42 });
    });

    it('registerGameUpdateHandler ignores ACTIVE legacy gameUpdate payloads', () => {
        const { client, emitUpdate } = createMockClient();
        const onGameUpdate = vi.fn() as GameUpdateCallback;

        registerGameUpdateHandler(client, onGameUpdate);

        emitUpdate({ tickCount: 2, status: 'ACTIVE' } as unknown as GameStateData, { winnerCompanyId: 'win' });

        expect(onGameUpdate).not.toHaveBeenCalled();
    });

    it('registerGameEndHandler forwards record on COMPLETED', () => {
        const { client, emitEnded } = createMockClient();
        const onGameEnd = vi.fn() as GameEndCallback;

        registerGameEndHandler(client, onGameEnd);

        emitEnded({ status: 'COMPLETED', winnerCompanyId: 'x' });

        expect(onGameEnd).toHaveBeenCalledWith({
            status: 'COMPLETED',
            winnerCompanyId: 'x',
            winnerCompanyName: undefined,
            endReason: undefined
        });
    });

    it('registerGameEndHandler forwards non-COMPLETED statuses', () => {
        const { client, emitEnded } = createMockClient();
        const onGameEnd = vi.fn() as GameEndCallback;

        registerGameEndHandler(client, onGameEnd);

        emitEnded({ status: 'ACTIVE' });

        expect(onGameEnd).toHaveBeenCalled();
    });
});
