import { describe, expect, it } from 'vitest';
import { buildTickResponsePayload, formatCurrentDateForResponse } from '../tickResponse';

describe('formatCurrentDateForResponse', () => {
    it('returns ISO date strings for Date values', () => {
        const result = formatCurrentDateForResponse({ currentDate: new Date('2030-01-01T00:00:00.000Z') } as never);
        expect(result).toBe('2030-01-01T00:00:00.000Z');
    });

    it('returns string values unchanged', () => {
        const result = formatCurrentDateForResponse({ currentDate: '2030-01-01' } as never);
        expect(result).toBe('2030-01-01');
    });
});

describe('buildTickResponsePayload', () => {
    it('builds no-change payload when game is null', () => {
        const payload = buildTickResponsePayload(false, null, undefined, null);
        expect(payload.stateChanged).toBe(false);
        expect(payload.message).toBe('Tick processed, no changes');
        expect(payload.currentDate).toBeUndefined();
    });

    it('includes winner name and updated message when state changed', () => {
        const payload = buildTickResponsePayload(
            true,
            { status: 'COMPLETED', gameState: { currentDate: '2030-01-01' }, winnerCompanyId: 'c1' } as never,
            { currentDate: '2030-01-01' } as never,
            'Acme'
        );
        expect(payload.stateChanged).toBe(true);
        expect(payload.message).toBe('Tick processed, state updated');
        expect(payload.winnerCompanyName).toBe('Acme');
        expect(payload.winnerCompanyId).toBe('c1');
    });
});
