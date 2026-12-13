import { WebSocketClient } from './WebSocketClient';
import type { BaseMessage, WebSocketConfig } from '../shared';
import type { GameActionMessage, GameSnapshotMessage } from '../shared/sync';

export interface TickRoomSubmitActionMessage<TAction> extends BaseMessage {
    type: 'submitAction';
    action: TAction;
}

export interface TickRoomRequestSnapshotMessage extends BaseMessage {
    type: 'requestSnapshot';
}

export interface TickRoomReportFinishedMessage<TGameState> extends BaseMessage {
    type: 'reportFinished';
    gameState: TGameState;
    hash?: string;
}

export interface TickRoomStateChecksumMessage extends BaseMessage {
    type: 'stateChecksum';
    simTick: number;
    hash: string;
}

export type TickRoomOutgoingMessage<TAction, TGameState = unknown> =
    | TickRoomSubmitActionMessage<TAction>
    | TickRoomRequestSnapshotMessage
    | TickRoomReportFinishedMessage<TGameState>
    | TickRoomStateChecksumMessage
    | BaseMessage;

const MAX_PLAUSIBLE_RTT_MS = 60_000;
const STALE_AFTER_UNANSWERED_PINGS = 4;

/**
 * Client shell for a Tick Room Host WebSocket (subscribe, ping/RTT, submitAction, requestSnapshot).
 */
export class TickRoomWebSocketClient<TGameState = unknown, TAction = unknown> {
    private client: WebSocketClient<TGameState, TickRoomOutgoingMessage<TAction, TGameState>>;
    private gameId: string | null = null;
    private slotIndex: number | null = null;
    private wasDisconnected = false;
    private snapshotCallback: ((msg: GameSnapshotMessage<TGameState>) => void) | null = null;
    private actionCallback: ((msg: GameActionMessage<TAction>) => void) | null = null;
    private connectionCallback: ((connected: boolean) => void) | null = null;
    private errorCallback: ((error: string) => void) | null = null;
    private rttCallback: ((rttMs: number) => void) | null = null;
    private rematchCallback: ((rematchGameId: string) => void) | null = null;
    private playerAwayCallback: ((slotIndex: number, resignInMs: number) => void) | null = null;
    private playerBackCallback: ((slotIndex: number) => void) | null = null;
    private pingIntervalId: ReturnType<typeof setInterval> | null = null;
    private unansweredPings = 0;

    constructor(config: WebSocketConfig) {
        this.client = new WebSocketClient<TGameState, TickRoomOutgoingMessage<TAction, TGameState>>(
            config,
            undefined,
            false
        );
        this.setupEventHandlers();
    }

    private setupEventHandlers(): void {
        this.client.on('gameSnapshot', (message: GameSnapshotMessage<TGameState>) => {
            this.snapshotCallback?.(message);
        });

        this.client.on('gameAction', (message: GameActionMessage<TAction>) => {
            this.actionCallback?.(message);
        });

        this.client.on('rematchCreated', (message: { rematchGameId?: unknown }) => {
            if (typeof message.rematchGameId === 'string') {
                this.rematchCallback?.(message.rematchGameId);
            }
        });

        // Always register so MessageHandler does not treat these as unknown errors.
        this.client.on('playerAway', (message: { slotIndex?: unknown; resignInMs?: unknown }) => {
            if (typeof message.slotIndex !== 'number') return;
            const resignInMs = typeof message.resignInMs === 'number' ? message.resignInMs : 0;
            this.playerAwayCallback?.(message.slotIndex, resignInMs);
        });

        this.client.on('playerBack', (message: { slotIndex?: unknown }) => {
            if (typeof message.slotIndex !== 'number') return;
            this.playerBackCallback?.(message.slotIndex);
        });

        this.client.on('pong', (message: { timestamp?: number }) => {
            this.unansweredPings = 0;
            if (typeof message.timestamp !== 'number') return;
            // Keep-alive pings use Date.now(); only our performance.now() probes yield an RTT.
            const rttMs = performance.now() - message.timestamp;
            if (rttMs >= 0 && rttMs <= MAX_PLAUSIBLE_RTT_MS) {
                this.rttCallback?.(rttMs);
            }
        });

        this.client.onConnectionChange(connected => {
            this.unansweredPings = 0;
            if (connected) {
                if (this.wasDisconnected && this.gameId !== null && this.slotIndex !== null) {
                    void this.connect(this.gameId, this.slotIndex);
                }
                this.wasDisconnected = false;
            } else {
                this.wasDisconnected = true;
            }
            this.connectionCallback?.(connected);
        });

        this.client.onError(error => {
            this.errorCallback?.(error);
        });
    }

    async connect(gameId: string, slotIndex: number | null): Promise<void> {
        this.gameId = gameId;
        this.slotIndex = slotIndex;
        const extras = slotIndex !== null ? { slotIndex: String(slotIndex) } : undefined;
        await this.client.connect(gameId, extras);
    }

    disconnect(): void {
        this.stopPingInterval();
        this.gameId = null;
        this.slotIndex = null;
        this.wasDisconnected = false;
        this.snapshotCallback = null;
        this.actionCallback = null;
        this.connectionCallback = null;
        this.errorCallback = null;
        this.rttCallback = null;
        this.rematchCallback = null;
        this.playerAwayCallback = null;
        this.playerBackCallback = null;
        this.client.disconnect();
    }

    /**
     * Ping the room for RTT. If `STALE_AFTER_UNANSWERED_PINGS` pings in a row get no pong,
     * the socket is assumed half-open and is dropped so auto-reconnect can resubscribe.
     */
    startPingInterval(intervalMs = 3000): void {
        this.stopPingInterval();
        this.unansweredPings = 0;
        this.pingIntervalId = setInterval(() => {
            if (!this.isConnected()) return;
            if (this.unansweredPings >= STALE_AFTER_UNANSWERED_PINGS) {
                this.unansweredPings = 0;
                this.client.dropStaleConnection(`No pong for ${STALE_AFTER_UNANSWERED_PINGS} pings`);
                return;
            }
            this.unansweredPings++;
            this.client.send({
                type: 'ping',
                timestamp: performance.now()
            } as TickRoomOutgoingMessage<TAction, TGameState>);
        }, intervalMs);
    }

    stopPingInterval(): void {
        if (this.pingIntervalId !== null) {
            clearInterval(this.pingIntervalId);
            this.pingIntervalId = null;
        }
    }

    onRttMeasured(callback: (rttMs: number) => void): void {
        this.rttCallback = callback;
    }

    submitAction(action: TAction): void {
        if (!this.isConnected()) return;
        this.client.send({
            type: 'submitAction',
            action
        });
    }

    /** Tell the room the local sim reached finished (client-driven tick rooms). */
    reportFinished(gameState: TGameState, hash?: string): void {
        if (!this.isConnected()) return;
        this.client.send({
            type: 'reportFinished',
            gameState,
            hash
        });
    }

    /** Periodic integrity check for client-driven tick rooms. */
    reportChecksum(simTick: number, hash: string): void {
        if (!this.isConnected()) return;
        this.client.send({
            type: 'stateChecksum',
            simTick,
            hash
        });
    }

    /** Ask the room DO for a full gameSnapshot over this WebSocket (gap recovery). */
    requestSnapshot(): void {
        if (!this.isConnected()) return;
        this.client.send({ type: 'requestSnapshot' });
    }

    onGameSnapshot(callback: (msg: GameSnapshotMessage<TGameState>) => void): void {
        this.snapshotCallback = callback;
    }

    onGameAction(callback: (msg: GameActionMessage<TAction>) => void): void {
        this.actionCallback = callback;
    }

    /** Fired when another player creates a rematch from this finished room. */
    onRematchCreated(callback: (rematchGameId: string) => void): void {
        this.rematchCallback = callback;
    }

    /** Soft presence warning: seat has gone silent and will be resigned soon. */
    onPlayerAway(callback: (slotIndex: number, resignInMs: number) => void): void {
        this.playerAwayCallback = callback;
    }

    /** Seat presence restored after a `playerAway` warning. */
    onPlayerBack(callback: (slotIndex: number) => void): void {
        this.playerBackCallback = callback;
    }

    onConnectionChange(callback: (connected: boolean) => void): void {
        this.connectionCallback = callback;
        callback(this.isConnected());
    }

    onError(callback: (error: string) => void): void {
        this.errorCallback = callback;
    }

    isConnected(): boolean {
        return this.client.isConnected();
    }
}

export function createTickRoomWebSocketClient<TGameState = unknown, TAction = unknown>(
    config: WebSocketConfig
): TickRoomWebSocketClient<TGameState, TAction> {
    return new TickRoomWebSocketClient(config);
}
