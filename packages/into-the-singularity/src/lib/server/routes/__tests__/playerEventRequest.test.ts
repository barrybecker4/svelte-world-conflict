import { describe, expect, it } from 'vitest';
import { parsePlayerEventRequest } from '../playerEventRequest';

describe('parsePlayerEventRequest', () => {
    it('returns 400 when playerId is missing', async () => {
        const result = parsePlayerEventRequest({ type: 'disconnect' });
        expect(result.ok).toBe(false);
        if (!result.ok) {
            expect(result.response.status).toBe(400);
            expect(await result.response.json()).toEqual({ error: 'playerId is required' });
        }
    });

    it('returns 400 when type is invalid', async () => {
        const result = parsePlayerEventRequest({ type: 'other', playerId: 'p1' });
        expect(result.ok).toBe(false);
        if (!result.ok) {
            expect(result.response.status).toBe(400);
            expect(await result.response.json()).toEqual({ error: 'Invalid event type' });
        }
    });

    it('returns 400 for null body', async () => {
        const result = parsePlayerEventRequest(null);
        expect(result.ok).toBe(false);
        if (!result.ok) {
            expect(await result.response.json()).toEqual({ error: 'playerId is required' });
        }
    });

    it('parses disconnect', () => {
        const result = parsePlayerEventRequest({
            type: 'disconnect',
            playerId: 'p1',
            timestamp: 42
        });
        expect(result.ok).toBe(true);
        if (result.ok) {
            expect(result.body).toEqual({ type: 'disconnect', playerId: 'p1', timestamp: 42 });
        }
    });

    it('parses reconnect', () => {
        const result = parsePlayerEventRequest({ type: 'reconnect', playerId: 'p2', timestamp: 0 });
        expect(result.ok).toBe(true);
        if (result.ok) {
            expect(result.body.type).toBe('reconnect');
            expect(result.body.playerId).toBe('p2');
        }
    });

    it('uses timestamp 0 when timestamp is not a finite number', () => {
        const result = parsePlayerEventRequest({
            type: 'disconnect',
            playerId: 'p1',
            timestamp: 'nope' as unknown as number
        });
        expect(result.ok).toBe(true);
        if (result.ok) {
            expect(result.body.timestamp).toBe(0);
        }
    });
});
