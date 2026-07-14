import { describe, expect, it, vi } from 'vitest';
import { createKvStorageFromBinding } from './createKvStorageFromBinding';
import { KVStorageAdapter } from './KVStorageAdapter';

describe('createKvStorageFromBinding', () => {
    it('returns a KVStorageAdapter using the named binding', async () => {
        const put = vi.fn().mockResolvedValue(undefined);
        const platform = {
            env: {
                TEST_KV: {
                    get: async () => null,
                    put,
                    delete: async () => undefined,
                    list: async () => ({ keys: [] })
                }
            }
        };

        const storage = createKvStorageFromBinding(platform, 'TEST_KV');
        expect(storage).toBeInstanceOf(KVStorageAdapter);
        await storage.put('k', { a: 1 });
        expect(put).toHaveBeenCalledWith('k', JSON.stringify({ a: 1 }));
    });

    it('falls back to memory when binding is missing', async () => {
        const storage = createKvStorageFromBinding({ env: {} }, 'MISSING_KV');
        await storage.put('k', 1);
        await expect(storage.get<number>('k')).resolves.toBe(1);
    });
});
