import { WebSocketClient } from 'multiplayer-framework/client';
import type { SpaceWarState } from '$lib/game/entities/gameTypes';
import type { SpaceWarAction } from '$lib/game/actions/types';
import type {
    SpaceWarGameActionMessage,
    SpaceWarGameSnapshotMessage,
    SpaceWarOutgoingMessage
} from '$lib/messages/spaceWarMessages';
import { ROOM_WORKER_CONFIG } from '$lib/room-config';

export class SpaceWarRoomWebSocketClient {
    private client: WebSocketClient<SpaceWarState, SpaceWarOutgoingMessage>;
    private gameId: string | null = null;
    private slotIndex: number | null = null;
    private wasDisconnected = false;
    private snapshotCallback: ((msg: SpaceWarGameSnapshotMessage) => void) | null = null;
    private actionCallback: ((msg: SpaceWarGameActionMessage) => void) | null = null;
    private connectionCallback: ((connected: boolean) => void) | null = null;
    private rttCallback: ((rttMs: number) => void) | null = null;
    private pingIntervalId: ReturnType<typeof setInterval> | null = null;

    constructor() {
        this.client = new WebSocketClient<SpaceWarState, SpaceWarOutgoingMessage>(
            ROOM_WORKER_CONFIG,
            undefined,
            false
        );
        this.setupEventHandlers();
    }

    private setupEventHandlers(): void {
        this.client.on('gameSnapshot', (message: SpaceWarGameSnapshotMessage) => {
            this.snapshotCallback?.(message);
        });

        this.client.on('gameAction', (message: SpaceWarGameActionMessage) => {
            this.actionCallback?.(message);
        });

        this.client.on('pong', (message: { timestamp?: number }) => {
            if (typeof message.timestamp === 'number') {
                this.rttCallback?.(performance.now() - message.timestamp);
            }
        });

        this.client.onConnectionChange(connected => {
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
        this.rttCallback = null;
        this.client.disconnect();
    }

    startPingInterval(intervalMs = 3000): void {
        this.stopPingInterval();
        this.pingIntervalId = setInterval(() => {
            if (this.isConnected()) {
                this.client.send({ type: 'ping', timestamp: performance.now() } as SpaceWarOutgoingMessage);
            }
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

    submitAction(action: SpaceWarAction): void {
        if (this.slotIndex === null || !this.isConnected()) return;
        this.client.send({
            type: 'submitAction',
            action
        });
    }

    onGameSnapshot(callback: (msg: SpaceWarGameSnapshotMessage) => void): void {
        this.snapshotCallback = callback;
    }

    onGameAction(callback: (msg: SpaceWarGameActionMessage) => void): void {
        this.actionCallback = callback;
    }

    onConnectionChange(callback: (connected: boolean) => void): void {
        this.connectionCallback = callback;
        callback(this.isConnected());
    }

    isConnected(): boolean {
        return this.client.isConnected();
    }
}
