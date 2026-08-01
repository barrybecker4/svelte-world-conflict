import { describe, expect, it } from 'vitest';
import {
    autoDealIfNoMatch,
    beginMatchwiseGame,
    claimMatch,
    countVisibleCards,
    createFullDeck,
    describeInvalidMatch,
    encodeCardId,
    expireTimedGameIfNeeded,
    findAllMatches,
    findFirstMatch,
    getOccupiedSlotIndices,
    isGameOver,
    isMatch,
    isPracticeGame
} from './logic';
import { createNewGameRecord } from './initialState';
import { CARDS_PER_REFILL, INITIAL_VISIBLE_CARDS, PLAYER_COLORS, RECENT_CLAIMS_CAP } from './constants';
import type { MatchwiseCard, MatchwiseGameState } from './types';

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

describe('describeInvalidMatch', () => {
    const card = (count: 0 | 1 | 2, glyph: 0 | 1 | 2, hue: 0 | 1 | 2, fill: 0 | 1 | 2): MatchwiseCard => ({
        id: encodeCardId(count, glyph, hue, fill),
        count,
        glyph,
        hue,
        fill
    });

    it('returns null for a valid triad', () => {
        expect(describeInvalidMatch([card(0, 0, 0, 0), card(0, 1, 1, 1), card(0, 2, 2, 2)])).toBeNull();
    });

    it('describes a single mixed trait', () => {
        expect(describeInvalidMatch([card(0, 0, 0, 0), card(1, 0, 0, 0), card(0, 0, 0, 0)])).toBe(
            'Count is mixed (1, 2, 1). Each trait must be all alike or all different.'
        );
    });

    it('describes multiple mixed traits', () => {
        expect(describeInvalidMatch([card(0, 0, 0, 0), card(1, 1, 0, 1), card(0, 2, 1, 2)])).toBe(
            'Count is mixed (1, 2, 1); Color is mixed (green, green, pink). Each trait must be all alike or all different.'
        );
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

    /** First three visible cards can be a valid triad after shuffle — search for a known-invalid one. */
    function findInvalidTriad(state: MatchwiseGameState): [string, string, string] {
        const visible = state.visibleCardIds.filter((id): id is string => id !== null);
        for (let i = 0; i < visible.length; i++) {
            for (let j = i + 1; j < visible.length; j++) {
                for (let k = j + 1; k < visible.length; k++) {
                    const triad: [string, string, string] = [visible[i]!, visible[j]!, visible[k]!];
                    const cards = triad.map(id => state.cardsById[id]!) as [
                        MatchwiseCard,
                        MatchwiseCard,
                        MatchwiseCard
                    ];
                    if (!isMatch(cards)) return triad;
                }
            }
        }
        throw new Error('expected an invalid triad among visible cards');
    }

    /** Prefer a base-sized board so collapse/auto-deal extras do not shift slot indices. */
    function activeBaseBoardGame(maxPlayers = 2) {
        for (let attempt = 0; attempt < 80; attempt++) {
            const game = activeGame(maxPlayers);
            if (
                game.matchwise.visibleCardIds.length === INITIAL_VISIBLE_CARDS &&
                findFirstMatch(game.matchwise)
            ) {
                return game;
            }
        }
        throw new Error('expected a base-sized board with a match');
    }

    it('awards a point for a valid triad', () => {
        const game = activeGame();
        const match = findFirstMatch(game.matchwise);
        expect(match).not.toBeNull();
        const result = claimMatch(game, 0, match!);
        expect(result.ok).toBe(true);
        expect(game.matchwise.scores['0']).toBe(1);
        expect(game.matchwise.lastClaim?.valid).toBe(true);
        expect(game.matchwise.recentClaims).toHaveLength(1);
        expect(game.matchwise.recentClaims[0]).toEqual(game.matchwise.lastClaim);
        expect(game.matchwise.foundMatchesBySlot['0']).toHaveLength(1);
        expect(game.matchwise.validClaimsBySlot['0']).toBe(1);
        expect(game.matchwise.invalidClaimsBySlot['0']).toBe(0);
    });

    it('preserves non-claimed slot positions after a valid claim', () => {
        const game = activeBaseBoardGame();
        const slotsBefore = [...game.matchwise.visibleCardIds];
        const match = findFirstMatch(game.matchwise)!;

        claimMatch(game, 0, match);

        const nonClaimedBefore = slotsBefore
            .map((id, i) => (id !== null && !match.includes(id) ? { id, i } : null))
            .filter((x): x is { id: string; i: number } => x !== null);
        for (const { id, i } of nonClaimedBefore) {
            expect(game.matchwise.visibleCardIds[i]).toBe(id);
        }
    });

    it('deals replacements into vacated slots', () => {
        const game = activeBaseBoardGame();
        const slotsBefore = [...game.matchwise.visibleCardIds];
        const match = findFirstMatch(game.matchwise)!;
        const vacatedIndices = match.map(id => slotsBefore.indexOf(id));

        claimMatch(game, 0, match);

        for (const idx of vacatedIndices) {
            const id = game.matchwise.visibleCardIds[idx];
            expect(id).not.toBeNull();
            expect(match.includes(id!)).toBe(false);
        }
    });

    it('keeps deal invariants after a claim on an expanded board', () => {
        const game = activeGame();
        const state = game.matchwise;

        // autoDealIfNoMatch may already expand past 12 when the opening deal has no match
        if (state.visibleCardIds.length <= INITIAL_VISIBLE_CARDS) {
            const base = state.visibleCardIds.filter((id): id is string => id !== null);
            const extras = state.deckCardIds.splice(0, CARDS_PER_REFILL);
            expect(extras).toHaveLength(CARDS_PER_REFILL);
            state.visibleCardIds = [...base, ...extras];
        }
        expect(state.visibleCardIds.length).toBeGreaterThan(INITIAL_VISIBLE_CARDS);

        const match = findFirstMatch(state);
        expect(match).not.toBeNull();
        const claimed = new Set(match!);
        claimMatch(game, 0, match!);

        expect(game.matchwise.scores['0']).toBe(1);
        for (const id of claimed) {
            expect(state.visibleCardIds.includes(id)).toBe(false);
        }

        // Collapse may return to 12; if that leaves no match, autoDeal expands again.
        // Either way: if cards remain in the deck, a match must exist on the board.
        if (!isGameOver(state) && state.deckCardIds.length > 0) {
            expect(findFirstMatch(state)).not.toBeNull();
        }
        if (state.visibleCardIds.length > INITIAL_VISIBLE_CARDS) {
            expect(findFirstMatch(state)).not.toBeNull();
        }
    });

    it('records lastClaim on invalid match', () => {
        const game = activeGame();
        const wrong = findInvalidTriad(game.matchwise);
        const result = claimMatch(game, 0, wrong);
        expect(result.ok).toBe(false);
        expect(game.matchwise.lastClaim?.valid).toBe(false);
        expect(game.matchwise.lastClaim?.cardIds).toEqual(wrong);
        expect(game.matchwise.recentClaims).toHaveLength(1);
        expect(game.matchwise.recentClaims[0]?.valid).toBe(false);
        expect(game.matchwise.invalidClaimsBySlot['0']).toBe(1);
        expect(game.matchwise.validClaimsBySlot['0']).toBe(0);
    });

    it('caps recentClaims and keeps lastClaim as the latest', () => {
        const game = activeGame();
        for (let i = 0; i < RECENT_CLAIMS_CAP + 3; i++) {
            claimMatch(game, 0, findInvalidTriad(game.matchwise));
        }
        expect(game.matchwise.recentClaims).toHaveLength(RECENT_CLAIMS_CAP);
        expect(game.matchwise.lastClaim?.seq).toBe(game.matchwise.claimSeq);
        expect(game.matchwise.recentClaims.at(-1)?.seq).toBe(game.matchwise.claimSeq);
        expect(game.matchwise.recentClaims[0]?.seq).toBe(
            game.matchwise.claimSeq - RECENT_CLAIMS_CAP + 1
        );
    });

    it('penalizes wrong claims when score is above zero', () => {
        const game = activeGame();
        const match = findFirstMatch(game.matchwise)!;
        claimMatch(game, 0, match);
        const wrong = findInvalidTriad(game.matchwise);
        const result = claimMatch(game, 0, wrong);
        expect(result.ok).toBe(false);
        expect(result.pointsDelta).toBe(-1);
        expect(game.matchwise.scores['0']).toBe(0);
    });

    it('does not penalize below zero', () => {
        const game = activeGame();
        const result = claimMatch(game, 0, findInvalidTriad(game.matchwise));
        expect(result.ok).toBe(false);
        expect(game.matchwise.scores['0']).toBe(0);
        expect(game.matchwise.invalidClaimsBySlot['0']).toBe(1);
    });

    it('counts invalid claims even when score stays at zero', () => {
        const game = activeGame();
        claimMatch(game, 0, findInvalidTriad(game.matchwise));
        claimMatch(game, 0, findInvalidTriad(game.matchwise));
        expect(game.matchwise.scores['0']).toBe(0);
        expect(game.matchwise.invalidClaimsBySlot['0']).toBe(2);
    });

    it('returns already taken without penalty or lastClaim when cards left the board', () => {
        const game = activeGame();
        const match = findFirstMatch(game.matchwise)!;
        claimMatch(game, 0, match);
        const seqBefore = game.matchwise.claimSeq;
        const result = claimMatch(game, 1, match);
        expect(result.ok).toBe(false);
        expect(result.reason).toBe('Already taken');
        expect(result.pointsDelta).toBe(0);
        expect(game.matchwise.claimSeq).toBe(seqBefore);
    });

    it('does not add invalid claims to found match history', () => {
        const game = activeGame();
        claimMatch(game, 0, findInvalidTriad(game.matchwise));
        expect(game.matchwise.foundMatchesBySlot['0'] ?? []).toHaveLength(0);
    });
});

describe('autoDealIfNoMatch', () => {
    it('does not exceed max visible cards', () => {
        const game = createNewGameRecord('matchwise-test', 'Solo', 1, PLAYER_COLORS);
        beginMatchwiseGame(game);
        game.matchwise.visibleCardIds = [];
        game.matchwise.deckCardIds = createFullDeck().map(c => c.id);
        autoDealIfNoMatch(game.matchwise);
        expect(countVisibleCards(game.matchwise)).toBeLessThanOrEqual(20);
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
            for (let i = 0; i < game.matchwise.visibleCardIds.length; i++) {
                const id = game.matchwise.visibleCardIds[i];
                if (id !== null && m.includes(id)) {
                    game.matchwise.visibleCardIds[i] = null;
                }
            }
        }
        autoDealIfNoMatch(game.matchwise);
        expect(isGameOver(game.matchwise)).toBe(true);
    });
});

describe('getOccupiedSlotIndices', () => {
    it('returns indices of non-null slots', () => {
        const game = createNewGameRecord('matchwise-test', 'Host', 1, PLAYER_COLORS);
        beginMatchwiseGame(game);
        game.matchwise.visibleCardIds = ['a', null, 'b', 'c', null];
        expect(getOccupiedSlotIndices(game.matchwise)).toEqual([0, 2, 3]);
    });
});

describe('end conditions', () => {
    it('sets endsAt for timed games on begin', () => {
        const game = createNewGameRecord('timed', 'Host', 1, PLAYER_COLORS, {
            endCondition: 'timed',
            timedSeconds: 180
        });
        const now = 1_000_000;
        beginMatchwiseGame(game, now);
        expect(game.matchwise.endsAt).toBe(now + 180_000);
        expect(game.matchwise.targetMatches).toBeNull();
    });

    it('sets targetMatches for first-to-N games on begin', () => {
        const game = createNewGameRecord('first', 'Host', 1, PLAYER_COLORS, {
            endCondition: 'firstToN',
            firstToN: 3
        });
        beginMatchwiseGame(game);
        expect(game.matchwise.targetMatches).toBe(3);
        expect(game.matchwise.endsAt).toBeNull();
    });

    it('completes first-to-N when a player reaches the target', () => {
        const game = createNewGameRecord('first', 'Host', 2, PLAYER_COLORS, {
            endCondition: 'firstToN',
            firstToN: 3
        });
        game.players[1] = { ...game.players[1]!, name: 'Guest' };
        beginMatchwiseGame(game);
        game.status = 'ACTIVE';
        // Use a small target so the test finishes quickly.
        game.matchwise.targetMatches = 2;

        for (let i = 0; i < 2; i++) {
            const match = findFirstMatch(game.matchwise);
            expect(match).not.toBeNull();
            claimMatch(game, 0, match!);
        }
        expect(game.status).toBe('COMPLETED');
        expect(game.matchwise.winnerSlots).toEqual([0]);
        expect(game.matchwise.validClaimsBySlot['0']).toBe(2);
    });

    it('expires timed games by score', () => {
        const game = createNewGameRecord('timed', 'Host', 2, PLAYER_COLORS, {
            endCondition: 'timed',
            timedSeconds: 180
        });
        game.players[1] = { ...game.players[1]!, name: 'Guest' };
        beginMatchwiseGame(game, 1000);
        game.status = 'ACTIVE';
        game.matchwise.scores['0'] = 3;
        game.matchwise.scores['1'] = 1;
        expect(expireTimedGameIfNeeded(game, game.matchwise.endsAt!)).toBe(true);
        expect(game.status).toBe('COMPLETED');
        expect(game.matchwise.winnerSlots).toEqual([0]);
    });

    it('rejects claims after time expires', () => {
        const game = createNewGameRecord('timed', 'Host', 1, PLAYER_COLORS, {
            endCondition: 'timed',
            timedSeconds: 180
        });
        beginMatchwiseGame(game, 1000);
        game.status = 'ACTIVE';
        const match = findFirstMatch(game.matchwise)!;
        const result = claimMatch(game, 0, match, game.matchwise.endsAt!);
        expect(result.ok).toBe(false);
        expect(result.reason).toBe('Time is up');
        expect(game.status).toBe('COMPLETED');
    });
});
