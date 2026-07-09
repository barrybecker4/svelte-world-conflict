import { describe, expect, it } from 'vitest';
import {
    autoDealIfNoMatch,
    beginMatchwiseGame,
    claimMatch,
    createFullDeck,
    encodeCardId,
    findAllMatches,
    findFirstMatch,
    isGameOver,
    isMatch,
    isPracticeGame
} from './logic';
import { createNewGameRecord } from './initialState';
import { PLAYER_COLORS } from './constants';
import type { MatchwiseCard } from './types';

describe('createFullDeck', () => {
    it('creates 81 unique cards', () => {
        const deck = createFullDeck();
        expect(deck).toHaveLength(81);
        expect(new Set(deck.map(c => c.id)).size).toBe(81);
    });
});

describe('isMatch', () => {
    const card = (count: 0 | 1 | 2, glyph: 0 | 1 | 2, hue: 0 | 1 | 2, fill: 0 | 1 | 2): MatchwiseCard => ({
        id: encodeCardId(count, glyph, hue, fill),
        count,
        glyph,
        hue,
        fill
    });

    it('accepts all-same attributes', () => {
        expect(isMatch([card(0, 0, 0, 0), card(0, 1, 1, 1), card(0, 2, 2, 2)])).toBe(true);
    });

    it('accepts all-different attributes', () => {
        expect(isMatch([card(0, 0, 0, 0), card(1, 1, 1, 1), card(2, 2, 2, 2)])).toBe(true);
    });

    it('rejects mixed attribute', () => {
        expect(isMatch([card(0, 0, 0, 0), card(1, 0, 0, 0), card(0, 0, 0, 0)])).toBe(false);
    });
});

describe('findAllMatches', () => {
    it('finds every valid triad on the board', () => {
        const game = createNewGameRecord('matchwise-test', 'Host', 1, PLAYER_COLORS);
        beginMatchwiseGame(game);
        const matches = findAllMatches(game.matchwise);
        expect(matches.length).toBeGreaterThan(0);
        for (const ids of matches) {
            const cards = ids.map(id => game.matchwise.cardsById[id]!) as [MatchwiseCard, MatchwiseCard, MatchwiseCard];
            expect(isMatch(cards)).toBe(true);
        }
        expect(findFirstMatch(game.matchwise)).toEqual(matches[0] ?? null);
    });
});

describe('claimMatch', () => {
    function activeGame(maxPlayers = 2) {
        const game = createNewGameRecord('matchwise-test', 'Host', maxPlayers, PLAYER_COLORS);
        if (maxPlayers > 1) {
            game.players[1] = { ...game.players[1]!, name: 'Guest' };
        }
        beginMatchwiseGame(game);
        game.status = 'ACTIVE';
        return game;
    }

    it('awards a point for a valid triad', () => {
        const game = activeGame();
        const match = findFirstMatch(game.matchwise);
        expect(match).not.toBeNull();
        const result = claimMatch(game, 0, match!);
        expect(result.ok).toBe(true);
        expect(game.matchwise.scores['0']).toBe(1);
    });

    it('penalizes wrong claims when score is above zero', () => {
        const game = activeGame();
        const match = findFirstMatch(game.matchwise)!;
        claimMatch(game, 0, match);
        const visible = game.matchwise.visibleCardIds;
        const wrong = visible.slice(0, 3);
        const result = claimMatch(game, 0, wrong);
        expect(result.ok).toBe(false);
        expect(result.pointsDelta).toBe(-1);
        expect(game.matchwise.scores['0']).toBe(0);
    });

    it('does not penalize below zero', () => {
        const game = activeGame();
        const visible = game.matchwise.visibleCardIds;
        const result = claimMatch(game, 0, visible.slice(0, 3));
        expect(result.ok).toBe(false);
        expect(game.matchwise.scores['0']).toBe(0);
    });

    it('returns already taken without penalty when cards left the board', () => {
        const game = activeGame();
        const match = findFirstMatch(game.matchwise)!;
        claimMatch(game, 0, match);
        const result = claimMatch(game, 1, match);
        expect(result.ok).toBe(false);
        expect(result.reason).toBe('Already taken');
        expect(result.pointsDelta).toBe(0);
    });
});

describe('autoDealIfNoMatch', () => {
    it('does not exceed max visible cards', () => {
        const game = createNewGameRecord('matchwise-test', 'Solo', 1, PLAYER_COLORS);
        beginMatchwiseGame(game);
        game.matchwise.visibleCardIds = [];
        game.matchwise.deckCardIds = createFullDeck().map(c => c.id);
        autoDealIfNoMatch(game.matchwise);
        expect(game.matchwise.visibleCardIds.length).toBeLessThanOrEqual(20);
    });
});

describe('isPracticeGame', () => {
    it('is true for solo lobby', () => {
        const game = createNewGameRecord('matchwise-solo', 'Solo', 1, PLAYER_COLORS);
        expect(isPracticeGame(game)).toBe(true);
    });
});

describe('isGameOver', () => {
    it('is true when deck empty and no matches', () => {
        const game = createNewGameRecord('matchwise-test', 'Host', 1, PLAYER_COLORS);
        beginMatchwiseGame(game);
        game.matchwise.deckCardIds = [];
        while (findFirstMatch(game.matchwise)) {
            const m = findFirstMatch(game.matchwise)!;
            game.matchwise.visibleCardIds = game.matchwise.visibleCardIds.filter(id => !m.includes(id));
        }
        autoDealIfNoMatch(game.matchwise);
        expect(isGameOver(game.matchwise)).toBe(true);
    });
});
