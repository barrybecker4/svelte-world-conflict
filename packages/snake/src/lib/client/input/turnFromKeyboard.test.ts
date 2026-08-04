import { describe, expect, it } from 'vitest';
import { shouldPreventGameKey, turnDirectionFromKeyboardEvent } from './turnFromKeyboard';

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

describe('shouldPreventGameKey', () => {
    it('blocks arrows and WASD so the page does not scroll', () => {
        expect(shouldPreventGameKey({ code: 'ArrowUp', key: 'ArrowUp' })).toBe(true);
        expect(shouldPreventGameKey({ code: 'KeyW', key: 'w' })).toBe(true);
        expect(shouldPreventGameKey({ code: 'KeyS', key: 's' })).toBe(true);
        expect(shouldPreventGameKey({ code: 'ArrowLeft', key: 'ArrowLeft' })).toBe(true);
    });

    it('ignores unrelated keys', () => {
        expect(shouldPreventGameKey({ code: 'Space', key: ' ' })).toBe(false);
        expect(shouldPreventGameKey({ code: 'KeyE', key: 'e' })).toBe(false);
    });
});
