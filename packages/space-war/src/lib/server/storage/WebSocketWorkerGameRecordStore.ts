import { logger, getWorkerHttpUrl } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';

export class WebSocketWorkerGameRecordStore {
    private readonly timeoutMs = 3000;

    private getWorkerBaseUrl(): string {
        const isLocal = import.meta.env.DEV ?? false;
        return getWorkerHttpUrl(WEBSOCKET_CONFIG, isLocal);
    }

    async deleteGame(gameId: string): Promise<void> {
        const url = `${this.getWorkerBaseUrl()}/state?gameId=${encodeURIComponent(gameId)}`;

        const res = await fetch(url, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(this.timeoutMs)
        });

        if (res.status === 404) return;
        if (!res.ok) {
            const text = await res.text();
            logger.warn(`[WebSocketWorkerGameRecordStore] deleteGame failed (${res.status}): ${text}`);
        }
    }
}
