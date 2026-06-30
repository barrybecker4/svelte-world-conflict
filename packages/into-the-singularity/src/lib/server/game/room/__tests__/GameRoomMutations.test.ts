import { describe, expect, it } from 'vitest';
import { jsonResponse } from '../activeGameMutations/types';

describe('GameRoom mutation responses', () => {
    it('jsonResponse encodes success and failure bodies', async () => {
        const success = jsonResponse({ ok: true, status: 200, body: { success: true } });
        expect(success.status).toBe(200);
        expect(await success.json()).toEqual({ success: true });

        const failure = jsonResponse({ ok: false, status: 403, body: { error: 'forbidden' } });
        expect(failure.status).toBe(403);
        expect(await failure.json()).toEqual({ error: 'forbidden' });
    });
});
