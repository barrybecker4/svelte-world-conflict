import { describe, expect, it } from 'vitest';
import { GALACTIC_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import {
    ARRIVAL_PROCESS_BUFFER_MS,
    getArmadaProcessableAt,
    getNextArmadaArrivalDelayMs
} from './armadaArrivalScheduler';

describe('getArmadaProcessableAt', () => {
    it('uses arrivalTime when travel already exceeds the minimum', () => {
        const departureTime = 1_000_000;
        const arrivalTime = departureTime + 5_000;
        expect(getArmadaProcessableAt({ departureTime, arrivalTime })).toBe(arrivalTime);
    });

    it('extends short flights to departure + MIN_ARMADA_TRAVEL_TIME_MS', () => {
        const departureTime = 1_000_000;
        const arrivalTime = departureTime + 200;
        expect(getArmadaProcessableAt({ departureTime, arrivalTime })).toBe(
            departureTime + GALACTIC_CONSTANTS.MIN_ARMADA_TRAVEL_TIME_MS
        );
    });
});

describe('getNextArmadaArrivalDelayMs', () => {
    it('returns null when there are no armadas', () => {
        expect(getNextArmadaArrivalDelayMs([])).toBeNull();
    });

    it('schedules near the soonest processable time plus buffer', () => {
        const now = 1_000_000;
        const delay = getNextArmadaArrivalDelayMs(
            [
                { departureTime: now, arrivalTime: now + 300 },
                { departureTime: now, arrivalTime: now + 900 }
            ],
            now
        );
        // 300ms travel → processable at departure+400
        expect(delay).toBe(GALACTIC_CONSTANTS.MIN_ARMADA_TRAVEL_TIME_MS + ARRIVAL_PROCESS_BUFFER_MS);
    });

    it('uses arrivalTime when it is later than the min-travel floor', () => {
        const now = 1_000_000;
        const delay = getNextArmadaArrivalDelayMs(
            [{ departureTime: now, arrivalTime: now + 900 }],
            now
        );
        expect(delay).toBe(900 + ARRIVAL_PROCESS_BUFFER_MS);
    });

    it('returns 0 when an armada is already overdue for processing', () => {
        const now = 1_000_000;
        const delay = getNextArmadaArrivalDelayMs(
            [
                {
                    departureTime: now - 5_000,
                    arrivalTime: now - 500
                }
            ],
            now
        );
        expect(delay).toBe(0);
    });

    it('does not wake before GameLoop min-travel allows resolution (short flight stuck fix)', () => {
        const now = 1_000_000;
        // Visual arrival at +200, but GameLoop refuses until +400
        const delay = getNextArmadaArrivalDelayMs(
            [{ departureTime: now, arrivalTime: now + 200 }],
            now
        );
        expect(delay).toBe(GALACTIC_CONSTANTS.MIN_ARMADA_TRAVEL_TIME_MS + ARRIVAL_PROCESS_BUFFER_MS);
        // Old buggy schedule would have been 200+50=250
        expect(delay).toBeGreaterThan(200 + ARRIVAL_PROCESS_BUFFER_MS);
    });

    it('reschedules based on a newer sooner processable arrival', () => {
        const now = 1_000_000;
        const first = getNextArmadaArrivalDelayMs(
            [{ departureTime: now, arrivalTime: now + 800 }],
            now
        );
        const second = getNextArmadaArrivalDelayMs(
            [
                { departureTime: now, arrivalTime: now + 800 },
                { departureTime: now, arrivalTime: now + 200 }
            ],
            now
        );
        expect(first).toBe(800 + ARRIVAL_PROCESS_BUFFER_MS);
        expect(second).toBe(GALACTIC_CONSTANTS.MIN_ARMADA_TRAVEL_TIME_MS + ARRIVAL_PROCESS_BUFFER_MS);
        expect(second).toBeLessThan(first!);
    });
});
