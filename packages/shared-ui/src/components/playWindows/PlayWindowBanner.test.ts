// @vitest-environment node
import { render } from 'svelte/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PlayWindowBanner from './PlayWindowBanner.svelte';

describe('PlayWindowBanner server render', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it.each([
        ['between windows', '2026-12-30T06:18:00Z'],
        ['during a window', '2026-12-30T20:05:00Z']
    ])('omits clock-dependent copy %s', (_label, now) => {
        vi.useFakeTimers({ now: new Date(now) });

        const { body } = render(PlayWindowBanner, { props: { schedule: { slots: ['12:00'] } } });

        expect(body).toContain('more people often join at set times each day');
        expect(body).not.toMatch(/\d{1,2}:\d{2}|join around|window is open/);
    });
});
