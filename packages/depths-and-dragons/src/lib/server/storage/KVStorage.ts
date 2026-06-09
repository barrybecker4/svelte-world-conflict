import { KVStorageAdapter, type KVNamespace } from 'multiplayer-framework/server';

const BINDING_NAME = 'DND_KV';

interface KVListPage {
    keys: Array<{ name: string }>;
    list_complete: boolean;
    cursor?: string;
}

interface PaginatedKVNamespace extends KVNamespace {
    list(options?: { prefix?: string; cursor?: string }): Promise<KVListPage>;
}

export class KVStorage {
    private adapter: KVStorageAdapter;
    private kv: PaginatedKVNamespace | null;

    constructor(platform: App.Platform) {
        const kv = platform?.env?.[BINDING_NAME] as PaginatedKVNamespace | undefined;
        this.kv = kv ?? null;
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

    async list(prefix?: string): Promise<{ keys: Array<{ name: string }> }> {
        return this.adapter.list(prefix);
    }

    /** List all key names under prefix, following KV pagination cursors. */
    async listAllKeys(prefix: string): Promise<string[]> {
        if (!this.kv) {
            const page = await this.adapter.list(prefix);
            return page.keys.map((k) => k.name);
        }

        const names: string[] = [];
        let cursor: string | undefined;
        do {
            const page = await this.kv.list({ prefix, cursor });
            for (const key of page.keys) {
                names.push(key.name);
            }
            cursor = page.list_complete ? undefined : page.cursor;
        } while (cursor);

        return names;
    }
}
