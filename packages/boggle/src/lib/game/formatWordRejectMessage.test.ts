import { describe, expect, it } from 'vitest';
import { formatWordRejectMessage } from './formatWordRejectMessage.js';

describe('formatWordRejectMessage', () => {
    it('names the word for dictionary and board rejections', () => {
        expect(formatWordRejectMessage('xyzzy', 'Not in dictionary')).toBe(
            '"XYZZY" is not in the dictionary'
        );
        expect(formatWordRejectMessage('dog', 'Not on board')).toBe('"DOG" is not on the board');
    });

    it('names the word for already-submitted and short words', () => {
        expect(formatWordRejectMessage('cat', 'Already submitted')).toBe(
            '"CAT" was already submitted'
        );
        expect(formatWordRejectMessage('ab', 'Words must be at least 3 letters')).toBe(
            '"AB" must be at least 3 letters'
        );
    });

    it('falls back safely for unknown reasons', () => {
        expect(formatWordRejectMessage('shy', 'Game was modified by another request')).toBe(
            '"SHY": Game was modified by another request'
        );
        expect(formatWordRejectMessage('', 'Not on board')).toBe('Not on board');
    });
});
