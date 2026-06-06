import { describe, expect, it } from 'vitest';
import { SOUNDS } from './sounds';
import { soundForTheaterRoll } from './playTheaterRollSound';
import type { TheaterRollEntry } from '@dnd/game-core/types';

function entry(partial: Partial<TheaterRollEntry> & Pick<TheaterRollEntry, 'kind'>): TheaterRollEntry {
    return {
        id: 'r1',
        label: 'test',
        modifier: 0,
        total: 10,
        actorName: 'Test',
        ...partial
    };
}

describe('soundForTheaterRoll', () => {
    it('returns null for skipped rolls', () => {
        expect(soundForTheaterRoll(entry({ kind: 'damage', skipped: true }))).toBeNull();
    });

    it('maps d20 flair', () => {
        expect(soundForTheaterRoll(entry({ kind: 'attack', natural: 20, flair: 'crit' }))).toBe(
            SOUNDS.DICE_CRIT
        );
        expect(soundForTheaterRoll(entry({ kind: 'attack', natural: 1, flair: 'fumble' }))).toBe(
            SOUNDS.DICE_FUMBLE
        );
    });

    it('maps damage and d20 rolls', () => {
        expect(soundForTheaterRoll(entry({ kind: 'damage', total: 5, expression: '1d6' }))).toBe(
            SOUNDS.DICE_DAMAGE
        );
        expect(soundForTheaterRoll(entry({ kind: 'check', natural: 14 }))).toBe(SOUNDS.DICE_ROLL);
    });
});
