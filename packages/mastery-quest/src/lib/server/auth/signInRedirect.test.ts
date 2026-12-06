import { describe, expect, it } from 'vitest';
import { redirectResponse } from './signInRedirect';

describe('redirectResponse', () => {
    it('sends a document request to the account login URL', () => {
        const response = redirectResponse(303, 'http://localhost:5191/login?next=%2Fconfigure', false);
        expect(response.status).toBe(303);
        expect(response.headers.get('location')).toBe('http://localhost:5191/login?next=%2Fconfigure');
    });

    it('sends a data request as a SvelteKit redirect payload', async () => {
        const response = redirectResponse(303, 'http://localhost:5191/login', true);
        expect(response.status).toBe(200);
        expect(response.headers.get('content-type')).toContain('application/json');
        await expect(response.json()).resolves.toEqual({
            type: 'redirect',
            status: 303,
            location: 'http://localhost:5191/login'
        });
    });
});
