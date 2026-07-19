import { describe, expect, it } from 'vitest';
import { ARRIVAL_PROCESS_BUFFER_MS, getNextArmadaArrivalDelayMs } from './armadaArrivalScheduler';

describe('getNextArmadaArrivalDelayMs', () => {
    it('returns null when there are no armadas', () => {
        expect(getNextArmadaArrivalDelayMs([])).toBeNull();
    });

    it('schedules near the soonest arrivalTime plus buffer', () => {
        const now = 1_000_000;
        const delay = getNextArmadaArrivalDelayMs(
            [
                { arrivalTime: now + 300 },
                { arrivalTime: now + 900 }
            ],
            now
        );
        expect(delay).toBe(300 + ARRIVAL_PROCESS_BUFFER_MS);
    });

    it('returns 0 when an armada is already overdue', () => {
        const now = 1_000_000;
        const delay = getNextArmadaArrivalDelayMs([{ arrivalTime: now - 500 }], now);
        expect(delay).toBe(0);
    });

    it('reschedules based on a newer sooner arrival', () => {
        const now = 1_000_000;
        const first = getNextArmadaArrivalDelayMs([{ arrivalTime: now + 800 }], now);
        const second = getNextArmadaArrivalDelayMs(
            [
                { arrivalTime: now + 800 },
                { arrivalTime: now + 200 }
            ],
            now
        );
        expect(first).toBe(800 + ARRIVAL_PROCESS_BUFFER_MS);
        expect(second).toBe(200 + ARRIVAL_PROCESS_BUFFER_MS);
        expect(second).toBeLessThan(first!);
    });
});
