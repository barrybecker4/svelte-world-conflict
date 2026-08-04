/**
 * Tick Room Match Session — wires a Tick Room WebSocket client to an Action sync client
 * and owns single-flight seq gap recovery (ADR 0013).
 *
 * When `tickDrive: client`, also runs a local tick loop and buffers atTick actions.
 */

import { logger } from '../shared';
import type { ActionSyncApplyResult } from '../shared/sync';
import type { GameActionMessage, GameSnapshotMessage } from '../shared/sync';

/** Minimal state shape required for the finished-phase convention. */
export type TickRoomMatchPhaseState = { phase: string; actionSeq?: number };

export interface TickRoomMatchRoomPort<TState, TAction> {
    connect(gameId: string, slotIndex: number | null): Promise<void>;
    disconnect(): void;
    isConnected(): boolean;
    startPingInterval(intervalMs?: number): void;
    requestSnapshot(): void;
    submitAction(action: TAction): void;
    reportFinished?(gameState: TState, hash?: string): void;
    reportChecksum?(simTick: number, hash: string): void;
    onGameSnapshot(callback: (msg: GameSnapshotMessage<TState>) => void): void;
    onGameAction(callback: (msg: GameActionMessage<TAction>) => void): void;
    onConnectionChange(callback: (connected: boolean) => void): void;
}

export interface TickRoomMatchSyncPort<TState extends TickRoomMatchPhaseState, TAction> {
    applySnapshot(gameState: TState, seq: number, lastUpdateAt?: number): void;
    applyAction(seq: number, action: TAction, lastUpdateAt?: number): ActionSyncApplyResult;
    advanceSeq?(seq: number): ActionSyncApplyResult;
    applyLocalAction?(action: TAction): void;
    getSnapshot(): { state: TState | null };
}

export type TickRoomClientDriveConfig<TState extends TickRoomMatchPhaseState, TAction> = {
    getSimTick: (state: TState) => number;
    createTickAction: () => TAction;
    defaultTickMs: number;
    hashState?: (state: TState) => string;
    defaultChecksumIntervalTicks?: number;
};

export interface TickRoomMatchSessionConfig<TState extends TickRoomMatchPhaseState, TAction> {
    room: TickRoomMatchRoomPort<TState, TAction>;
    sync: TickRoomMatchSyncPort<TState, TAction>;
    offlineMessage: string;
    gapLostMessage: string;
    onConnected: (connected: boolean) => void;
    onRoomError: (error: string | null) => void;
    /** When set, snapshots with tickDrive client enable local tick extrapolation. */
    clientDrive?: TickRoomClientDriveConfig<TState, TAction>;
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

type BufferedAction<TAction> = { atTick: number; action: TAction };

export function createTickRoomMatchSession<
    TState extends TickRoomMatchPhaseState,
    TAction extends { type: string; atTick?: number }
>(config: TickRoomMatchSessionConfig<TState, TAction>): TickRoomMatchSession<TAction> {
    const { room, sync, offlineMessage, gapLostMessage, onConnected, onRoomError, clientDrive } =
        config;

    let started = false;
    let snapshotResyncInFlight = false;
    let clientDriveActive = false;
    let tickMs = clientDrive?.defaultTickMs ?? 50;
    let checksumIntervalTicks = clientDrive?.defaultChecksumIntervalTicks ?? 40;
    let ticksSinceChecksum = 0;
    let tickTimer: ReturnType<typeof setInterval> | null = null;
    const buffered: BufferedAction<TAction>[] = [];
    let finishedReported = false;

    function stopLocalTicks(): void {
        if (tickTimer !== null) {
            clearInterval(tickTimer);
            tickTimer = null;
        }
    }

    function reportFinishedIfNeeded(): void {
        const state = sync.getSnapshot().state;
        if (!state || state.phase !== 'finished' || finishedReported) return;
        finishedReported = true;
        stopLocalTicks();
        const hash = clientDrive?.hashState?.(state);
        room.reportFinished?.(state, hash);
    }

    function maybeSendChecksum(state: TState): void {
        if (!clientDriveActive || !clientDrive?.hashState || !room.reportChecksum) return;
        ticksSinceChecksum += 1;
        if (ticksSinceChecksum < checksumIntervalTicks) return;
        ticksSinceChecksum = 0;
        room.reportChecksum(clientDrive.getSimTick(state), clientDrive.hashState(state));
    }

    function applyBufferedForCurrentTick(): void {
        const state = sync.getSnapshot().state;
        if (!state || !clientDrive || !sync.applyLocalAction) return;
        const tick = clientDrive.getSimTick(state);
        buffered.sort((a, b) => a.atTick - b.atTick);
        while (buffered.length > 0 && buffered[0]!.atTick <= tick) {
            const next = buffered.shift()!;
            sync.applyLocalAction(next.action);
        }
    }

    function runLocalTick(): void {
        if (!clientDrive || !sync.applyLocalAction) return;
        const state = sync.getSnapshot().state;
        if (!state || state.phase === 'finished') {
            reportFinishedIfNeeded();
            return;
        }
        applyBufferedForCurrentTick();
        sync.applyLocalAction(clientDrive.createTickAction());
        const after = sync.getSnapshot().state;
        if (after && after.phase !== 'finished') {
            maybeSendChecksum(after);
        }
        reportFinishedIfNeeded();
    }

    function startLocalTicks(ms: number): void {
        stopLocalTicks();
        tickMs = ms;
        ticksSinceChecksum = 0;
        tickTimer = setInterval(runLocalTick, tickMs);
    }

    function handleGameAction(seq: number, action: TAction, lastUpdateAt?: number): void {
        const useClientBuffer =
            clientDriveActive &&
            clientDrive &&
            sync.advanceSeq &&
            sync.applyLocalAction &&
            typeof action.atTick === 'number';

        if (useClientBuffer) {
            const seqResult = sync.advanceSeq!(seq);
            if (seqResult === 'ok') {
                const state = sync.getSnapshot().state;
                const simTick = state ? clientDrive!.getSimTick(state) : 0;
                if (action.atTick! <= simTick) {
                    sync.applyLocalAction!(action);
                    reportFinishedIfNeeded();
                } else {
                    buffered.push({ atTick: action.atTick!, action });
                }
                return;
            }
            if (seqResult === 'duplicate' || seqResult === 'stale') {
                logger.debug(`[TickRoomMatchSession] Ignoring ${seqResult} action seq=${seq}`);
                return;
            }
            // gap — fall through to snapshot recovery
        } else {
            const result = sync.applyAction(seq, action, lastUpdateAt);
            if (result === 'ok') {
                reportFinishedIfNeeded();
                return;
            }
            if (result === 'duplicate' || result === 'stale') {
                logger.debug(`[TickRoomMatchSession] Ignoring ${result} action seq=${seq}`);
                return;
            }
            if (result !== 'gap') {
                return;
            }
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
        logger.warn(`[TickRoomMatchSession] Seq gap; requesting room snapshot (localSeq gap at ${seq})`);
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
                buffered.length = 0;
                finishedReported = msg.gameState.phase === 'finished';
                ticksSinceChecksum = 0;
                sync.applySnapshot(msg.gameState, msg.seq, msg.lastUpdateAt);

                if (clientDrive && msg.tickDrive === 'client') {
                    clientDriveActive = true;
                    const ms =
                        typeof msg.tickMs === 'number' && msg.tickMs > 0
                            ? msg.tickMs
                            : clientDrive.defaultTickMs;
                    if (
                        typeof msg.checksumIntervalTicks === 'number' &&
                        msg.checksumIntervalTicks > 0
                    ) {
                        checksumIntervalTicks = msg.checksumIntervalTicks;
                    } else if (clientDrive.defaultChecksumIntervalTicks) {
                        checksumIntervalTicks = clientDrive.defaultChecksumIntervalTicks;
                    }
                    if (msg.gameState.phase !== 'finished') {
                        startLocalTicks(ms);
                    } else {
                        stopLocalTicks();
                    }
                } else {
                    clientDriveActive = false;
                    stopLocalTicks();
                }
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
                    stopLocalTicks();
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
            stopLocalTicks();
            room.disconnect();
        },

        submit(action: TAction): void {
            room.submitAction(action);
        }
    };
}
