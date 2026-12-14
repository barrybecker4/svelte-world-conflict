import { describe, expect, it } from 'vitest';
import { generateRoomCode, isValidRoomCode, parseRoomCode } from './roomCode';

describe('roomCode re-export', () => {
    it('exposes framework room code helpers', () => {
        const code = generateRoomCode();
        expect(isValidRoomCode(code)).toBe(true);
        expect(parseRoomCode(code.toLowerCase())).toBe(code);
    });
});
