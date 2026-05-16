import { KVStorageAdapter, type StorageAdapter, type KVNamespace } from 'multiplayer-framework/server';

const BINDING_NAME = 'DND_KV';

export class KVStorage implements StorageAdapter {
    private adapter: KVStorageAdapter;

    constructor(platform: App.Platform) {
        const kv = platform?.env?.[BINDING_NAME] as KVNamespace | undefined;
        this.adapter = new KVStorageAdapter(kv, BINDING_NAME);
    }

    get<T>(key: string): Promise<T | null> {
        return this.adapter.get<T>(key);
    }

    put<T>(key: string, value: T): Promise<void> {
        return this.adapter.put(key, value);
    }

    delete(key: string): Promise<void> {
        return this.adapter.delete(key);
    }

    list(prefix?: string): Promise<string[]> {
        return this.adapter.list(prefix);
    }
}
