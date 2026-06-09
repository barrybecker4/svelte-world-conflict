import { getWorkerHttpUrl, isLocalDevelopment, type WebSocketConfig } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG, SESSION_WORKER_CONFIG } from '$lib/websocket-config';
import type { NotifyEnv } from './notifyTypes';

export type { NotifyEnv };

function isLocalWorkerBinding(url: string | undefined): boolean {
    if (!url?.trim()) return false;
    try {
        const host = new URL(url).hostname;
        return host === 'localhost' || host === '127.0.0.1';
    } catch {
        return false;
    }
}

/** Prefer wrangler/platform bindings; Cloudflare Workers have no window or NODE_ENV. */
export function resolveNotifyWorkerUrl(config: WebSocketConfig, platformUrl: string | undefined): string {
    const bound = platformUrl?.trim();
    if (bound) return bound.replace(/\/$/, '');
    const inBrowser = typeof window !== 'undefined';
    const inDevServer =
        !inBrowser && typeof process !== 'undefined' && process.env?.NODE_ENV === 'development';
    const useLocal = !!config.localHost && (isLocalDevelopment() || inDevServer);
    return getWorkerHttpUrl(config, useLocal);
}

export function getMultiplayerWorkerUrl(env?: NotifyEnv): string {
    if (env?.MULTIPLAYER_WORKER_URL?.trim()) {
        return env.MULTIPLAYER_WORKER_URL.replace(/\/$/, '');
    }
    if (isLocalWorkerBinding(env?.SESSION_WORKER_URL)) {
        return getWorkerHttpUrl(WEBSOCKET_CONFIG, true);
    }
    return resolveNotifyWorkerUrl(WEBSOCKET_CONFIG, undefined);
}

export function getSessionWorkerUrl(env?: NotifyEnv): string {
    return resolveNotifyWorkerUrl(SESSION_WORKER_CONFIG, env?.SESSION_WORKER_URL);
}
