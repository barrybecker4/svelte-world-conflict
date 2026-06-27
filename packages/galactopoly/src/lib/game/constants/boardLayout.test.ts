import { describe, expect, it } from 'vitest';
import {
    getNearestPositionForward,
    getNearestSpaceportPosition,
    getNearestUtilityPosition,
    SPACEPORT_PROPERTIES,
    UTILITY_PROPERTIES
} from './boardLayout';

describe('boardLayout nearest forward', () => {
    describe('getNearestUtilityPosition', () => {
        it('should use movement order, not physical position arithmetic', () => {
            // Random Events (2): Fusion Power (32) is 4 spaces ahead; Waste Disposal (28) is 20 ahead
            expect(getNearestUtilityPosition(2)).toBe(32);
        });

        it('should pick the next utility when standing on one', () => {
            expect(getNearestUtilityPosition(28)).toBe(32);
            expect(getNearestUtilityPosition(32)).toBe(28);
        });

        it('should wrap forward past Hyperwarp', () => {
            // Logical 39 (physical 19): Fusion Power is 13 spaces ahead
            expect(getNearestUtilityPosition(19)).toBe(32);
        });
    });

    describe('getNearestSpaceportPosition', () => {
        it('should use movement order from Random Events', () => {
            // Beta Spaceport (35) is 7 spaces ahead from position 2
            expect(getNearestSpaceportPosition(2)).toBe(35);
        });

        it('should advance to the next spaceport when standing on one', () => {
            expect(getNearestSpaceportPosition(5)).toBe(35);
        });
    });

    describe('getNearestPositionForward', () => {
        it('should return the closest target in clockwise movement order', () => {
            const targets = UTILITY_PROPERTIES.map(u => u.position);
            expect(getNearestPositionForward(10, targets)).toBe(32);
        });

        it('should treat standing on a target as requiring a full lap to the next one', () => {
            const targets = SPACEPORT_PROPERTIES.map(sp => sp.position);
            expect(getNearestPositionForward(35, targets)).toBe(25);
        });
    });
});
