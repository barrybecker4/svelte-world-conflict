import { describe, expect, it, vi, afterEach } from 'vitest';
import { isKvFallbackAllowed, isLocalNodeDev } from './runtimeUtils';

describe('runtimeUtils', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
    });

    it('isLocalNodeDev is true when node and import.meta.env.DEV', () => {
        vi.stubGlobal('process', { versions: { node: '20.0.0' }, env: {} });
        vi.stubEnv('DEV', true);
        expect(isLocalNodeDev()).toBe(true);
    });

    it('isKvFallbackAllowed requires ALLOW_KV_FALLBACK in local dev', () => {
        vi.stubGlobal('process', {
            versions: { node: '20.0.0' },
            env: { ALLOW_KV_FALLBACK: 'true' }
        });
        vi.stubEnv('DEV', true);
        expect(isKvFallbackAllowed()).toBe(true);
    });

    it('isKvFallbackAllowed is false without flag', () => {
        vi.stubGlobal('process', { versions: { node: '20.0.0' }, env: {} });
        vi.stubEnv('DEV', true);
        expect(isKvFallbackAllowed()).toBe(false);
    });
});
