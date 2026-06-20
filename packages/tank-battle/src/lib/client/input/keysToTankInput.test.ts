import { describe, expect, it } from 'vitest';
import { describeTankInputChange, keysToTankInput } from '$lib/client/input/keysToTankInput';
import { NEUTRAL_TANK_INPUT } from '$lib/game/constants/tankInput';

describe('keysToTankInput', () => {
    it('maps arrow keys and WASD', () => {
        expect(keysToTankInput(new Set(['arrowleft']))).toMatchObject({ rotateLeft: true });
        expect(keysToTankInput(new Set(['a']))).toMatchObject({ rotateLeft: true });
        expect(keysToTankInput(new Set(['arrowright', 'd']))).toMatchObject({ rotateRight: true });
        expect(keysToTankInput(new Set(['arrowup', 'w']))).toMatchObject({ thrustForward: true });
        expect(keysToTankInput(new Set(['arrowdown', 's']))).toMatchObject({ thrustReverse: true });
    });

    it('maps space to fire', () => {
        expect(keysToTankInput(new Set([' ']))).toMatchObject({ fire: true });
    });

    it('returns neutral input for empty keys', () => {
        expect(keysToTankInput(new Set())).toEqual({
            rotateLeft: false,
            rotateRight: false,
            thrustForward: false,
            thrustReverse: false,
            fire: false
        });
    });
});

describe('describeTankInputChange', () => {
    it('returns no changes when inputs are identical', () => {
        expect(describeTankInputChange(NEUTRAL_TANK_INPUT, NEUTRAL_TANK_INPUT)).toEqual([]);
    });

    it('describes a single changed field', () => {
        const next = { ...NEUTRAL_TANK_INPUT, thrustForward: true };
        expect(describeTankInputChange(NEUTRAL_TANK_INPUT, next)).toEqual(['thrustForward: false -> true']);
    });

    it('describes multiple changed fields', () => {
        const next = { ...NEUTRAL_TANK_INPUT, thrustForward: true, rotateLeft: true };
        const changes = describeTankInputChange(NEUTRAL_TANK_INPUT, next);
        expect(changes).toContain('thrustForward: false -> true');
        expect(changes).toContain('rotateLeft: false -> true');
        expect(changes).toHaveLength(2);
    });
});
