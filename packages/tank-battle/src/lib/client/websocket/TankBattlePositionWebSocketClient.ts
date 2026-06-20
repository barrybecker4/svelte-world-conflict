import { buildWebSocketUrl } from 'multiplayer-framework/shared';
import type { TankBattlePositionUpdateMessage } from '$lib/messages/tankBattleMessages';
import { ROOM_WORKER_CONFIG } from '$lib/room-config';

const RECONNECT_DELAY_MS = 1000;

/**
 * Dedicated connection for high-frequency tank/bullet position updates. Deliberately minimal —
 * dropped position data is expected and tolerated by design, so this skips the main client's
 * ack/backoff machinery and just reconnects on a fixed delay while the game is mounted.
 */
export class TankBattlePositionWebSocketClient {
    private ws: WebSocket | null = null;
    private gameId: string | null = null;
    private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    private closedByUser = false;
    private positionCallback: ((message: TankBattlePositionUpdateMessage) => void) | null = null;

    connect(gameId: string): void {
        this.gameId = gameId;
        this.closedByUser = false;
        this.open();
    }

    private open(): void {
        if (!this.gameId) return;
        const url = `${buildWebSocketUrl(this.gameId, ROOM_WORKER_CONFIG)}&channel=position`;
        const ws = new WebSocket(url);
        this.ws = ws;

        ws.addEventListener('message', event => {
            try {
                const data = JSON.parse(String(event.data)) as TankBattlePositionUpdateMessage;
                if (data.type === 'positionUpdate') {
                    this.positionCallback?.(data);
                }
            } catch {
                // Ignore malformed messages — next tick will arrive shortly.
            }
        });

        ws.addEventListener('close', () => this.scheduleReconnect());
        ws.addEventListener('error', () => this.scheduleReconnect());
    }

    private scheduleReconnect(): void {
        if (this.closedByUser || this.reconnectTimer !== null) return;
        this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            if (!this.closedByUser) this.open();
        }, RECONNECT_DELAY_MS);
    }

    disconnect(): void {
        this.closedByUser = true;
        this.gameId = null;
        this.positionCallback = null;
        if (this.reconnectTimer !== null) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }
        this.ws?.close();
        this.ws = null;
    }

    onPositionUpdate(callback: (message: TankBattlePositionUpdateMessage) => void): void {
        this.positionCallback = callback;
    }
}
