import { WebSocketClient } from 'multiplayer-framework/client';
import type { BaseMessage } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import type { TankBattleState } from '$lib/game/entities/gameTypes';

export type TankBattleMessage = BaseMessage;

let instance: GameWebSocketClient | null = null;

export class GameWebSocketClient {
    private client: WebSocketClient<TankBattleState, TankBattleMessage>;
    private gameId: string | null = null;
    private stateCallback: ((state: TankBattleState) => void) | null = null;
    private connectionCallback: ((connected: boolean) => void) | null = null;
    private connected = false;

    constructor() {
        this.client = new WebSocketClient<TankBattleState, TankBattleMessage>(WEBSOCKET_CONFIG);
        this.setupEventHandlers();
    }

    private setupEventHandlers(): void {
        this.client.onGameUpdate(gameState => {
            if (gameState && this.stateCallback) {
                this.stateCallback(gameState);
            }
        });

        this.client.onConnected(() => {
            this.connected = true;
            this.connectionCallback?.(true);
        });

        this.client.onDisconnected(() => {
            this.connected = false;
            this.connectionCallback?.(false);

            const gameId = this.gameId;
            if (gameId) {
                setTimeout(() => {
                    if (!this.isConnected() && this.gameId === gameId) {
                        this.connect(gameId).catch(() => {});
                    }
                }, 2000);
            }
        });
    }

    async connect(gameId: string): Promise<void> {
        this.gameId = gameId;
        await this.client.connect(gameId);
    }

    disconnect(): void {
        this.gameId = null;
        this.client.disconnect();
        this.connected = false;
        this.connectionCallback?.(false);
    }

    on(event: string, handler: (...args: unknown[]) => void): void {
        this.client.on(event, handler);
    }

    onStateUpdate(callback: (state: TankBattleState) => void): void {
        this.stateCallback = callback;
    }

    onConnectionChange(callback: (connected: boolean) => void): void {
        this.connectionCallback = callback;
        callback(this.connected);
    }

    isConnected(): boolean {
        return this.client.isConnected();
    }
}

export function getWebSocketClient(): GameWebSocketClient {
    if (!instance) {
        instance = new GameWebSocketClient();
    }
    return instance;
}
