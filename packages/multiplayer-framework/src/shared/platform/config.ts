/**
 * WebSocket configuration utilities
 */

/**
 * Check if we're running in local development environment
 *
 * @param urlOrHostname - Optional URL object or hostname string. If not provided, uses window.location in browser context
 * @returns true if running locally, false if in production
 */
export function isLocalDevelopment(urlOrHostname?: URL | string): boolean {
    let hostname: string;
    let port: string | undefined;

    if (urlOrHostname instanceof URL) {
        // Worker context - URL object provided
        hostname = urlOrHostname.hostname;
        port = urlOrHostname.port;
    } else if (typeof urlOrHostname === 'string') {
        // Hostname string provided
        hostname = urlOrHostname;
    } else if (typeof window !== 'undefined') {
        // Browser context - use window.location
        hostname = window.location.hostname;
        port = window.location.port;
    } else {
        // Server-side context (no window, e.g. SvelteKit SSR): use NODE_ENV as signal
        const proc = (globalThis as { process?: { env?: { NODE_ENV?: string } } }).process;
        return proc?.env?.NODE_ENV === 'development';
    }

    // Check for localhost/127.0.0.1 or local dev port (8787 for wrangler dev)
    return hostname === 'localhost' || hostname === '127.0.0.1' || port === '8787';
}

export interface WebSocketConfig {
    /**
     * Production WebSocket worker URL (without protocol)
     * Example: 'my-websocket-worker.workers.dev'
     */
    workerUrl: string;

    /**
     * Local development WebSocket host
     * Default: 'localhost:8787'
     */
    localHost?: string;
}

/**
 * Whether server-side notify / state HTTP should target `config.localHost`.
 *
 * Browser clients already use {@link isLocalDevelopment} via `window.location`.
 * API routes under `wrangler pages dev` often have neither `window` nor
 * `NODE_ENV=development`, so also honor Vite `import.meta.env.DEV` (same signal
 * game packages use for `WebSocketWorkerGameRecordStore`).
 */
export function shouldUseLocalWebSocketWorker(config: WebSocketConfig): boolean {
    if (!config.localHost) {
        return false;
    }
    if (isLocalDevelopment()) {
        return true;
    }
    const viteDev = (import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV;
    if (viteDev) {
        return true;
    }
    const nodeEnv = (globalThis as { process?: { env?: { NODE_ENV?: string } } }).process?.env?.NODE_ENV;
    if (typeof window === 'undefined' && nodeEnv === 'development') {
        return true;
    }
    return false;
}

/**
 * Build WebSocket URL for a specific game
 * @param gameId - The game ID to connect to
 * @param config - WebSocket configuration
 * @returns WebSocket URL (ws:// for local, wss:// for production)
 */
export function buildWebSocketUrl(gameId: string, config: WebSocketConfig): string {
    if (typeof window === 'undefined') {
        console.warn('[buildWebSocketUrl] Window is undefined, returning empty string');
        return '';
    }

    // Validate gameId
    if (!gameId || gameId === 'null' || gameId === 'undefined') {
        const error = `Invalid gameId for WebSocket connection: ${gameId}`;
        console.error('[buildWebSocketUrl]', error);
        throw new Error(error);
    }

    // Local dev is supported when a local worker is actually running.
    // If the app is running on localhost but `localHost` is not provided,
    // we should still connect to the configured production workerUrl.
    const useLocalHost = isLocalDevelopment() && !!config.localHost;

    // Validate workerUrl for production
    if (!useLocalHost && !config.workerUrl) {
        const error =
            'workerUrl is not defined in WebSocketConfig. Please set WEBSOCKET_WORKER_URL in websocket-config.ts';
        console.error('[buildWebSocketUrl]', error, { config });
        throw new Error(error);
    }

    const host = useLocalHost ? config.localHost! : config.workerUrl.replace('https://', '').replace('http://', '');

    // In local dev the app often runs on http:, but the production worker requires wss:.
    // Using ws: against an https worker host will fail and causes clients to miss game updates.
    let protocol: 'ws:' | 'wss:';
    if (useLocalHost) {
        protocol = 'ws:';
    } else if (config.workerUrl.startsWith('http://')) {
        protocol = 'ws:';
    } else {
        // Default to secure websockets for production (covers https:// and protocol-less hostnames)
        protocol = 'wss:';
    }

    const url = `${protocol}//${host}/websocket?gameId=${encodeURIComponent(gameId)}`;

    console.log('[buildWebSocketUrl] Built URL:', url);
    return url;
}

/**
 * Get the HTTP URL for the WebSocket worker
 * @param config - WebSocket configuration
 * @param isLocal - Whether we're in local development
 * @returns HTTP URL for the worker
 */
export function getWorkerHttpUrl(config: WebSocketConfig, isLocal: boolean = false): string {
    if (isLocal) {
        return `http://${config.localHost || 'localhost:8787'}`;
    }

    // Ensure the worker URL has a protocol
    const url = config.workerUrl;
    if (url.startsWith('http://') || url.startsWith('https://')) {
        return url;
    }
    return `https://${url}`;
}
