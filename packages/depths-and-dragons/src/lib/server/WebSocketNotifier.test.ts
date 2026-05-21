import { describe, expect, it } from 'vitest';
import { resolveNotifyWorkerUrl } from './WebSocketNotifier';
import { SESSION_WORKER_CONFIG, WEBSOCKET_CONFIG } from '$lib/websocket-config';

describe('resolveNotifyWorkerUrl', () => {
    it('uses SESSION_WORKER_URL from platform env when set', () => {
        expect(
            resolveNotifyWorkerUrl(SESSION_WORKER_CONFIG, 'http://localhost:8788/')
        ).toBe('http://localhost:8788');
    });

    it('uses production session URL from bindings', () => {
        expect(
            resolveNotifyWorkerUrl(
                SESSION_WORKER_CONFIG,
                'https://depths-and-dragons-session.example.workers.dev'
            )
        ).toBe('https://depths-and-dragons-session.example.workers.dev');
    });

    it('falls back to production worker when no binding and no browser context', () => {
        expect(resolveNotifyWorkerUrl(WEBSOCKET_CONFIG, undefined)).toBe(
            'https://multiplayer-games-websocket.barrybecker4.workers.dev'
        );
    });
});
