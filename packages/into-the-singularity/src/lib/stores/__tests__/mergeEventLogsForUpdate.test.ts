import { describe, it, expect } from 'vitest';
import type { GameEvent } from '#lib/game/types.js';
import { mergeEventLogsForUpdate } from '../mergeEventLogsForUpdate';

function ev(id: string, day = '2035-06-01'): GameEvent {
    return {
        id,
        type: 'world_event',
        timestamp: new Date(day),
        title: id,
        description: ''
    };
}

function blackSwanLog(id: string, eventId: string): GameEvent {
    return {
        id,
        type: 'black_swan',
        timestamp: new Date('2035-07-15'),
        title: 'Swan',
        description: 'd',
        severity: 2,
        data: { eventId }
    };
}

describe('mergeEventLogsForUpdate', () => {
    it('equal length, disjoint ids — unions without loss', () => {
        const curr = [ev('a'), ev('b'), ev('c')];
        const incoming = [ev('x'), ev('y'), ev('z')];
        const out = mergeEventLogsForUpdate(curr, incoming);
        expect(out.map(e => e.id).sort()).toEqual(['a', 'b', 'c', 'x', 'y', 'z']);
    });

    it('equal length, full id overlap — incoming replaces tail (same ids)', () => {
        const curr = [ev('a'), ev('b'), ev('c')];
        const incoming = [ev('a'), ev('b'), ev('c')];
        expect(mergeEventLogsForUpdate(curr, incoming)).toHaveLength(3);
    });

    it('equal length, partial overlap — retains curr-only ids then incoming', () => {
        const curr = [ev('only-curr'), ev('b'), ev('c')];
        const incoming = [ev('b'), ev('c'), ev('only-in')];
        const out = mergeEventLogsForUpdate(curr, incoming);
        expect(out.map(e => e.id)).toEqual(['only-curr', 'b', 'c', 'only-in']);
    });

    it('longer current, shorter incoming — appends new ids (regression vs old merge)', () => {
        const curr = [ev('e0'), ev('e1'), ev('e2'), ev('e3'), ev('e4')];
        const incoming = [ev('new1'), ev('new1'), ev('new2')];
        const out = mergeEventLogsForUpdate(curr, incoming);
        expect(out.filter(e => e.id === 'new1')).toHaveLength(1);
        expect(out.map(e => e.id)).toEqual(['e0', 'e1', 'e2', 'e3', 'e4', 'new1', 'new2']);
    });

    it('simulates rolling 30/30 WS tails — retains black_swan dropped from newer tail', () => {
        const curr = [...Array.from({ length: 29 }, (_, i) => ev(`e${i}`)), blackSwanLog('swan-log', 'pandemic')];
        const incoming = Array.from({ length: 30 }, (_, i) => ev(`e${i + 1}`));
        expect(curr).toHaveLength(30);
        expect(incoming).toHaveLength(30);
        const out = mergeEventLogsForUpdate(curr, incoming);
        expect(out.some(e => e.id === 'swan-log' && e.type === 'black_swan')).toBe(true);
        expect(out.some(e => e.id === 'e30')).toBe(true);
        expect(out.some(e => e.id === 'e0')).toBe(true);
    });

    it('empty current — yields incoming', () => {
        const incoming = [ev('a'), ev('b')];
        expect(mergeEventLogsForUpdate([], incoming)).toEqual(incoming);
    });

    it('empty incoming — yields current', () => {
        const curr = [ev('a'), ev('b')];
        expect(mergeEventLogsForUpdate(curr, [])).toEqual(curr);
    });

    it('dedupes duplicate ids in incoming', () => {
        const curr = [ev('a')];
        const incoming = [ev('b'), ev('b'), ev('c')];
        const out = mergeEventLogsForUpdate(curr, incoming);
        expect(out.filter(e => e.id === 'b')).toHaveLength(1);
        expect(out.map(e => e.id)).toEqual(['a', 'b', 'c']);
    });

    it('overlapping ids — incoming row wins for shared id', () => {
        const curr = [{ ...ev('shared'), title: 'old' }];
        const incoming = [{ ...ev('shared'), title: 'new' }];
        const out = mergeEventLogsForUpdate(curr, incoming);
        expect(out).toHaveLength(1);
        expect(out[0].title).toBe('new');
    });

    it('same tech milestone with different ids — keeps one row (WS merge tail vs retained)', () => {
        const techA: GameEvent = {
            id: 'log-a',
            type: 'tech_unlock',
            timestamp: new Date('2026-04-13'),
            title: 'Advanced LLMs',
            description: 'd',
            data: { milestone: 'advanced_llms' }
        };
        const techB: GameEvent = {
            id: 'log-b',
            type: 'tech_unlock',
            timestamp: new Date('2026-04-13'),
            title: 'Advanced LLMs',
            description: 'd',
            data: { milestone: 'advanced_llms' }
        };
        const curr = [ev('older'), techA];
        const incoming = [techB];
        const out = mergeEventLogsForUpdate(curr, incoming);
        expect(out.filter(e => e.type === 'tech_unlock')).toHaveLength(1);
        expect(out.map(e => e.id)).toContain('log-a');
        expect(out.map(e => e.id)).not.toContain('log-b');
    });
});
