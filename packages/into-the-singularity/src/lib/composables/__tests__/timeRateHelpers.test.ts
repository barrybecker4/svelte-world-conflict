import { describe, expect, it } from 'vitest';
import type { PlayerRecord } from '$lib/game/types';
import { DEFAULT_MAX_TIME_RATE, MAX_MAX_TIME_RATE } from '$lib/game/constants';
import {
    clampTimeRate,
    formatOtherPlayersTimeRateTooltip,
    getHumanPlayerIds,
    MIN_TIME_RATE
} from '../timeRateHelpers';
import { parseTimeRateValue } from '../time-rate/timeRateParsing';

describe('timeRate helpers', () => {
    it('clamps invalid or out-of-range rates', () => {
        expect(clampTimeRate(Number.NaN)).toBe(MIN_TIME_RATE);
        expect(clampTimeRate(-1)).toBe(MIN_TIME_RATE);
        expect(clampTimeRate(25)).toBe(DEFAULT_MAX_TIME_RATE);
        expect(clampTimeRate(25, 50)).toBe(25);
        expect(clampTimeRate(60, 50)).toBe(MAX_MAX_TIME_RATE);
    });

    it('parses only finite numeric input values', () => {
        expect(parseTimeRateValue('4.25')).toBe(4.25);
        expect(parseTimeRateValue('100')).toBe(DEFAULT_MAX_TIME_RATE);
        expect(parseTimeRateValue('45', 50)).toBe(45);
        expect(parseTimeRateValue('not-a-number')).toBeNull();
    });

    it('filters AI voters out of the human voter set', () => {
        const gameState = {
            timeControl: {
                playerVotes: new Map([
                    ['human-1', 1],
                    ['ai-1', 2],
                    ['human-2', 3]
                ])
            }
        };

        const players = [
            { playerId: 'human-1', isAI: false },
            { playerId: 'ai-1', isAI: true },
            { playerId: 'human-2', isAI: false }
        ];

        expect(Array.from(getHumanPlayerIds(gameState as never, players as never))).toEqual(['human-1', 'human-2']);
    });

    describe('formatOtherPlayersTimeRateTooltip', () => {
        function makeState(votes: [string, number][]): { timeControl: { playerVotes: Map<string, number> } } {
            return { timeControl: { playerVotes: new Map(votes) } };
        }

        it('lists other humans sorted by name and excludes local player', () => {
            const state = makeState([
                ['me', 1],
                ['bob', 2.25],
                ['amy', 4]
            ]);
            const players: PlayerRecord[] = [
                { playerId: 'me', name: 'Me', isAI: false, joinedAt: 0 },
                { playerId: 'bob', name: 'Bob', isAI: false, joinedAt: 0 },
                { playerId: 'amy', name: 'Amy', isAI: false, joinedAt: 0 }
            ];
            expect(formatOtherPlayersTimeRateTooltip(state as never, players, 'me')).toBe(
                'Amy: 4.0 days/sec\nBob: 2.3 days/sec'
            );
        });

        it('excludes AI players from the list', () => {
            const state = makeState([
                ['me', 1],
                ['ai-1', 5]
            ]);
            const players: PlayerRecord[] = [
                { playerId: 'me', name: 'Me', isAI: false, joinedAt: 0 },
                { playerId: 'ai-1', name: 'Bot', isAI: true, joinedAt: 0 }
            ];
            expect(formatOtherPlayersTimeRateTooltip(state as never, players, 'me')).toBe(
                'No other human players in this game.'
            );
        });

        it('uses em dash when a human has no vote yet', () => {
            const state = makeState([['me', 1]]);
            const players: PlayerRecord[] = [
                { playerId: 'me', name: 'Me', isAI: false, joinedAt: 0 },
                { playerId: 'solo-other', name: 'Pat', isAI: false, joinedAt: 0 }
            ];
            expect(formatOtherPlayersTimeRateTooltip(state as never, players, 'me')).toBe('Pat: —');
        });

        it('returns single-human message when no other humans exist', () => {
            const state = makeState([['only', 3]]);
            const players: PlayerRecord[] = [{ playerId: 'only', name: 'Only', isAI: false, joinedAt: 0 }];
            expect(formatOtherPlayersTimeRateTooltip(state as never, players, 'only')).toBe(
                'No other human players in this game.'
            );
        });

        it('includes human voter ids missing from players with shortened id label', () => {
            const longId = 'its-player-very-long-id-12345';
            const state = makeState([
                ['me', 1],
                [longId, 6.5]
            ]);
            const players: PlayerRecord[] = [{ playerId: 'me', name: 'Me', isAI: false, joinedAt: 0 }];
            expect(formatOtherPlayersTimeRateTooltip(state as never, players, 'me')).toBe(
                `${longId.slice(0, 8)}…: 6.5 days/sec`
            );
        });
    });
});
