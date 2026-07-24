import { describe, expect, it } from 'vitest';
import { turnDirectionFromKeyboardEvent } from './turnFromKeyboard';

describe('turnDirectionFromKeyboardEvent', () => {
    it('maps arrow keys and WASD the same for left/right', () => {
        expect(turnDirectionFromKeyboardEvent({ code: 'ArrowLeft', key: 'ArrowLeft' })).toBe(-1);
        expect(turnDirectionFromKeyboardEvent({ code: 'KeyA', key: 'a' })).toBe(-1);
        expect(turnDirectionFromKeyboardEvent({ code: 'ArrowRight', key: 'ArrowRight' })).toBe(1);
        expect(turnDirectionFromKeyboardEvent({ code: 'KeyD', key: 'd' })).toBe(1);
    });

    it('accepts legacy Left/Right key names', () => {
        expect(turnDirectionFromKeyboardEvent({ code: '', key: 'Left' })).toBe(-1);
        expect(turnDirectionFromKeyboardEvent({ code: '', key: 'Right' })).toBe(1);
    });

    it('ignores up/down / W/S for turning', () => {
        expect(turnDirectionFromKeyboardEvent({ code: 'ArrowUp', key: 'ArrowUp' })).toBeNull();
        expect(turnDirectionFromKeyboardEvent({ code: 'KeyW', key: 'w' })).toBeNull();
        expect(turnDirectionFromKeyboardEvent({ code: 'KeyS', key: 's' })).toBeNull();
    });
});
