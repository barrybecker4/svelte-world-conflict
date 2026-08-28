import { describe, expect, it, vi } from 'vitest';
import { getAuthKv, getDepthsAuthConfig, getMergedServerEnv, isHostAuthReady } from './authConfig';

vi.mock('multiplayer-framework/server', async importOriginal => {
    const actual = await importOriginal<typeof import('multiplayer-framework/server')>();
    return {
        ...actual,
        getEnv: vi.fn(async () => ({ SESSION_SIGNING_SECRET: 'from-dev-vars' }))
    };
});

describe('authConfig', () => {
    it('isHostAuthReady requires kv and signing secret', () => {
        expect(isHostAuthReady(undefined, {})).toBe(false);
        expect(isHostAuthReady({} as never, { SESSION_SIGNING_SECRET: 'secret' })).toBe(true);
    });

    it('getDepthsAuthConfig parses paid subscription flag', () => {
        const config = getDepthsAuthConfig({ REQUIRE_PAID_SUBSCRIPTION: 'true' });
        expect(config.requirePaidSubscription).toBe(true);
    });

    it('getAuthKv returns platform binding', () => {
        const kv = {};
        const platform = { env: { AUTH_KV: kv } } as App.Platform;
        expect(getAuthKv(platform)).toBe(kv);
    });

    it('getMergedServerEnv lets platform env override dev vars', async () => {
        const merged = await getMergedServerEnv({
            env: { DND_KV: 'kv', SESSION_SIGNING_SECRET: 'platform' }
        } as unknown as App.Platform);
        expect(merged.SESSION_SIGNING_SECRET).toBe('platform');
        expect(merged.DND_KV).toBe('kv');
    });

    it('getMergedServerEnv fills from dev vars when platform omits keys', async () => {
        const merged = await getMergedServerEnv({
            env: { DND_KV: 'kv' }
        } as unknown as App.Platform);
        expect(merged.SESSION_SIGNING_SECRET).toBe('from-dev-vars');
        expect(merged.DND_KV).toBe('kv');
    });
});
