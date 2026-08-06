import { describe, expect, it } from 'vitest';
import { resolveTickRoomPlayMode } from './playMode';

describe('resolveTickRoomPlayMode', () => {
    it('is local for a single human', () => {
        expect(resolveTickRoomPlayMode([{ isAI: false }])).toBe('local');
    });

    it('is local for one human plus AI', () => {
        expect(resolveTickRoomPlayMode([{ isAI: false }, { isAI: true }, { isAI: true }])).toBe(
            'local'
        );
    });

    it('is room for two or more humans', () => {
        expect(resolveTickRoomPlayMode([{ isAI: false }, { isAI: false }])).toBe('room');
        expect(resolveTickRoomPlayMode([{ isAI: false }, { isAI: true }, { isAI: false }])).toBe(
            'room'
        );
    });
});
