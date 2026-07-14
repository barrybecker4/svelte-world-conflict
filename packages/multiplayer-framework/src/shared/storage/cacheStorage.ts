/**
 * Minimal KV-like storage surface used by shared cache helpers.
 * Satisfied by multiplayer-framework server StorageAdapter / game KVStorage wrappers.
 */
export type CacheStorage = {
    get<T = unknown>(key: string): Promise<T | null>;
    put(key: string, value: unknown): Promise<void>;
    delete(key: string): Promise<void>;
};
