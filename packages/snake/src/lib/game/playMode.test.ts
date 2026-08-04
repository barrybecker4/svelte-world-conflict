import { describe, expect, it } from 'vitest';
import { resolvePlayMode } from './playMode';

describe('resolvePlayMode', () => {
    it('is local for a single human', () => {
        expect(resolvePlayMode([{ isAI: false }])).toBe('local');
    });

    it('is local for one human plus AI', () => {
        expect(resolvePlayMode([{ isAI: false }, { isAI: true }, { isAI: true }])).toBe('local');
    });

    it('is room for two or more humans', () => {
        expect(resolvePlayMode([{ isAI: false }, { isAI: false }])).toBe('room');
        expect(resolvePlayMode([{ isAI: false }, { isAI: true }, { isAI: false }])).toBe('room');
    });
});
