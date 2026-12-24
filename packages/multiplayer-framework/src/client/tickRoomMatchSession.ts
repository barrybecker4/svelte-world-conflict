/**
 * Tick Room Match Session — wires a Tick Room WebSocket client to an Action sync client
 * and owns single-flight seq gap recovery (ADR 0013).
 *
 * When `tickDrive: client`, also runs a local tick loop and buffers atTick actions.
 * Late actions (atTick < simTick) trigger host snapshot resync rather than mutating
 * current state. When behind wall clock (`matchStartAt`), bursts catch-up ticks.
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
    /** Max tickFrames per catch-up burst (default 120). */
    maxCatchUpTicks?: number;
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
 * - Client-drive: apply at `atTick === simTick` or buffer when ahead; if behind stamped
 *   tick, request host snapshot (do not late-apply into current state).
 */
export interface TickRoomMatchSession<TAction> {
    start(gameId: string, localSlotIndex: number | null): Promise<void>;
    destroy(): void;
    submit(action: TAction): void;
}

type BufferedAction<TAction> = { atTick: number; action: TAction };

const DEFAULT_MAX_CATCH_UP_TICKS = 120;

export function createTickRoomMatchSession<
    TState extends TickRoomMatchPhaseState,
    TAction extends { type: string; atTick?: number }
>(config: TickRoomMatchSessionConfig<TState, TAction>): TickRoomMatchSession<TAction> {
    const { room, sync, onConnected, onRoomError, clientDrive } = config;
    // `offlineMessage` / `gapLostMessage` remain on the config for game UIs / API stability.
    // Terminal overlays are not raised on connect failure or offline gaps — auto-reconnect
    // owns recovery and requests a host snapshot after the socket returns.

    let started = false;
    let snapshotResyncInFlight = false;
    let snapshotRetryTimer: ReturnType<typeof setTimeout> | null = null;
    /** Gap or missed ticks while the socket was down — resync on the next open instead of a terminal overlay. */
    let pendingResyncAfterReconnect = false;
    /** True after the first successful open so we only force a snapshot on reconnects. */
    let hasConnectedOnce = false;
    let clientDriveActive = false;
    let tickMs = clientDrive?.defaultTickMs ?? 50;
    let matchStartAt: number | null = null;
    let checksumIntervalTicks = clientDrive?.defaultChecksumIntervalTicks ?? 40;
    let ticksSinceChecksum = 0;
    let tickTimer: ReturnType<typeof setInterval> | null = null;
    const buffered: BufferedAction<TAction>[] = [];
    let finishedReported = false;
    const maxCatchUpTicks = clientDrive?.maxCatchUpTicks ?? DEFAULT_MAX_CATCH_UP_TICKS;
    /** If the host never answers requestSnapshot, clear single-flight and retry. */
    const SNAPSHOT_RETRY_MS = 750;

    function clearSnapshotRetry(): void {
        if (snapshotRetryTimer !== null) {
            clearTimeout(snapshotRetryTimer);
            snapshotRetryTimer = null;
        }
    }

    function armSnapshotRetry(): void {
        clearSnapshotRetry();
        snapshotRetryTimer = setTimeout(() => {
            snapshotRetryTimer = null;
            if (!snapshotResyncInFlight) return;
            snapshotResyncInFlight = false;
            requestHostSnapshot('Snapshot resync timed out');
        }, SNAPSHOT_RETRY_MS);
    }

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
        // Server-drive hosts finish the match themselves; only client-drive
        // rooms expect the client to call reportFinished.
        if (!clientDriveActive) return;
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

    function currentWallTick(): number | null {
        if (matchStartAt == null || tickMs <= 0) return null;
        return Math.max(0, Math.floor((Date.now() - matchStartAt) / tickMs));
    }

    /** Burst local ticks toward host wall clock so buffered actions are not left stale. */
    function catchUpTowardWallClock(): void {
        if (!clientDriveActive || !clientDrive || !sync.applyLocalAction) return;
        const wall = currentWallTick();
        if (wall == null) return;

        let steps = 0;
        while (steps < maxCatchUpTicks) {
            const state = sync.getSnapshot().state;
            if (!state || state.phase === 'finished') {
                reportFinishedIfNeeded();
                return;
            }
            const simTick = clientDrive.getSimTick(state);
            if (simTick >= wall) break;

            applyBufferedForCurrentTick();
            sync.applyLocalAction(clientDrive.createTickAction());
            steps += 1;

            const after = sync.getSnapshot().state;
            if (after && after.phase !== 'finished') {
                maybeSendChecksum(after);
            }
        }
        applyBufferedForCurrentTick();
        reportFinishedIfNeeded();
    }

    function requestHostSnapshot(reason: string): void {
        if (snapshotResyncInFlight) return;
        const state = sync.getSnapshot().state;
        if (state?.phase === 'finished') return;
        if (!room.isConnected()) {
            // Stay on auto-reconnect; raising a terminal Connection Failed overlay here
            // freezes RTS UIs that swap the whole match for reload-only chrome.
            pendingResyncAfterReconnect = true;
            logger.warn(`[TickRoomMatchSession] ${reason}; room offline — will resync after reconnect`);
            return;
        }
        snapshotResyncInFlight = true;
        pendingResyncAfterReconnect = false;
        logger.warn(`[TickRoomMatchSession] ${reason}; requesting room snapshot`);
        room.requestSnapshot();
        armSnapshotRetry();
    }

    function runLocalTick(): void {
        if (!clientDrive || !sync.applyLocalAction) return;
        const state = sync.getSnapshot().state;
        if (!state || state.phase === 'finished') {
            reportFinishedIfNeeded();
            return;
        }
        // Prefer wall-clock catch-up over a single interval step when behind.
        const wall = currentWallTick();
        const simTick = clientDrive.getSimTick(state);
        if (wall != null && simTick < wall) {
            catchUpTowardWallClock();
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

        if (useClientBuffer && snapshotResyncInFlight) {
            return;
        }

        if (useClientBuffer) {
            const seqResult = sync.advanceSeq!(seq);
            if (seqResult === 'ok') {
                const state = sync.getSnapshot().state;
                const simTick = state ? clientDrive!.getSimTick(state) : 0;
                if (action.atTick! < simTick) {
                    // Past the stamped tick — host action-log replay is authoritative.
                    requestHostSnapshot(`Late action atTick=${action.atTick} simTick=${simTick}`);
                    return;
                }
                if (action.atTick! === simTick) {
                    sync.applyLocalAction!(action);
                    reportFinishedIfNeeded();
                } else {
                    buffered.push({ atTick: action.atTick!, action });
                    catchUpTowardWallClock();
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

        requestHostSnapshot(`Seq gap at ${seq}`);
    }

    return {
        async start(gameId: string, localSlotIndex: number | null): Promise<void> {
            if (started) {
                throw new Error('TickRoomMatchSession.start called twice');
            }
            started = true;

            room.onGameSnapshot(msg => {
                snapshotResyncInFlight = false;
                clearSnapshotRetry();
                buffered.length = 0;
                finishedReported = msg.gameState.phase === 'finished';
                ticksSinceChecksum = 0;
                sync.applySnapshot(msg.gameState, msg.seq, msg.lastUpdateAt);

                if (clientDrive && msg.tickDrive === 'client') {
                    clientDriveActive = true;
                    const ms =
                        typeof msg.tickMs === 'number' && msg.tickMs > 0 ? msg.tickMs : clientDrive.defaultTickMs;
                    tickMs = ms;
                    matchStartAt =
                        typeof msg.matchStartAt === 'number' && msg.matchStartAt > 0 ? msg.matchStartAt : null;
                    if (typeof msg.checksumIntervalTicks === 'number' && msg.checksumIntervalTicks > 0) {
                        checksumIntervalTicks = msg.checksumIntervalTicks;
                    } else if (clientDrive.defaultChecksumIntervalTicks) {
                        checksumIntervalTicks = clientDrive.defaultChecksumIntervalTicks;
                    }
                    if (msg.gameState.phase !== 'finished') {
                        startLocalTicks(ms);
                        catchUpTowardWallClock();
                    } else {
                        stopLocalTicks();
                    }
                } else {
                    clientDriveActive = false;
                    matchStartAt = null;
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
                    // Host subscribe already sends a snapshot on the first open. On later
                    // reconnects (and when a gap was noted while offline), request again so
                    // the client catches up even if the subscribe snapshot was missed.
                    const shouldResync =
                        pendingResyncAfterReconnect ||
                        (hasConnectedOnce && sync.getSnapshot().state?.phase !== 'finished');
                    hasConnectedOnce = true;
                    if (shouldResync) {
                        requestHostSnapshot(
                            pendingResyncAfterReconnect
                                ? 'Reconnected after offline gap'
                                : 'Reconnected — refresh authoritative state'
                        );
                    }
                } else {
                    snapshotResyncInFlight = false;
                    clearSnapshotRetry();
                    stopLocalTicks();
                }
            });

            try {
                await room.connect(gameId, localSlotIndex);
            } catch (error) {
                // Do not surface a terminal Connection Failed here. WebSocketClient keeps
                // auto-reconnecting; a premature onRoomError freezes the UI on "Retry"
                // (full reload) and hides Tap to reconnect while handshakes are still retrying.
                logger.error(
                    `[TickRoomMatchSession] Initial room connect failed: ${
                        error instanceof Error ? error.message : 'unknown error'
                    }`
                );
                onConnected(false);
            }

            room.startPingInterval();
        },

        destroy(): void {
            clearSnapshotRetry();
            stopLocalTicks();
            room.disconnect();
        },

        submit(action: TAction): void {
            room.submitAction(action);
        }
    };
}
