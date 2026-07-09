import { describe, expect, it } from 'vitest';
import { generateGameId, getErrorMessage, handleApiError, requirePlatform } from './api-utils';

describe('api-utils', () => {
    it('generateGameId uses dnd- prefix via generateShortGameId', () => {
        expect(generateGameId()).toMatch(/^dnd-[a-f0-9]{12}$/);
    });

    it('getErrorMessage reads Error message', () => {
        expect(getErrorMessage(new Error('boom'))).toBe('boom');
        expect(getErrorMessage(42)).toBe('42');
    });

    it('requirePlatform throws when platform is missing', () => {
        expect(() => requirePlatform(undefined)).toThrow('Platform not available');
    });

    it('requirePlatform returns platform when present', () => {
        const platform = { env: {} } as App.Platform;
        expect(requirePlatform(platform)).toBe(platform);
    });

    it('handleApiError returns json with message', async () => {
        const response = handleApiError(new Error('failed'), 'testing', 400);
        expect(response.status).toBe(400);
        const body = (await response.json()) as { error: string };
        expect(body.error).toBe('failed');
    });
});
