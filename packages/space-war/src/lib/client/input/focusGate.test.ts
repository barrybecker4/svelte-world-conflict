import { describe, expect, it } from 'vitest';
import { isKeyboardInputBlocked } from './focusGate';

describe('isKeyboardInputBlocked', () => {
    it('blocks input when the window loses focus (e.g. clicking OBS Start Recording)', () => {
        expect(isKeyboardInputBlocked(false, false)).toBe(true);
    });

    it('blocks input when the document is hidden', () => {
        expect(isKeyboardInputBlocked(true, true)).toBe(true);
    });

    it('allows input when the game window is focused and visible', () => {
        expect(isKeyboardInputBlocked(true, false)).toBe(false);
    });
});
