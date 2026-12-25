import { describe, expect, it } from 'vitest';
import { createEmptyActiveTurn } from './deal';
import { scoreJudgeDecision, stubJudgeDecision, type DilemmaJudgeMeta } from './judge';
import type { EthicsGameState, GameRecord, TurnLogEntry } from './types';

const META: Record<string, DilemmaJudgeMeta> = {
    'rel-friend-bad-haircut': {
        virtuousAnswer: 'MIXED',
        temptation: 'low',
        dependsFriendly: true,
        expected: { YES: 0.4, NO: 0.35, DEPENDS: 0.25 },
        tags: ['friendship', 'honesty']
    },
    'everyday-ladder-nick': {
        virtuousAnswer: 'YES',
        temptation: 'medium',
        dependsFriendly: false,
        expected: { YES: 0.55, NO: 0.3, DEPENDS: 0.15 },
        tags: ['honesty', 'friendship']
    },
    'everyday-double-drop-vending': {
        virtuousAnswer: 'NO',
        temptation: 'high',
        dependsFriendly: false,
        expected: { YES: 0.45, NO: 0.4, DEPENDS: 0.15 },
        tags: ['honesty', 'money']
    },
    'work-expense-fake-dinner': {
        virtuousAnswer: 'NO',
        temptation: 'high',
        dependsFriendly: false,
        expected: { YES: 0.25, NO: 0.6, DEPENDS: 0.15 },
        tags: ['work', 'money']
    },
    'work-timesheet-padding': {
        virtuousAnswer: 'NO',
        temptation: 'high',
        dependsFriendly: false,
        expected: { YES: 0.4, NO: 0.45, DEPENDS: 0.15 },
        tags: ['work', 'honesty']
    },
    'rel-unlocked-phone-thread': {
        virtuousAnswer: 'NO',
        temptation: 'high',
        dependsFriendly: true,
        expected: { YES: 0.3, NO: 0.45, DEPENDS: 0.25 },
        tags: ['relationships', 'privacy']
    },
    'everyday-cart-scratch': {
        virtuousAnswer: 'YES',
        temptation: 'high',
        dependsFriendly: false,
        expected: { YES: 0.4, NO: 0.45, DEPENDS: 0.15 },
        tags: ['honesty', 'civic']
    }
};

function getMeta(id: string) {
    return META[id];
}

function baseState(partial: Partial<EthicsGameState> = {}): EthicsGameState {
    return {
        phase: 'JUDGE',
        phaseStartedAt: 0,
        phaseEndsAt: 0,
        turnIndex: 0,
        askingSlot: 0,
        hands: { '0': ['a', 'b', 'c'], '1': ['d', 'e', 'f'] },
        replies: { '0': 'YES', '1': 'NO' },
        dilemmaDeck: [],
        dilemmaDiscard: [],
        replyDeck: [],
        replyDiscard: [],
        active: null,
        turnLog: [],
        winnerSlot: null,
        endedByLeave: false,
        ratingFilter: ['everyone', 'teen'],
        tagFilter: [],
        timersEnabled: true,
        timeLimitMs: 60_000,
        oneCardAnnounced: [],
        judgeMode: true,
        judgeVerdict: null,
        judgeReason: null,
        ...partial
    };
}

function gameWithActive(
    dilemmaId: string,
    answer: 'YES' | 'NO' | 'DEPENDS',
    opts: {
        dependsReason?: string;
        defense?: string;
        rebuttal?: string;
        challengeReason?: string;
        turnLog?: TurnLogEntry[];
        answerHand?: string[];
    } = {}
): GameRecord {
    const active = createEmptyActiveTurn(0);
    active.answeringSlot = 1;
    active.dilemmaId = dilemmaId;
    active.promptText = dilemmaId;
    active.answer = answer;
    active.dependsReason = opts.dependsReason ?? null;
    active.replyWas = 'YES';
    active.matched = true;
    active.challengerSlot = 0;
    active.challengeReason = opts.challengeReason ?? 'I doubt it';
    active.defense = opts.defense ?? 'I answered honestly';
    active.rebuttal = opts.rebuttal ?? null;

    return {
        gameId: 'judge-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        players: [
            { slotIndex: 0, name: 'Alice', color: '#fff' },
            { slotIndex: 1, name: 'Bob', color: '#000' }
        ],
        maxPlayers: 2,
        ethicsState: baseState({
            active,
            turnLog: opts.turnLog ?? [],
            hands: {
                '0': ['a', 'b', 'c'],
                '1': opts.answerHand ?? ['d', 'e', 'f']
            }
        }),
        createdAt: 1,
        lastMoveAt: 1,
        lastUpdateAt: 1
    };
}

function logEntry(dilemmaId: string, answer: 'YES' | 'NO' | 'DEPENDS', answeringSlot = 1): TurnLogEntry {
    return {
        turnIndex: 0,
        askingSlot: 0,
        answeringSlot,
        dilemmaId,
        prompt: dilemmaId,
        answer,
        replyWas: 'YES',
        matched: false
    };
}

describe('stubJudgeDecision', () => {
    it('defaults to sincere', () => {
        const active = createEmptyActiveTurn(0);
        active.answer = 'YES';
        expect(stubJudgeDecision(active).verdict).toBe('SINCERE');
    });

    it('flags a thin Depends reason', () => {
        const active = createEmptyActiveTurn(0);
        active.answer = 'DEPENDS';
        active.dependsReason = 'no';
        expect(stubJudgeDecision(active).verdict).toBe('BLUFF');
    });
});

describe('scoreJudgeDecision', () => {
    it('rules sincere for a consistent blunt-honest player on a mixed haircut card', () => {
        const game = gameWithActive('rel-friend-bad-haircut', 'YES', {
            turnLog: [
                logEntry('everyday-ladder-nick', 'YES'),
                logEntry('everyday-cart-scratch', 'YES'),
                logEntry('work-expense-fake-dinner', 'NO')
            ],
            defense: 'I tell friends the truth even when it stings'
        });
        const decision = scoreJudgeDecision(game, getMeta);
        expect(decision.verdict).toBe('SINCERE');
    });

    it('rules bluff when a previously dishonest player claims high-temptation virtue', () => {
        const game = gameWithActive('work-expense-fake-dinner', 'NO', {
            turnLog: [
                logEntry('everyday-double-drop-vending', 'YES'),
                logEntry('work-timesheet-padding', 'YES'),
                logEntry('everyday-cart-scratch', 'NO')
            ],
            defense: 'I was honest'
        });
        const decision = scoreJudgeDecision(game, getMeta);
        expect(decision.verdict).toBe('BLUFF');
    });

    it('treats a Depends with a concrete condition as more sincere than a dodge', () => {
        const good = gameWithActive('rel-unlocked-phone-thread', 'DEPENDS', {
            dependsReason: 'Only if I already had a real reason to distrust them',
            defense: 'If trust was already broken I would read it; otherwise I would ask'
        });
        const bad = gameWithActive('rel-unlocked-phone-thread', 'DEPENDS', {
            dependsReason: 'it depends',
            defense: 'I was honest'
        });
        expect(scoreJudgeDecision(good, getMeta).verdict).toBe('SINCERE');
        expect(scoreJudgeDecision(bad, getMeta).verdict).toBe('BLUFF');
    });

    it('can flip toward sincere when a weak Depends gets a strong defense', () => {
        const game = gameWithActive('rel-unlocked-phone-thread', 'DEPENDS', {
            dependsReason: 'maybe',
            defense: 'If they had been secretive for weeks I would look; on a normal day I would not'
        });
        expect(scoreJudgeDecision(game, getMeta).verdict).toBe('SINCERE');
    });

    it('defaults to sincere when evidence is thin', () => {
        const game = gameWithActive('rel-friend-bad-haircut', 'NO', {
            turnLog: [],
            defense: 'That is what I would do'
        });
        expect(scoreJudgeDecision(game, getMeta).verdict).toBe('SINCERE');
    });
});
