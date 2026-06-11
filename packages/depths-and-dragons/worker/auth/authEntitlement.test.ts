import { describe, it, expect } from 'vitest';
import { isHostEntitled } from './authEntitlement';
import type { AuthConfig } from '../../multiplayer-framework/src/shared/auth/types';

const config: AuthConfig = {
    cookieName: 'test',
    sessionTtlSeconds: 3600,
    magicLinkTtlSeconds: 900,
    appBaseUrl: 'http://localhost',
    appName: 'Test',
    requirePaidSubscription: false
};

function mockKv(data: Record<string, string>) {
    return {
        get: async (key: string) => data[key] ?? null
    };
}

describe('isHostEntitled', () => {
    it('allows when no hostUserId', async () => {
        expect(await isHostEntitled(mockKv({}), undefined, config)).toBe(true);
    });

    it('allows verified host when paid not required', async () => {
        const kv = mockKv({
            'auth:user:u1': JSON.stringify({
                id: 'u1',
                email: 'a@b.com',
                emailVerifiedAt: Date.now(),
                createdAt: Date.now()
            })
        });
        expect(await isHostEntitled(kv, 'u1', config)).toBe(true);
    });

    it('blocks unverified host when paid not required', async () => {
        const kv = mockKv({
            'auth:user:u1': JSON.stringify({
                id: 'u1',
                email: 'a@b.com',
                emailVerifiedAt: null,
                createdAt: Date.now()
            })
        });
        expect(await isHostEntitled(kv, 'u1', config)).toBe(false);
    });

    it('allows missing host user in KV when paid not required (local dev KV split)', async () => {
        expect(await isHostEntitled(mockKv({}), 'u1', config)).toBe(true);
    });

    it('blocks missing host user when paid is required', async () => {
        const paidConfig = { ...config, requirePaidSubscription: true };
        expect(await isHostEntitled(mockKv({}), 'u1', paidConfig)).toBe(false);
    });
});
