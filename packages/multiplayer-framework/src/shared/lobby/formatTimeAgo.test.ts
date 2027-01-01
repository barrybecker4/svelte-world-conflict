import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatTimeAgo } from './formatTimeAgo';

const NOW = new Date('2026-12-31T12:00:00Z').getTime();

describe('formatTimeAgo', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(NOW);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it.each([
        [0, 'Just now'],
        [4, 'Just now'],
        [5, '10 seconds ago'],
        [15, '30 seconds ago'],
        [40, '1 minute ago'],
        [90, '1 minute ago'],
        [119, '1 minute ago'],
        [120, '2 minutes ago'],
        [59 * 60, '59 minutes ago'],
        [60 * 60, '1 hour ago'],
        [2 * 60 * 60 - 1, '1 hour ago'],
        [2 * 60 * 60, '2 hours ago']
    ])('formats %i seconds as "%s"', (secondsAgo, expected) => {
        expect(formatTimeAgo(NOW - secondsAgo * 1000)).toBe(expected);
    });
});
