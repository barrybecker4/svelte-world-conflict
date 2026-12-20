import { describe, expect, it, vi } from 'vitest';
import { createInitialStudentState } from '@mastery-quest/game-core/mastery';
import type { MasteryQuestGameRecord, SubSkill } from '@mastery-quest/game-core/types';
import { runMasteryPhase } from './masteryPhase';
import type { EvaluationResult, TeacherTurnCtx, TurnHost } from './types';
import type { ResponsePhaseResult } from './responsePhase';

const skills: SubSkill[] = [
    { id: 'basics', name: 'Basics', description: 'Start here', order: 1 },
    { id: 'advanced', name: 'Advanced', description: 'Next', order: 2 }
];

function host(): TurnHost {
    return {
        env: {} as TurnHost['env'],
        broadcastToSlotAndObservers: vi.fn(),
        broadcastToGame: vi.fn(),
        broadcastGameUpdate: vi.fn(),
        rememberGame: vi.fn()
    };
}

function gameWithStudent(mastery: Record<string, number> = { basics: 70, advanced: 0 }): MasteryQuestGameRecord {
    const state = createInitialStudentState(skills);
    state.subSkillMastery = { ...state.subSkillMastery, ...mastery };
    state.overallMastery = Math.round(
        skills.reduce((sum, sk) => sum + (state.subSkillMastery[sk.id] ?? 0), 0) / skills.length
    );
    state.currentSubSkillId = 'basics';
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        players: [
            { slotIndex: 0, name: 'Host', color: '#000' },
            { slotIndex: 1, name: 'Ada', color: '#111' }
        ],
        playerRoles: { '0': 'observer', '1': 'student' },
        maxPlayers: 4,
        createdAt: 1,
        lastUpdateAt: 1,
        expiresAt: 2,
        slotClaims: { '1': 'claim' },
        mq: {
            topic: 'Exponents',
            teacherStyle: 'socratic',
            masteryThreshold: 80,
            showPeerProgress: true,
            enableImages: false,
            subSkills: skills,
            studentStates: { '1': state },
            broadcastMessages: [],
            winnersInOrder: [],
            classIntroStarted: true,
            pendingImagesBySlot: {}
        }
    } as MasteryQuestGameRecord;
}

function ctx(game: MasteryQuestGameRecord, h: TurnHost = host()): TeacherTurnCtx {
    return {
        gameId: game.gameId,
        slotIndex: 1,
        game,
        messageBatch: [],
        host: h,
        provider: {
            name: 'test',
            async *streamResponse() {
                yield { type: 'done', data: '' };
            },
            async generateStructured() {
                throw new Error('not used');
            }
        },
        turnStarted: Date.now()
    };
}

function evalResult(overrides: Partial<EvaluationResult> = {}): EvaluationResult {
    return {
        correct: true,
        masteryDelta: 15,
        subSkillId: 'basics',
        triggerBroadcast: false,
        shouldGenerateImage: false,
        ...overrides
    };
}

function response(): ResponsePhaseResult {
    return {
        individualMessage: {
            id: 't1',
            role: 'teacher',
            content: 'Nice work',
            broadcast: false,
            targetSlot: 1,
            timestamp: 10
        }
    };
}

describe('runMasteryPhase', () => {
    it('applies a positive delta and appends student/teacher chat', async () => {
        const game = gameWithStudent({ basics: 40, advanced: 0 });
        const h = host();
        const result = await runMasteryPhase(
            ctx(game, h),
            evalResult({ masteryDelta: 10 }),
            response(),
            [{ kind: 'answer', text: '2^3 = 8', timestamp: 5 }]
        );
        const state = game.mq.studentStates['1']!;
        expect(state.subSkillMastery.basics).toBe(50);
        expect(state.chatHistory.some(m => m.role === 'student' && m.content === '2^3 = 8')).toBe(true);
        expect(state.chatHistory.some(m => m.role === 'teacher')).toBe(true);
        expect(result).toEqual({ subSkillMastered: false, overallMastered: false });
        expect(h.broadcastToGame).not.toHaveBeenCalled();
    });

    it('broadcasts subSkillMastered and advances to the next unfinished skill', async () => {
        const game = gameWithStudent({ basics: 75, advanced: 10 });
        const h = host();
        const result = await runMasteryPhase(
            ctx(game, h),
            evalResult({ masteryDelta: 10 }),
            response(),
            [{ kind: 'answer', text: 'ok', timestamp: 5 }]
        );
        const state = game.mq.studentStates['1']!;
        expect(state.subSkillMastery.basics).toBe(85);
        expect(state.currentSubSkillId).toBe('advanced');
        expect(result.subSkillMastered).toBe(true);
        expect(h.broadcastToGame).toHaveBeenCalledWith(
            'g1',
            expect.objectContaining({
                type: 'subSkillMastered',
                slotIndex: 1,
                subSkillId: 'basics'
            })
        );
    });

    it('marks overall mastery when every sub-skill meets the threshold', async () => {
        const game = gameWithStudent({ basics: 80, advanced: 75 });
        game.mq.studentStates['1']!.currentSubSkillId = 'advanced';
        const h = host();
        const result = await runMasteryPhase(
            ctx(game, h),
            evalResult({ subSkillId: 'advanced', masteryDelta: 10 }),
            response(),
            [{ kind: 'answer', text: 'done', timestamp: 5 }]
        );
        const state = game.mq.studentStates['1']!;
        expect(result.overallMastered).toBe(true);
        expect(state.masteredAt).toBeTypeOf('number');
        expect(game.mq.winnersInOrder).toEqual([1]);
        expect(h.broadcastToGame).toHaveBeenCalledWith(
            'g1',
            expect.objectContaining({ type: 'studentMastered', slotIndex: 1, rank: 1 })
        );
    });

    it('skips score changes when the student already mastered the topic', async () => {
        const game = gameWithStudent({ basics: 100, advanced: 100 });
        game.mq.studentStates['1']!.masteredAt = 99;
        game.mq.winnersInOrder = [1];
        const before = structuredClone(game.mq.studentStates['1']!.subSkillMastery);
        const result = await runMasteryPhase(
            ctx(game),
            evalResult({ masteryDelta: 20 }),
            response(),
            [{ kind: 'answer', text: 'again', timestamp: 5 }]
        );
        expect(result).toEqual({ subSkillMastered: false, overallMastered: false });
        expect(game.mq.studentStates['1']!.subSkillMastery).toEqual(before);
        expect(game.mq.studentStates['1']!.chatHistory.length).toBeGreaterThan(0);
    });

    it('returns zeros when the student state is missing', async () => {
        const game = gameWithStudent();
        delete game.mq.studentStates['1'];
        await expect(runMasteryPhase(ctx(game), evalResult(), response(), [])).resolves.toEqual({
            subSkillMastered: false,
            overallMastered: false
        });
    });
});
