import { describe, expect, it } from 'vitest';
import { requirePlatform } from './platform';

describe('requirePlatform', () => {
    it('throws when platform is missing', () => {
        expect(() => requirePlatform(undefined)).toThrow('Platform not available');
        expect(() => requirePlatform(null)).toThrow('Platform not available');
    });

    it('returns platform when present', () => {
        const platform = { env: { KV: {} } };
        expect(requirePlatform(platform)).toBe(platform);
    });
});
