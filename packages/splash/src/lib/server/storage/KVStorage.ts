import {
    createKvStorageFromBinding,
    KVStorageAdapter,
    type StorageAdapter,
    type KVNamespace
} from 'multiplayer-framework/server';

const BINDING_NAME = 'SPLASH_KV';

export class KVStorage implements StorageAdapter {
    private readonly adapter: StorageAdapter;

    constructor(platform: App.Platform) {
        this.adapter = createKvStorageFromBinding(platform, BINDING_NAME);
    }

    /** Build storage over a raw Worker KV binding (no App.Platform). */
    static fromNamespace(kv: KVNamespace): KVStorage {
        const storage = Object.create(KVStorage.prototype) as KVStorage;
        Object.defineProperty(storage, 'adapter', {
            value: new KVStorageAdapter(kv, BINDING_NAME),
            enumerable: false,
            writable: false
        });
        return storage;
    }

    async get<T = unknown>(key: string): Promise<T | null> {
        return this.adapter.get<T>(key);
    }

    async put(key: string, value: unknown): Promise<void> {
        return this.adapter.put(key, value);
    }

    async delete(key: string): Promise<void> {
        return this.adapter.delete(key);
    }

    async list(prefix?: string): Promise<{ keys: Array<{ name: string }> }> {
        return this.adapter.list(prefix);
    }

    getStorageInfo(): { type: string } {
        return this.adapter.getStorageInfo();
    }
}
