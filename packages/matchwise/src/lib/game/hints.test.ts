import { describe, expect, it } from 'vitest';
import { beginMatchwiseGame, encodeCardId, findAllMatches, isMatch } from './logic';
import { createNewGameRecord } from './initialState';
import { PLAYER_COLORS } from './constants';
import {
    pickCoachingTriad,
    pickNudgeCardId,
    projectPartialTriad,
    projectPartialTriadCards
} from './hints';
import type { MatchwiseCard } from './types';

const card = (count: 0 | 1 | 2, glyph: 0 | 1 | 2, hue: 0 | 1 | 2, fill: 0 | 1 | 2): MatchwiseCard => ({
    id: encodeCardId(count, glyph, hue, fill),
    count,
    glyph,
    hue,
    fill
});

describe('projectPartialTriad', () => {
    it('shows two lowest ids and hides the highest', () => {
        expect(projectPartialTriad(['c', 'a', 'b'])).toEqual(['a', 'b', null]);
    });
});

describe('projectPartialTriadCards', () => {
    it('orders by card id', () => {
        const a = card(0, 0, 0, 0);
        const b = card(0, 0, 0, 1);
        const c = card(0, 0, 0, 2);
        const projected = projectPartialTriadCards([c, a, b]);
        expect(projected[0]?.id).toBe(a.id);
        expect(projected[1]?.id).toBe(b.id);
        expect(projected[2]).toBeNull();
    });
});

describe('pickCoachingTriad / pickNudgeCardId', () => {
    it('prefers max overlap with the selected cards', () => {
        const game = createNewGameRecord('matchwise-hints', 'Host', 1, PLAYER_COLORS);
        beginMatchwiseGame(game);
        const matches = findAllMatches(game.matchwise);
        expect(matches.length).toBeGreaterThan(0);
        const target = matches[0]!;
        const selected = [target[0]!, target[1]!, 'zzzz'];
        const picked = pickCoachingTriad(game.matchwise, selected);
        expect(picked).toEqual(target);
        for (const ids of matches) {
            const cards = ids.map(id => game.matchwise.cardsById[id]!) as [
                MatchwiseCard,
                MatchwiseCard,
                MatchwiseCard
            ];
            expect(isMatch(cards)).toBe(true);
        }
    });

    it('returns a stable nudge card from the first match', () => {
        const game = createNewGameRecord('matchwise-nudge', 'Host', 1, PLAYER_COLORS);
        beginMatchwiseGame(game);
        const nudge = pickNudgeCardId(game.matchwise);
        const first = findAllMatches(game.matchwise)[0];
        expect(nudge).toBe([...first!].sort()[0]);
    });
});
