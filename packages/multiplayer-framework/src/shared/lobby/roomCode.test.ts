import { describe, expect, it } from 'vitest';
import {
    ROOM_CODE_ALPHABET,
    ROOM_CODE_LENGTH,
    generateRoomCode,
    isValidRoomCode,
    normalizeRoomCode,
    parseRoomCode
} from './roomCode';

describe('roomCode', () => {
    it('generates codes of the expected length using the safe alphabet', () => {
        for (let i = 0; i < 30; i++) {
            const code = generateRoomCode();
            expect(code).toHaveLength(ROOM_CODE_LENGTH);
            expect([...code].every(ch => ROOM_CODE_ALPHABET.includes(ch))).toBe(true);
            expect(isValidRoomCode(code)).toBe(true);
        }
    });

    it('rejects look-alike characters and wrong lengths', () => {
        expect(isValidRoomCode('ABCD')).toBe(true);
        expect(isValidRoomCode('ABCI')).toBe(false);
        expect(isValidRoomCode('ABCO')).toBe(false);
        expect(isValidRoomCode('ABC0')).toBe(false);
        expect(isValidRoomCode('ABC1')).toBe(false);
        expect(isValidRoomCode('ABC')).toBe(false);
        expect(isValidRoomCode('ABCDE')).toBe(false);
    });

    it('keeps the input-formatting helper separate from parsing', () => {
        expect(normalizeRoomCode(' ab-cd ')).toBe('ABCD');
        expect(normalizeRoomCode('a1b0ci')).toBe('ABC');
        expect(parseRoomCode(' \twxYz\n')).toBe('WXYZ');
    });

    it.each(['ab', 'ABCDE', 'ab-cd', 'ab cd', 'a1b0cd', 'ABCD-1234', 'https://example.com/join/ABCD'])(
        'rejects the entire invalid input %s',
        input => expect(parseRoomCode(input)).toBeNull()
    );
});
