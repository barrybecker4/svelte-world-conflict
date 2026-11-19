import { describe, expect, it } from 'vitest';
import { playerCanCommand } from '#lib/game/ui/matchCommand.js';

describe('playerCanCommand', () => {
    it('allows commanding only while playing with a live local seat', () => {
        expect(playerCanCommand('playing', 0, false, false)).toBe(true);
        expect(playerCanCommand('playing', 2, false, false)).toBe(true);
    });

    it('rejects countdown, finished, missing seat, resign, and spectating', () => {
        expect(playerCanCommand('countdown', 0, false, false)).toBe(false);
        expect(playerCanCommand('finished', 0, false, false)).toBe(false);
        expect(playerCanCommand('playing', null, false, false)).toBe(false);
        expect(playerCanCommand('playing', 0, true, false)).toBe(false);
        expect(playerCanCommand('playing', 0, false, true)).toBe(false);
    });
});
