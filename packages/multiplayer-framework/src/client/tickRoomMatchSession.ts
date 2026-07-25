/**
 * Tick Room Match Session — wires a Tick Room WebSocket client to an Action sync client
 * and owns single-flight seq gap recovery (ADR 0013).
 */

import { logger } from '../shared';
import type { ActionSyncApplyResult } from '../shared/sync';
import type { GameActionMessage, GameSnapshotMessage } from '../shared/sync';

/** Minimal state shape required for the finished-phase convention. */
export type TickRoomMatchPhaseState = { phase: string };

export interface TickRoomMatchRoomPort<TState, TAction> {
    connect(gameId: string, slotIndex: number | null): Promise<void>;
    disconnect(): void;
    isConnected(): boolean;
    startPingInterval(intervalMs?: number): void;
    requestSnapshot(): void;
    submitAction(action: TAction): void;
    onGameSnapshot(callback: (msg: GameSnapshotMessage<TState>) => void): void;
    onGameAction(callback: (msg: GameActionMessage<TAction>) => void): void;
    onConnectionChange(callback: (connected: boolean) => void): void;
}

export interface TickRoomMatchSyncPort<TState extends TickRoomMatchPhaseState, TAction> {
    applySnapshot(gameState: TState, seq: number, lastUpdateAt?: number): void;
    applyAction(seq: number, action: TAction, lastUpdateAt?: number): ActionSyncApplyResult;
    getSnapshot(): { state: TState | null };
}

export interface TickRoomMatchSessionConfig<TState extends TickRoomMatchPhaseState, TAction> {
    room: TickRoomMatchRoomPort<TState, TAction>;
    sync: TickRoomMatchSyncPort<TState, TAction>;
    offlineMessage: string;
    gapLostMessage: string;
    onConnected: (connected: boolean) => void;
    onRoomError: (error: string | null) => void;
}

/**
 * Invariants:
 * - Call `sync.onStateChange` + `sync.reset` before `start`.
 * - `start` once; then this module owns room snapshot/action/connection listeners.
 * - `phase === 'finished'` skips gap recovery.
 * - Play-time resync is room `requestSnapshot` only (no HTTP).
 */
export interface TickRoomMatchSession<TAction> {
    start(gameId: string, localSlotIndex: number | null): Promise<void>;
    destroy(): void;
    submit(action: TAction): void;
}

export function createTickRoomMatchSession<TState extends TickRoomMatchPhaseState, TAction>(
    config: TickRoomMatchSessionConfig<TState, TAction>
): TickRoomMatchSession<TAction> {
    const { room, sync, offlineMessage, gapLostMessage, onConnected, onRoomError } = config;

    let started = false;
    let snapshotResyncInFlight = false;

    function handleGameAction(seq: number, action: TAction, lastUpdateAt?: number): void {
        const result = sync.applyAction(seq, action, lastUpdateAt);
        if (result === 'ok' || result === 'duplicate' || result === 'stale') {
            if (result !== 'ok') {
                logger.debug(`[TickRoomMatchSession] Ignoring ${result} action seq=${seq}`);
            }
            return;
        }

        const state = sync.getSnapshot().state;
        if (state?.phase === 'finished') {
            return;
        }

        if (snapshotResyncInFlight) {
            return;
        }

        if (!room.isConnected()) {
            onRoomError(gapLostMessage);
            return;
        }

        snapshotResyncInFlight = true;
        logger.warn(`[TickRoomMatchSession] Seq ${result}; requesting room snapshot (localSeq gap at ${seq})`);
        room.requestSnapshot();
    }

    return {
        async start(gameId: string, localSlotIndex: number | null): Promise<void> {
            if (started) {
                throw new Error('TickRoomMatchSession.start called twice');
            }
            started = true;

            room.onGameSnapshot(msg => {
                snapshotResyncInFlight = false;
                sync.applySnapshot(msg.gameState, msg.seq, msg.lastUpdateAt);
            });
            room.onGameAction(msg => {
                handleGameAction(msg.seq, msg.action, msg.lastUpdateAt);
            });
            room.onConnectionChange(connected => {
                onConnected(connected);
                if (connected) {
                    onRoomError(null);
                } else {
                    snapshotResyncInFlight = false;
                }
            });

            try {
                await room.connect(gameId, localSlotIndex);
            } catch (error) {
                onRoomError(
                    `Room WebSocket connect failed: ${error instanceof Error ? error.message : 'unknown error'}`
                );
            }

            if (!room.isConnected()) {
                onRoomError(offlineMessage);
            }

            room.startPingInterval();
        },

        destroy(): void {
            room.disconnect();
        },

        submit(action: TAction): void {
            room.submitAction(action);
        }
    };
}
