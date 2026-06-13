import { WebSocketClient } from 'multiplayer-framework/client';
import type { TankBattleState, TankInput } from '$lib/game/entities/gameTypes';
import { NEUTRAL_TANK_INPUT } from '$lib/game/constants/tankInput';
import type { TankBattleInputAckMessage, TankBattleOutgoingMessage } from '$lib/messages/tankBattleMessages';
import { ROOM_WORKER_CONFIG } from '$lib/room-config';

let instance: TankBattleRoomWebSocketClient | null = null;

export class TankBattleRoomWebSocketClient {
    private client: WebSocketClient<TankBattleState, TankBattleOutgoingMessage>;
    private gameId: string | null = null;
    private slotIndex: number | null = null;
    private inputSeq = 0;
    private wasDisconnected = false;
    private stateCallback: ((state: TankBattleState) => void) | null = null;
    private ackCallback: ((ack: TankBattleInputAckMessage) => void) | null = null;
    private connectionCallback: ((connected: boolean) => void) | null = null;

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
            if (gameState && this.stateCallback) {
                this.stateCallback(gameState);
            }
        });

        this.client.on('inputAck', (message: TankBattleInputAckMessage) => {
            this.ackCallback?.(message);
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
        this.setupEventHandlers();
        this.inputSeq = 0;
        this.gameId = gameId;
        this.slotIndex = slotIndex;
        const extras = slotIndex !== null ? { slotIndex: String(slotIndex) } : undefined;
        await this.client.connect(gameId, extras);
    }

    disconnect(): void {
        this.gameId = null;
        this.slotIndex = null;
        this.wasDisconnected = false;
        this.inputSeq = 0;
        this.stateCallback = null;
        this.ackCallback = null;
        this.connectionCallback = null;
        this.client.disconnect();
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

    onStateUpdate(callback: (state: TankBattleState) => void): void {
        this.stateCallback = callback;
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

export function getTankBattleRoomClient(): TankBattleRoomWebSocketClient {
    if (!instance) {
        instance = new TankBattleRoomWebSocketClient();
    }
    return instance;
}
