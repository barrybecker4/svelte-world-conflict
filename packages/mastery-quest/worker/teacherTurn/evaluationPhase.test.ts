import { describe, expect, it, vi } from 'vitest';
import { createInitialStudentState } from '@mastery-quest/game-core/mastery';
import type { MasteryQuestGameRecord, SubSkill } from '@mastery-quest/game-core/types';
import { runEvaluationPhase } from './evaluationPhase';
import type { TeacherTurnCtx, TurnHost } from './types';
import type { LLMProvider } from '../llm/types';

const skills: SubSkill[] = [
    { id: 'basics', name: 'Basics', description: 'Start', order: 1 },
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

function gameFixture(): MasteryQuestGameRecord {
    const state = createInitialStudentState(skills);
    state.subSkillMastery = { basics: 20, advanced: 0 };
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

function ctx(provider: LLMProvider, messageBatch: TeacherTurnCtx['messageBatch']): TeacherTurnCtx {
    return {
        gameId: 'g1',
        slotIndex: 1,
        game: gameFixture(),
        messageBatch,
        host: host(),
        provider,
        turnStarted: Date.now()
    };
}

describe('runEvaluationPhase', () => {
    it('returns a sanitized evaluation from the LLM provider', async () => {
        const provider: LLMProvider = {
            name: 'test',
            async *streamResponse() {
                yield { type: 'done', data: '' };
            },
            async generateStructured({ parse }) {
                return parse({
                    correct: true,
                    masteryDelta: 15,
                    subSkillId: 'basics',
                    triggerBroadcast: false,
                    shouldGenerateImage: false
                })!;
            }
        };
        const result = await runEvaluationPhase(
            ctx(provider, [{ gameId: 'g1', slotIndex: 1, text: '8', kind: 'answer', timestamp: 1 }])
        );
        expect(result).toMatchObject({
            correct: true,
            masteryDelta: 15,
            subSkillId: 'basics'
        });
    });

    it('forces zero delta when the batch is only clarifications', async () => {
        const provider: LLMProvider = {
            name: 'test',
            async *streamResponse() {
                yield { type: 'done', data: '' };
            },
            async generateStructured({ parse }) {
                return parse({
                    correct: true,
                    masteryDelta: 15,
                    subSkillId: 'basics',
                    triggerBroadcast: false,
                    shouldGenerateImage: false
                })!;
            }
        };
        const result = await runEvaluationPhase(
            ctx(provider, [
                { gameId: 'g1', slotIndex: 1, text: 'what is a power?', kind: 'question', timestamp: 1 }
            ])
        );
        expect(result.masteryDelta).toBe(0);
        expect(result.correct).toBe(false);
    });

    it('falls back to a zero-delta evaluation when the provider throws', async () => {
        const provider: LLMProvider = {
            name: 'test',
            async *streamResponse() {
                yield { type: 'done', data: '' };
            },
            async generateStructured() {
                throw new Error('llm down');
            }
        };
        const result = await runEvaluationPhase(
            ctx(provider, [{ gameId: 'g1', slotIndex: 1, text: '8', kind: 'answer', timestamp: 1 }])
        );
        expect(result).toEqual({
            correct: false,
            masteryDelta: 0,
            subSkillId: 'basics',
            triggerBroadcast: false,
            shouldGenerateImage: false
        });
    });
});
