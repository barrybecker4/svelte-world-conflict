declare const process: { versions?: { node?: string }; env?: Record<string, string> } | undefined;

export function isLocalNodeDev(): boolean {
    const maybeProcess =
        typeof globalThis !== 'undefined' ? (globalThis as unknown as { process?: typeof process }).process : undefined;
    return !!maybeProcess?.versions?.node && (import.meta.env?.DEV ?? false);
}

export function isKvFallbackAllowed(): boolean {
    if (!isLocalNodeDev()) return false;
    const maybeProcess =
        typeof globalThis !== 'undefined'
            ? (globalThis as unknown as { process?: { env?: Record<string, string> } }).process
            : undefined;
    return maybeProcess?.env?.ALLOW_KV_FALLBACK === 'true';
}
