import { describe, expect, it, vi } from 'vitest';
import { withOpeningLock } from './openingLocks';
import {
    commitClassIntro,
    commitStudentOpening,
    reserveClassIntro,
    reserveStudentOpening
} from './openingOrchestration';
import type { MasteryQuestGameRecord, TeachingMessage } from '@mastery-quest/game-core/types';

describe('withOpeningLock', () => {
    it('only one caller runs fn when both race after an immediate await', async () => {
        const locks = new Map<string, Promise<void>>();
        let concurrent = 0;
        let maxConcurrent = 0;

        const fn = vi.fn(async () => {
            concurrent += 1;
            maxConcurrent = Math.max(maxConcurrent, concurrent);
            await Promise.resolve();
            await new Promise(r => setTimeout(r, 30));
            concurrent -= 1;
        });

        await Promise.all([withOpeningLock(locks, 'k', fn), withOpeningLock(locks, 'k', fn)]);

        expect(fn).toHaveBeenCalledTimes(1);
        expect(maxConcurrent).toBe(1);
        expect(locks.size).toBe(0);
    });

    it('allows a new run after the first completes', async () => {
        const locks = new Map<string, Promise<void>>();
        const fn = vi.fn(async () => {});

        await withOpeningLock(locks, 'k', fn);
        await withOpeningLock(locks, 'k', fn);

        expect(fn).toHaveBeenCalledTimes(2);
    });
});

function baseGame(): MasteryQuestGameRecord {
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        players: [
            { name: 'Host', color: '#000', slotIndex: 0 },
            { name: 'Ada', color: '#111', slotIndex: 1 }
        ],
        playerRoles: { '0': 'observer', '1': 'student' },
        maxPlayers: 4,
        maxStudents: 3,
        createdAt: 1,
        lastUpdateAt: 1,
        expiresAt: 2,
        visibility: 'public',
        slotClaims: { '1': 'claim' },
        connectedSlots: {},
        claimedSlots: ['1'],
        hostUserId: 'h',
        studentInviteToken: 's',
        observerInviteToken: 'o',
        mq: {
            topic: 'Exponents',
            teacherStyle: 'socratic',
            masteryThreshold: 80,
            showPeerProgress: true,
            imageGenerationEnabled: false,
            subSkills: [{ id: 'basics', name: 'Basics', description: 'd', order: 1 }],
            studentStates: {
                '1': {
                    subSkillMastery: { basics: 0 },
                    overallMastery: 0,
                    currentSubSkillId: 'basics',
                    masteryLevel: 'recall',
                    consecutiveMisses: 0,
                    chatHistory: []
                }
            },
            broadcastMessages: [],
            classIntroStarted: false,
            pendingImagesBySlot: {},
            winnersInOrder: []
        }
    } as MasteryQuestGameRecord;
}

function msg(partial: Partial<TeachingMessage> & Pick<TeachingMessage, 'id' | 'content'>): TeachingMessage {
    return {
        role: 'teacher',
        broadcast: true,
        targetSlot: null,
        timestamp: Date.now(),
        ...partial
    };
}

describe('opening reservation', () => {
    it('allows reclaim when classIntroStarted was saved but no message committed', () => {
        const game = baseGame();
        game.mq.classIntroStarted = true;
        game.mq.broadcastMessages = [];
        expect(reserveClassIntro(game)).toBe(true);
    });

    it('rejects reserve when a broadcast message already exists', () => {
        const game = baseGame();
        game.mq.broadcastMessages = [msg({ id: 'b1', content: 'Welcome', broadcast: true })];
        expect(reserveClassIntro(game)).toBe(false);
    });
});

describe('opening reservation + lock', () => {
    it('only generates one class intro when notify and subscribe race', async () => {
        const game = baseGame();
        const locks = new Map<string, Promise<void>>();
        let llmCalls = 0;

        async function trigger() {
            await withOpeningLock(locks, 'intro:g1', async () => {
                await Promise.resolve();
                if (!reserveClassIntro(game)) return;
                llmCalls += 1;
                await new Promise(r => setTimeout(r, 30));
                commitClassIntro(
                    game,
                    msg({ id: `b-${llmCalls}`, content: `Welcome ${llmCalls}`, broadcast: true })
                );
            });
        }

        await Promise.all([trigger(), trigger(), trigger()]);

        expect(llmCalls).toBe(1);
        expect(game.mq.broadcastMessages).toHaveLength(1);
        expect(game.mq.classIntroStarted).toBe(true);
    });

    it('only generates one student opening when paths race', async () => {
        const game = baseGame();
        game.mq.classIntroStarted = true;
        const locks = new Map<string, Promise<void>>();
        let llmCalls = 0;

        async function trigger() {
            await withOpeningLock(locks, 'student:g1:1', async () => {
                await Promise.resolve();
                if (!reserveStudentOpening(game, 1)) return;
                llmCalls += 1;
                await new Promise(r => setTimeout(r, 30));
                commitStudentOpening(
                    game,
                    1,
                    msg({
                        id: `p-${llmCalls}`,
                        content: `Question ${llmCalls}`,
                        broadcast: false,
                        targetSlot: 1
                    })
                );
            });
        }

        await Promise.all([trigger(), trigger()]);

        expect(llmCalls).toBe(1);
        expect(game.mq.studentStates['1']?.chatHistory).toHaveLength(1);
        expect(game.mq.studentStates['1']?.openingStarted).toBe(true);
    });
});
