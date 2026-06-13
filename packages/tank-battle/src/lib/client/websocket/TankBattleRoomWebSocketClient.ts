import { WebSocketClient } from 'multiplayer-framework/client';
import type { TankBattleState, TankInput } from '$lib/game/entities/gameTypes';
import type {
    TankBattleGameUpdateMessage,
    TankBattleInputAckMessage,
    TankBattleOutgoingMessage
} from '$lib/messages/tankBattleMessages';
import { ROOM_WORKER_CONFIG } from '$lib/room-config';

let instance: TankBattleRoomWebSocketClient | null = null;

export class TankBattleRoomWebSocketClient {
    private client: WebSocketClient<TankBattleState, TankBattleOutgoingMessage>;
    private gameId: string | null = null;
    private slotIndex: number | null = null;
    private inputSeq = 0;
    private stateCallback: ((state: TankBattleState) => void) | null = null;
    private ackCallback: ((ack: TankBattleInputAckMessage) => void) | null = null;
    private connectionCallback: ((connected: boolean) => void) | null = null;
    private connected = false;

    constructor() {
        this.client = new WebSocketClient<TankBattleState, TankBattleOutgoingMessage>(ROOM_WORKER_CONFIG, undefined, false);
        this.setupEventHandlers();
    }

    private setupEventHandlers(): void {
        this.client.on('gameUpdate', (message: TankBattleGameUpdateMessage) => {
            if (message.gameState && this.stateCallback) {
                this.stateCallback(message.gameState);
            }
        });

        this.client.on('inputAck', (message: TankBattleInputAckMessage) => {
            this.ackCallback?.(message);
        });

        this.client.onConnected(() => {
            this.connected = true;
            this.connectionCallback?.(true);
        });

        this.client.onDisconnected(() => {
            this.connected = false;
            this.connectionCallback?.(false);

            const gameId = this.gameId;
            const slotIndex = this.slotIndex;
            if (gameId !== null && slotIndex !== null) {
                setTimeout(() => {
                    if (!this.isConnected() && this.gameId === gameId) {
                        this.connect(gameId, slotIndex).catch(() => {});
                    }
                }, 2000);
            }
        });
    }

    async connect(gameId: string, slotIndex: number): Promise<void> {
        this.gameId = gameId;
        this.slotIndex = slotIndex;
        await this.client.connect(gameId, { slotIndex: String(slotIndex) });
    }

    disconnect(): void {
        this.gameId = null;
        this.slotIndex = null;
        this.client.disconnect();
        this.connected = false;
        this.connectionCallback?.(false);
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
        this.sendInput({
            rotateLeft: false,
            rotateRight: false,
            thrustForward: false,
            thrustReverse: false,
            fire: false
        });
    }

    onStateUpdate(callback: (state: TankBattleState) => void): void {
        this.stateCallback = callback;
    }

    onInputAck(callback: (ack: TankBattleInputAckMessage) => void): void {
        this.ackCallback = callback;
    }

    onConnectionChange(callback: (connected: boolean) => void): void {
        this.connectionCallback = callback;
        callback(this.connected);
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
