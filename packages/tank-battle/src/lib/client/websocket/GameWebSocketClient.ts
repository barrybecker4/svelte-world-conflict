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

    constructor() {
        this.client = new WebSocketClient<TankBattleState, TankBattleMessage>(WEBSOCKET_CONFIG);
        this.client.onGameUpdate(gameState => {
            if (gameState && this.stateCallback) {
                this.stateCallback(gameState);
            }
        });
    }

    async connect(gameId: string): Promise<void> {
        this.gameId = gameId;
        await this.client.connect(gameId);
    }

    disconnect(): void {
        this.client.disconnect();
        this.gameId = null;
    }

    on(event: string, handler: (...args: unknown[]) => void): void {
        this.client.on(event, handler);
    }

    onStateUpdate(callback: (state: TankBattleState) => void): void {
        this.stateCallback = callback;
    }
}

export function getWebSocketClient(): GameWebSocketClient {
    if (!instance) {
        instance = new GameWebSocketClient();
    }
    return instance;
}
