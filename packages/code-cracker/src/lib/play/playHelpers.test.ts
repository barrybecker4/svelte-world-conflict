import { describe, expect, it } from 'vitest';
import type { GameRecord, GuesserBoard, Player } from '#lib/game/types.js';
import { createInitialCodeCracker } from '#lib/game/logic.js';
import {
    canResign,
    emptyPegDraft,
    hasOverdueScoreDeadline,
    phaseFromStatus,
    rematchCreatorSnapshot,
    resignButtonState,
    winnerDisplayName
} from './playHelpers.js';

function board(partial: Partial<GuesserBoard> & { slotIndex: number }): GuesserBoard {
    return {
        guesses: [],
        pending: null,
        status: 'active',
        ...partial
    };
}

function game(overrides: Partial<GameRecord> = {}): GameRecord {
    const now = 1_000_000;
    const players: Player[] = [
        { slotIndex: 0, name: 'Master', color: '#f00', isAI: false, role: 'master' },
        { slotIndex: 1, name: 'Ada', color: '#0f0', isAI: false, role: 'guesser' },
        { slotIndex: 2, name: 'Bot', color: '#00f', isAI: true, role: 'guesser', aiDifficulty: 'easy' }
    ];
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        players,
        codeCracker: {
            ...createInitialCodeCracker({ positions: 4 }, [1, 2]),
            boards: [board({ slotIndex: 1 }), board({ slotIndex: 2 })],
            winnerSlotIndex: null,
            noWinner: false
        },
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        hostSlotIndex: 0,
        masterSlotIndex: 0,
        ...overrides
    };
}

describe('phaseFromStatus', () => {
    it('maps known statuses', () => {
        expect(phaseFromStatus('PENDING')).toBe('waiting');
        expect(phaseFromStatus('ACTIVE')).toBe('playing');
        expect(phaseFromStatus('COMPLETED')).toBe('completed');
    });
});

describe('emptyPegDraft', () => {
    it('builds a null draft of the given length', () => {
        expect(emptyPegDraft(3)).toEqual([null, null, null]);
        expect(emptyPegDraft(0)).toEqual([]);
    });
});

describe('winnerDisplayName', () => {
    it('uses the winning player name or a fallback', () => {
        const g = game({
            status: 'COMPLETED',
            codeCracker: {
                ...game().codeCracker,
                winnerSlotIndex: 1
            }
        });
        expect(winnerDisplayName(g)).toBe('Ada');
        expect(winnerDisplayName(game())).toBe('A guesser');
    });
});

describe('canResign', () => {
    it('allows an active human guesser and the master while playing', () => {
        const g = game();
        expect(
            canResign({
                phase: 'playing',
                game: g,
                mySlotIndex: 0,
                me: g.players[0]
            })
        ).toBe(true);
        expect(
            canResign({
                phase: 'playing',
                game: g,
                mySlotIndex: 1,
                me: g.players[1]
            })
        ).toBe(true);
    });

    it('rejects AI, non-playing phases, and eliminated boards', () => {
        const g = game();
        g.codeCracker.boards[0] = board({ slotIndex: 1, status: 'eliminated' });
        expect(
            canResign({
                phase: 'playing',
                game: g,
                mySlotIndex: 1,
                me: g.players[1]
            })
        ).toBe(false);
        expect(
            canResign({
                phase: 'playing',
                game: g,
                mySlotIndex: 2,
                me: g.players[2]
            })
        ).toBe(false);
        expect(
            canResign({
                phase: 'completed',
                game: g,
                mySlotIndex: 0,
                me: g.players[0]
            })
        ).toBe(false);
    });
});

describe('hasOverdueScoreDeadline', () => {
    it('detects overdue pending scores', () => {
        const boards = [
            board({
                slotIndex: 1,
                status: 'waiting_score',
                pending: { pegs: [0, 1, 2, 3], submittedAt: 1, scoreDeadlineAt: 100 }
            })
        ];
        expect(hasOverdueScoreDeadline(boards, 99)).toBe(false);
        expect(hasOverdueScoreDeadline(boards, 100)).toBe(true);
        expect(hasOverdueScoreDeadline([board({ slotIndex: 1 })], 1000)).toBe(false);
    });
});

describe('rematchCreatorSnapshot', () => {
    it('marks the host as creator', () => {
        const g = game();
        expect(rematchCreatorSnapshot({ game: g, mySlotIndex: 0, myName: 'Master' })).toEqual({
            playerId: '0',
            playerSlotIndex: 0,
            playerName: 'Master',
            isCreator: true
        });
        expect(rematchCreatorSnapshot({ game: g, mySlotIndex: 1, myName: 'Ada' })).toEqual({
            playerId: '1',
            playerSlotIndex: 1,
            playerName: 'Ada'
        });
    });
});

describe('resignButtonState', () => {
    it('is enabled with an explanatory title while the player can resign', () => {
        const g = game();
        expect(resignButtonState({ phase: 'playing', game: g, mySlotIndex: 1, me: g.players[1] })).toEqual({
            show: true,
            title: 'Resign: forfeit and leave this match',
            reason: null
        });
        expect(resignButtonState({ phase: 'playing', game: g, mySlotIndex: 0, me: g.players[0] }).title).toMatch(
            /no winner/
        );
    });

    it('stays visible but explains itself after the match ends', () => {
        const g = game({ status: 'COMPLETED' });
        const state = resignButtonState({ phase: 'completed', game: g, mySlotIndex: 1, me: g.players[1] });
        expect(state.show).toBe(true);
        expect(state.reason).toMatch(/match is over/);
    });

    it('explains when a guesser is already out', () => {
        const g = game();
        g.codeCracker.boards[0] = board({ slotIndex: 1, status: 'eliminated' });
        expect(resignButtonState({ phase: 'playing', game: g, mySlotIndex: 1, me: g.players[1] }).reason).toMatch(
            /already out/
        );
    });

    it('is hidden for spectators and AI seats', () => {
        const g = game();
        expect(resignButtonState({ phase: 'playing', game: g, mySlotIndex: null, me: null }).show).toBe(false);
        expect(resignButtonState({ phase: 'playing', game: g, mySlotIndex: 2, me: g.players[2] }).show).toBe(false);
    });
});
