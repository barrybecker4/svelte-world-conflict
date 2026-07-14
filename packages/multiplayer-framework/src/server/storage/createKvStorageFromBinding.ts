import { KVStorageAdapter, type KVNamespace } from './KVStorageAdapter';
import type { StorageAdapter } from './StorageAdapter';

export type PlatformWithEnv = {
    env?: Record<string, unknown>;
};

/**
 * Create a {@link KVStorageAdapter} for a Cloudflare KV binding name.
 * Falls back to in-memory storage when the binding is unavailable (local dev).
 */
export function createKvStorageFromBinding(
    platform: PlatformWithEnv | null | undefined,
    bindingName: string
): StorageAdapter {
    const kv = platform?.env?.[bindingName] as KVNamespace | undefined;
    return new KVStorageAdapter(kv, bindingName);
}
