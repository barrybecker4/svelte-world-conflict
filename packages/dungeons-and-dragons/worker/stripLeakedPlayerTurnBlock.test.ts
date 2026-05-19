import { describe, expect, it } from 'vitest';
import { stripLeakedPlayerTurnBlock } from './stripLeakedPlayerTurnBlock';

describe('stripLeakedPlayerTurnBlock', () => {
    it('removes a leaked PLAYER TURN(S) block', () => {
        const narrative = 'The kobold falls.\n\nPLAYER TURN(S):\n[Withers / action] What do you do next?';
        expect(stripLeakedPlayerTurnBlock(narrative)).toBe('The kobold falls.');
    });

    it('removes trailing turn prompt lines', () => {
        const narrative =
            'The party advances.\n[Samantha (Halfling Rogue, slot 1) / action] What do you do next?';
        expect(stripLeakedPlayerTurnBlock(narrative)).toBe('The party advances.');
    });
});
