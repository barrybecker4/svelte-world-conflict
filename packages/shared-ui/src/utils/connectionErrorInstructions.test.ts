import { describe, expect, it } from 'vitest';
import { DEFAULT_WEBSOCKET_DEV_INSTRUCTIONS, resolveConnectionErrorInstructions } from './connectionErrorInstructions';

describe('resolveConnectionErrorInstructions', () => {
    it('uses explicit instructions including empty string', () => {
        expect(resolveConnectionErrorInstructions('Custom hint', true)).toBe('Custom hint');
        expect(resolveConnectionErrorInstructions('Custom hint', false)).toBe('Custom hint');
        expect(resolveConnectionErrorInstructions('', true)).toBe('');
        expect(resolveConnectionErrorInstructions('', false)).toBe('');
    });

    it('injects default npm hints only when omitted on a local host', () => {
        expect(resolveConnectionErrorInstructions(undefined, true)).toBe(DEFAULT_WEBSOCKET_DEV_INSTRUCTIONS);
        expect(resolveConnectionErrorInstructions(undefined, false)).toBe('');
        expect(resolveConnectionErrorInstructions(undefined, false)).not.toMatch(/npm /);
    });
});
