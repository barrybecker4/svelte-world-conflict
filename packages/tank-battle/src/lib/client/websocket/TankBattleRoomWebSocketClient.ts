import { WebSocketClient } from 'multiplayer-framework/client';
import type { TankBattleState, TankInput } from '$lib/game/entities/gameTypes';
import type { TankBattleAction } from '$lib/game/actions/types';
import { NEUTRAL_TANK_INPUT } from '$lib/game/constants/tankInput';
import type {
    TankBattleGameActionMessage,
    TankBattleGameSnapshotMessage,
    TankBattleInputAckMessage,
    TankBattleOutgoingMessage
} from '$lib/messages/tankBattleMessages';
import { ROOM_WORKER_CONFIG } from '$lib/room-config';

export class TankBattleRoomWebSocketClient {
    private client: WebSocketClient<TankBattleState, TankBattleOutgoingMessage>;
    private gameId: string | null = null;
    private slotIndex: number | null = null;
    private inputSeq = 0;
    private wasDisconnected = false;
    private snapshotCallback: ((msg: TankBattleGameSnapshotMessage) => void) | null = null;
    private actionCallback: ((msg: TankBattleGameActionMessage) => void) | null = null;
    private legacyStateCallback: ((state: TankBattleState) => void) | null = null;
    private ackCallback: ((ack: TankBattleInputAckMessage) => void) | null = null;
    private connectionCallback: ((connected: boolean) => void) | null = null;
    private rttCallback: ((rttMs: number) => void) | null = null;
    private pingIntervalId: ReturnType<typeof setInterval> | null = null;

    constructor() {
        this.client = new WebSocketClient<TankBattleState, TankBattleOutgoingMessage>(
            ROOM_WORKER_CONFIG,
            undefined,
            false
        );
        this.setupEventHandlers();
    }

    private setupEventHandlers(): void {
        this.client.onGameUpdate(gameState => {
            if (gameState && this.legacyStateCallback) {
                this.legacyStateCallback(gameState);
            }
        });

        this.client.on('gameSnapshot', (message: TankBattleGameSnapshotMessage) => {
            this.snapshotCallback?.(message);
        });

        this.client.on('gameAction', (message: TankBattleGameActionMessage) => {
            this.actionCallback?.(message);
        });

        this.client.on('inputAck', (message: TankBattleInputAckMessage) => {
            this.ackCallback?.(message);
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
        this.inputSeq = 0;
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
        this.inputSeq = 0;
        this.snapshotCallback = null;
        this.actionCallback = null;
        this.legacyStateCallback = null;
        this.ackCallback = null;
        this.connectionCallback = null;
        this.rttCallback = null;
        this.client.disconnect();
    }

    startPingInterval(intervalMs = 3000): void {
        this.stopPingInterval();
        this.pingIntervalId = setInterval(() => {
            if (this.isConnected()) {
                this.client.send({ type: 'ping', timestamp: performance.now() } as TankBattleOutgoingMessage);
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

    sendInput(input: TankInput): void {
        if (this.slotIndex === null || !this.isConnected()) return;
        this.inputSeq += 1;
        this.client.send({
            type: 'input',
            slotIndex: this.slotIndex,
            input: { ...input },
            seq: this.inputSeq
        });
    }

    sendNeutralInput(): void {
        this.sendInput(NEUTRAL_TANK_INPUT);
    }

    onGameSnapshot(callback: (msg: TankBattleGameSnapshotMessage) => void): void {
        this.snapshotCallback = callback;
    }

    onGameAction(callback: (msg: TankBattleGameActionMessage) => void): void {
        this.actionCallback = callback;
    }

    /** @deprecated Prefer onGameSnapshot */
    onStateUpdate(callback: (state: TankBattleState) => void): void {
        this.legacyStateCallback = callback;
    }

    onInputAck(callback: (ack: TankBattleInputAckMessage) => void): void {
        this.ackCallback = callback;
    }

    onConnectionChange(callback: (connected: boolean) => void): void {
        this.connectionCallback = callback;
        callback(this.isConnected());
    }

    isConnected(): boolean {
        return this.client.isConnected();
    }
}
