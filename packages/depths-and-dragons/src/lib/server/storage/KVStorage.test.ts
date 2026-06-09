import { describe, expect, it, vi } from 'vitest';
import { KVStorage } from './KVStorage';

describe('KVStorage.listAllKeys', () => {
    it('paginates through KV cursors', async () => {
        const list = vi
            .fn()
            .mockResolvedValueOnce({
                keys: [{ name: 'dnd_game:a' }],
                list_complete: false,
                cursor: 'page2'
            })
            .mockResolvedValueOnce({
                keys: [{ name: 'dnd_game:b' }],
                list_complete: true,
                cursor: ''
            });

        const platform = {
            env: { DND_KV: { list } }
        } as unknown as App.Platform;

        const storage = new KVStorage(platform);
        const keys = await storage.listAllKeys('dnd_game:');
        expect(keys).toEqual(['dnd_game:a', 'dnd_game:b']);
        expect(list).toHaveBeenCalledTimes(2);
    });

    it('uses adapter list when KV binding is missing', async () => {
        const platform = { env: {} } as App.Platform;
        const storage = new KVStorage(platform);
        const keys = await storage.listAllKeys('dnd_game:');
        expect(keys).toEqual([]);
    });
});
