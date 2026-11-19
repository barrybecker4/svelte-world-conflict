import { describe, expect, it } from 'vitest';
import type { GameEvent } from '#lib/game/types.js';
import { getEventsToToast, shouldToastEvent } from '../toastEvents';

function makeEvent(overrides: Partial<GameEvent> & { id: string; type: GameEvent['type'] }): GameEvent {
    return {
        ...overrides,
        timestamp: new Date('2030-01-01T00:00:00Z'),
        title: '',
        description: ''
    } as GameEvent;
}

describe('getEventsToToast', () => {
    it('filters world dialog events and keeps normal world events', () => {
        const events: GameEvent[] = [
            makeEvent({
                id: 'dialog',
                type: 'world_event',
                data: { eventId: 'bitcoin_standard' } as unknown as GameEvent['data']
            }),
            makeEvent({
                id: 'normal',
                type: 'world_event',
                data: { eventId: 'global_announcement' } as unknown as GameEvent['data']
            })
        ];
        const toasts = getEventsToToast(events, null, new Set<string>(), null);
        expect(toasts.map(event => event.id)).toEqual(['normal']);
    });

    it('includes player_deal and policy_resolved when unseen', () => {
        const events: GameEvent[] = [
            makeEvent({ id: 'd1', type: 'player_deal' }),
            makeEvent({ id: 'p1', type: 'policy_resolved' })
        ];
        const toasts = getEventsToToast(events, null, new Set<string>(), null);
        expect(toasts.map(e => e.id)).toEqual(['d1', 'p1']);
    });
});

describe('shouldToastEvent', () => {
    function makeEvent(overrides: Partial<GameEvent> & { id: string; type: GameEvent['type'] }): GameEvent {
        return {
            ...overrides,
            timestamp: new Date('2030-01-01T00:00:00Z'),
            title: '',
            description: ''
        } as GameEvent;
    }

    it('toasts patent_discovered only for current company', () => {
        const mine = makeEvent({
            id: '1',
            type: 'patent_discovered',
            companyId: 'c_self'
        });
        const other = makeEvent({
            id: '2',
            type: 'patent_discovered',
            companyId: 'c_other'
        });
        expect(shouldToastEvent(mine, 'c_self')).toBe(true);
        expect(shouldToastEvent(other, 'c_self')).toBe(false);
        expect(shouldToastEvent(mine, null)).toBe(false);
    });

    it('toasts world_event without eventId', () => {
        const e = makeEvent({ id: 'w1', type: 'world_event', data: {} as GameEvent['data'] });
        expect(shouldToastEvent(e, null)).toBe(true);
    });

    it('skips world dialog ids', () => {
        const e = makeEvent({
            id: 'w2',
            type: 'world_event',
            data: { eventId: 'bitcoin_standard' } as unknown as GameEvent['data']
        });
        expect(shouldToastEvent(e, null)).toBe(false);
    });

    it('toasts non-dialog world_event eventId', () => {
        const e = makeEvent({
            id: 'w3',
            type: 'world_event',
            data: { eventId: 'global_announcement' } as unknown as GameEvent['data']
        });
        expect(shouldToastEvent(e, null)).toBe(true);
    });

    it('returns false for unknown event types', () => {
        const e = makeEvent({ id: 'x', type: 'company_bankrupt' });
        expect(shouldToastEvent(e, null)).toBe(false);
    });

    it('skips macro_change periodic metric updates', () => {
        const e = makeEvent({
            id: 'm1',
            type: 'macro_change',
            title: 'Inflation Rate Update',
            description: 'Current Inflation Rate: 2.00%',
            data: { metric: 'Inflation Rate', value: 0.02 }
        });
        expect(shouldToastEvent(e, null)).toBe(false);
    });

    it('toasts recurring_buys_cancelled_bitcoin_standard only for current company', () => {
        const mine = makeEvent({
            id: 'rb3',
            type: 'recurring_buys_cancelled_bitcoin_standard',
            companyId: 'c_self'
        });
        expect(shouldToastEvent(mine, 'c_self')).toBe(true);
        expect(shouldToastEvent(mine, null)).toBe(false);
    });

    it('toasts recurring_buy_year_summary only for current company', () => {
        const mine = makeEvent({
            id: 'rb1',
            type: 'recurring_buy_year_summary',
            companyId: 'c_self'
        });
        const other = makeEvent({
            id: 'rb2',
            type: 'recurring_buy_year_summary',
            companyId: 'c_other'
        });
        expect(shouldToastEvent(mine, 'c_self')).toBe(true);
        expect(shouldToastEvent(other, 'c_self')).toBe(false);
        expect(shouldToastEvent(mine, null)).toBe(false);
    });
});
