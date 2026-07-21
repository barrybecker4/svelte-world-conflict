import { describe, expect, it } from 'vitest';
import { buildGameSummaryRows, formatWinnerHeadline } from './gameSummary';
import { beginMatchwiseGame, claimMatch, findFirstMatch, isMatch } from './logic';
import { createNewGameRecord } from './initialState';
import { PLAYER_COLORS } from './constants';
import type { MatchwiseCard, MatchwiseGameState } from './types';

describe('formatWinnerHeadline', () => {
    it('handles single winner, ties, and empty', () => {
        expect(formatWinnerHeadline([])).toBe('Game over');
        expect(formatWinnerHeadline([{ slotIndex: 0, name: 'Ada', color: '#fff' }])).toBe('Ada wins!');
        expect(
            formatWinnerHeadline([
                { slotIndex: 0, name: 'Ada', color: '#fff' },
                { slotIndex: 1, name: 'Bea', color: '#000' }
            ])
        ).toBe('Tie between Ada and Bea!');
        expect(
            formatWinnerHeadline([
                { slotIndex: 0, name: 'Ada', color: '#fff' },
                { slotIndex: 1, name: 'Bea', color: '#000' },
                { slotIndex: 2, name: 'Cal', color: '#111' }
            ])
        ).toBe('Tie between Ada, Bea, and Cal!');
    });
});

describe('buildGameSummaryRows', () => {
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
        throw new Error('expected an invalid triad');
    }

    it('orders by score and includes claim counts', () => {
        const game = createNewGameRecord('summary-test', 'Host', 2, PLAYER_COLORS);
        game.players[1]!.name = 'Guest';
        beginMatchwiseGame(game);
        game.status = 'ACTIVE';

        const match = findFirstMatch(game.matchwise)!;
        claimMatch(game, 0, match);
        claimMatch(game, 1, findInvalidTriad(game.matchwise));
        claimMatch(game, 1, findInvalidTriad(game.matchwise));

        game.matchwise.winnerSlots = [0];
        const rows = buildGameSummaryRows(game);
        expect(rows).toHaveLength(2);
        expect(rows[0]).toMatchObject({
            name: 'Host',
            validClaims: 1,
            invalidClaims: 0,
            score: 1,
            isWinner: true
        });
        expect(rows[1]).toMatchObject({
            name: 'Guest',
            validClaims: 0,
            invalidClaims: 2,
            score: 0,
            isWinner: false
        });
    });
});
