import { describe, expect, it, vi } from 'vitest';
import { getAuthKv, getGalacticAuthConfig, getMergedServerEnv } from './authConfig';

vi.mock('multiplayer-framework/server', async importOriginal => {
    const actual = await importOriginal<typeof import('multiplayer-framework/server')>();
    return {
        ...actual,
        getEnv: vi.fn(async () => ({ SESSION_SIGNING_SECRET: 'from-dev-vars' }))
    };
});

describe('authConfig', () => {
    it('getGalacticAuthConfig uses bb4_auth_session without paywall', () => {
        const config = getGalacticAuthConfig({});
        expect(config.cookieName).toBe('bb4_auth_session');
        expect(config.requirePaidSubscription).toBe(false);
        expect(config.appBaseUrl).toBe('http://localhost:5173');
    });

    it('getAuthKv returns platform binding', () => {
        const kv = {};
        const platform = { env: { AUTH_KV: kv } } as App.Platform;
        expect(getAuthKv(platform)).toBe(kv);
    });

    it('getMergedServerEnv lets platform env override dev vars', async () => {
        const merged = await getMergedServerEnv({
            env: { GALACTIC_CONFLICT_KV: 'kv', SESSION_SIGNING_SECRET: 'platform' }
        } as unknown as App.Platform);
        expect(merged.SESSION_SIGNING_SECRET).toBe('platform');
        expect(merged.GALACTIC_CONFLICT_KV).toBe('kv');
    });
});
