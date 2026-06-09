import { describe, expect, it } from 'vitest';
import { generateGameId, getErrorMessage, handleApiError } from './api-utils';

describe('api-utils', () => {
    it('generateGameId uses dnd- prefix', () => {
        expect(generateGameId()).toMatch(/^dnd-[a-f0-9]{8}$/);
    });

    it('getErrorMessage reads Error message', () => {
        expect(getErrorMessage(new Error('boom'))).toBe('boom');
        expect(getErrorMessage(42)).toBe('42');
    });

    it('handleApiError returns json with message', async () => {
        const response = handleApiError(new Error('failed'), 'testing', 400);
        expect(response.status).toBe(400);
        const body = (await response.json()) as { error: string };
        expect(body.error).toBe('failed');
    });
});
