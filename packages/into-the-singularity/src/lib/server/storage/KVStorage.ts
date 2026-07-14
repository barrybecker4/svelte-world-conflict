import { createKvStorageFromBinding, type StorageAdapter } from 'multiplayer-framework/server';

const BINDING_NAME = 'INTO_THE_SINGULARITY_KV';

export class KVStorage implements StorageAdapter {
    private readonly adapter: StorageAdapter;

    constructor(platform: App.Platform) {
        this.adapter = createKvStorageFromBinding(platform, BINDING_NAME);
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
