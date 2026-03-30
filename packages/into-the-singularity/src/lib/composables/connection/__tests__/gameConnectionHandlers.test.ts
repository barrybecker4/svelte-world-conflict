import { describe, expect, it, vi } from 'vitest';
import type { GameStateData } from '$lib/game/types';
import type { GameWebSocketClient } from '$lib/client/websocket/GameWebSocketClient';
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
    it('registerGameUpdateHandler passes lastUpdateAt in sync meta', () => {
        const { client, emitUpdate } = createMockClient();
        const onGameUpdate = vi.fn() as GameUpdateCallback;
        const stopPolling = vi.fn();

        registerGameUpdateHandler(client, onGameUpdate, stopPolling);

        emitUpdate({ tickCount: 1 } as GameStateData, {
            status: 'ACTIVE',
            winnerCompanyId: 'w1',
            lastUpdateAt: 42
        });

        expect(onGameUpdate).toHaveBeenCalledWith({ tickCount: 1 }, expect.anything(), { lastUpdateAt: 42 });
        expect(stopPolling).not.toHaveBeenCalled();
    });

    it('registerGameUpdateHandler stops polling when message status is COMPLETED', () => {
        const { client, emitUpdate } = createMockClient();
        const onGameUpdate = vi.fn() as GameUpdateCallback;
        const stopPolling = vi.fn();

        registerGameUpdateHandler(client, onGameUpdate, stopPolling);

        emitUpdate({ tickCount: 2 } as GameStateData, { status: 'COMPLETED', winnerCompanyId: 'win' });

        expect(stopPolling).toHaveBeenCalledTimes(1);
        expect(onGameUpdate).toHaveBeenCalledWith(
            { tickCount: 2 },
            { status: 'COMPLETED', winnerCompanyId: 'win', winnerCompanyName: undefined, endReason: undefined },
            undefined
        );
    });

    it('registerGameEndHandler forwards record and stops polling on COMPLETED', () => {
        const { client, emitEnded } = createMockClient();
        const onGameEnd = vi.fn() as GameEndCallback;
        const stopPolling = vi.fn();

        registerGameEndHandler(client, onGameEnd, stopPolling);

        emitEnded({ status: 'COMPLETED', winnerCompanyId: 'x' });

        expect(onGameEnd).toHaveBeenCalledWith({
            status: 'COMPLETED',
            winnerCompanyId: 'x',
            winnerCompanyName: undefined,
            endReason: undefined
        });
        expect(stopPolling).toHaveBeenCalledTimes(1);
    });

    it('registerGameEndHandler does not stop polling when status is not COMPLETED', () => {
        const { client, emitEnded } = createMockClient();
        const onGameEnd = vi.fn() as GameEndCallback;
        const stopPolling = vi.fn();

        registerGameEndHandler(client, onGameEnd, stopPolling);

        emitEnded({ status: 'ACTIVE' });

        expect(onGameEnd).toHaveBeenCalled();
        expect(stopPolling).not.toHaveBeenCalled();
    });
});
