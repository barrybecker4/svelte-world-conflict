import { describe, expect, it } from 'vitest';
import { rangeVerdictText } from './rangeVerdictText';

const minion = { slotIndex: 1, name: 'Minion' };

describe('rangeVerdictText', () => {
    it("says 'your' on the viewer's own card", () => {
        expect(rangeVerdictText(true, minion, 1)).toBe('Answer hits your range');
        expect(rangeVerdictText(false, minion, 1)).toBe('Answer misses your range');
    });

    it("names the player on another player's card", () => {
        expect(rangeVerdictText(true, minion, 0)).toBe("Answer hits Minion's range");
        expect(rangeVerdictText(false, minion, 0)).toBe("Answer misses Minion's range");
    });

    it('treats slot 0 as a real viewer slot', () => {
        const host = { slotIndex: 0, name: 'Strategizer' };
        expect(rangeVerdictText(true, host, 0)).toBe('Answer hits your range');
        expect(rangeVerdictText(true, minion, 0)).toBe("Answer hits Minion's range");
    });

    it("never says 'your' to a viewer without a seat", () => {
        expect(rangeVerdictText(false, minion, null)).toBe("Answer misses Minion's range");
    });
});
