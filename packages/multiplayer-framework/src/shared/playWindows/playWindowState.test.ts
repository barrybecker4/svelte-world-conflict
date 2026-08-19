import { describe, expect, it } from 'vitest';
import {
    formatPlayWindowCountdown,
    formatPlayWindowLocal,
    formatPlayWindowRemaining,
    getPlayWindowState,
    parsePlayWindowSlot
} from './playWindowState';
import { zonedLocalToUtc } from './timezone';
import type { PlayWindowSchedule } from './types';

const PACIFIC = 'America/Los_Angeles';

const schedule: PlayWindowSchedule = {
    timezone: PACIFIC,
    slots: ['16:00', '19:00', '20:30']
};

function pacificLocalToDate(
    year: number,
    month: number,
    day: number,
    hour: number,
    minute: number
): Date {
    return new Date(zonedLocalToUtc({ year, month, day, hour, minute }, PACIFIC));
}

describe('parsePlayWindowSlot', () => {
    it('accepts hour and half-hour anchors', () => {
        expect(parsePlayWindowSlot('16:00')).toEqual({ hour: 16, minute: 0 });
        expect(parsePlayWindowSlot('20:30')).toEqual({ hour: 20, minute: 30 });
    });

    it('rejects invalid slots', () => {
        expect(() => parsePlayWindowSlot('16:15')).toThrow(/Invalid play window slot/);
        expect(() => parsePlayWindowSlot('25:00')).toThrow(/Invalid play window slot/);
    });
});

describe('getPlayWindowState', () => {
    it('returns between phase with countdown to next anchor', () => {
        const now = pacificLocalToDate(2026, 3, 10, 15, 0);
        const state = getPlayWindowState(schedule, now);

        expect(state.phase).toBe('between');
        expect(state.slotIndex).toBe(0);
        expect(state.countdownMs).toBe(60 * 60 * 1000);
    });

    it('returns active phase at anchor start', () => {
        const now = pacificLocalToDate(2026, 3, 10, 16, 0);
        const state = getPlayWindowState(schedule, now);

        expect(state.phase).toBe('active');
        expect(state.slotIndex).toBe(0);
        expect(state.countdownMs).toBe(30 * 60 * 1000);
    });

    it('stays active until the 30-minute band ends', () => {
        const now = pacificLocalToDate(2026, 3, 10, 16, 29);
        const state = getPlayWindowState(schedule, now);

        expect(state.phase).toBe('active');
        expect(state.countdownMs).toBe(60 * 1000);
    });

    it('switches to between after the active band', () => {
        const now = pacificLocalToDate(2026, 3, 10, 16, 30);
        const state = getPlayWindowState(schedule, now);

        expect(state.phase).toBe('between');
        expect(state.slotIndex).toBe(1);
        expect(state.anchorAt).toBe(pacificLocalToDate(2026, 3, 10, 19, 0).getTime());
    });

    it('supports half-hour anchors', () => {
        const now = pacificLocalToDate(2026, 3, 10, 20, 30);
        const state = getPlayWindowState(schedule, now);

        expect(state.phase).toBe('active');
        expect(state.slotIndex).toBe(2);
    });

    it('wraps to the next day after the last slot', () => {
        const now = pacificLocalToDate(2026, 3, 10, 21, 15);
        const state = getPlayWindowState(schedule, now);

        expect(state.phase).toBe('between');
        expect(state.anchorAt).toBe(pacificLocalToDate(2026, 3, 11, 16, 0).getTime());
    });
});

describe('formatPlayWindowLocal', () => {
    it('formats in the viewer timezone', () => {
        const instant = pacificLocalToDate(2026, 3, 10, 16, 0).getTime();
        const label = formatPlayWindowLocal(instant, PACIFIC);
        expect(label).toMatch(/Tue/);
        expect(label).toMatch(/4:00/);
    });
});

describe('formatPlayWindowCountdown', () => {
    it('formats sub-hour and multi-hour countdowns', () => {
        expect(formatPlayWindowCountdown(43 * 60 * 1000)).toBe('43 min');
        expect(formatPlayWindowCountdown(90 * 60 * 1000)).toBe('1h 30m');
        expect(formatPlayWindowCountdown(30 * 1000)).toBe('< 1 min');
    });
});

describe('formatPlayWindowRemaining', () => {
    it('formats remaining time for active windows', () => {
        expect(formatPlayWindowRemaining(11 * 60 * 1000)).toBe('11 more min');
        expect(formatPlayWindowRemaining(90 * 60 * 1000)).toBe('1h 30m more');
        expect(formatPlayWindowRemaining(30 * 1000)).toBe('< 1 more min');
    });
});
