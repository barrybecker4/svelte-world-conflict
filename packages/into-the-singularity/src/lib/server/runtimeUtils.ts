/**
 * Runtime environment detection (Node vs worker, dev vs prod).
 * Used to choose local vs remote worker URL and optional KV fallback.
 */

declare const process: { versions?: { node?: string } } | undefined;

/**
 * True when running in Node (e.g. SvelteKit dev server) and in development mode.
 * Used to prefer local WebSocket worker URL and, when explicitly opted in, KV fallback.
 */
export function isLocalNodeDev(): boolean {
    const maybeProcess =
        typeof globalThis !== 'undefined' ? (globalThis as unknown as { process?: typeof process }).process : undefined;
    const isNode = !!maybeProcess?.versions?.node;
    return isNode && (import.meta.env?.DEV ?? false);
}

/**
 * True only in local Node dev when ALLOW_KV_FALLBACK is set; otherwise false (fail fast).
 */
export function isKvFallbackAllowed(): boolean {
    if (!isLocalNodeDev()) return false;
    const maybeProcess =
        typeof globalThis !== 'undefined'
            ? (globalThis as unknown as { process?: { env?: Record<string, string> } }).process
            : undefined;
    const env = maybeProcess?.env;
    return env?.ALLOW_KV_FALLBACK === 'true';
}

