import { describe, expect, it } from 'vitest';
import { keysToTankInput } from '$lib/client/input/keysToTankInput';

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
