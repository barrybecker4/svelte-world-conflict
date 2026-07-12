import { describe, expect, it } from 'vitest';
import { playKeyAction, shouldPreventPlayKeyDefault } from './playKeyboard';

describe('playKeyAction', () => {
    it('does nothing while typing in the word input', () => {
        expect(
            playKeyAction('Enter', { isTextInputFocused: true, hasDraft: true, hasPath: true })
        ).toBe('none');
        expect(
            playKeyAction('Backspace', { isTextInputFocused: true, hasDraft: true, hasPath: true })
        ).toBe('none');
    });

    it('submits on Enter when there is a draft (e.g. after tapping letters)', () => {
        expect(
            playKeyAction('Enter', { isTextInputFocused: false, hasDraft: true, hasPath: true })
        ).toBe('submit');
    });

    it('does not submit on Enter with an empty draft', () => {
        expect(
            playKeyAction('Enter', { isTextInputFocused: false, hasDraft: false, hasPath: false })
        ).toBe('none');
    });

    it('pops the last path letter on Backspace or Delete', () => {
        expect(
            playKeyAction('Backspace', {
                isTextInputFocused: false,
                hasDraft: true,
                hasPath: true
            })
        ).toBe('popLetter');
        expect(
            playKeyAction('Delete', { isTextInputFocused: false, hasDraft: true, hasPath: true })
        ).toBe('popLetter');
    });

    it('does not pop when the path is empty', () => {
        expect(
            playKeyAction('Backspace', {
                isTextInputFocused: false,
                hasDraft: false,
                hasPath: false
            })
        ).toBe('none');
    });
});

describe('shouldPreventPlayKeyDefault', () => {
    it('prevents Enter outside the text input so focused cells are not re-activated', () => {
        expect(
            shouldPreventPlayKeyDefault('Enter', { isTextInputFocused: false, hasPath: true })
        ).toBe(true);
        expect(
            shouldPreventPlayKeyDefault('Enter', { isTextInputFocused: false, hasPath: false })
        ).toBe(true);
    });

    it('does not prevent Enter while typing', () => {
        expect(
            shouldPreventPlayKeyDefault('Enter', { isTextInputFocused: true, hasPath: true })
        ).toBe(false);
    });

    it('prevents Backspace/Delete only when a path can be popped', () => {
        expect(
            shouldPreventPlayKeyDefault('Backspace', {
                isTextInputFocused: false,
                hasPath: true
            })
        ).toBe(true);
        expect(
            shouldPreventPlayKeyDefault('Backspace', {
                isTextInputFocused: false,
                hasPath: false
            })
        ).toBe(false);
    });
});
