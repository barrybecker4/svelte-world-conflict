import { describe, expect, it, vi } from 'vitest';
import { SessionGameCache } from './gameCache';
import { createNewGameRecord } from '@mastery-quest/game-core/gameRecord';
import type { MqWorkerEnv } from '../env';
import type { SubSkill } from '@mastery-quest/game-core/types';

const subSkills: SubSkill[] = [{ id: 'a', name: 'A', description: 'A', order: 1 }];

function makeGame() {
    return createNewGameRecord({
        gameId: 'g1',
        hostUserId: 'host',
        hostName: 'Teacher',
        hostClaimId: 'claim',
        topic: 'Exponents',
        subSkills,
        teacherStyle: 'neutral',
        masteryThreshold: 80,
        showPeerProgress: true,
        imageGenerationEnabled: false,
        maxStudents: 3,
        visibility: 'private',
        expirationDays: 7,
        studentInviteToken: 'st',
        observerInviteToken: 'ob',
        now: 1_000_000
    });
}

describe('SessionGameCache.persistNotifiedGameState', () => {
    it('does not wipe openings when a stale Pages notify arrives', () => {
        const env = { MQ_KV: { get: vi.fn(), put: vi.fn() } } as unknown as MqWorkerEnv;
        const cache = new SessionGameCache(env);
        const rich = makeGame();
        rich.mq.classIntroStarted = true;
        rich.mq.broadcastMessages = [
            {
                id: 'b1',
                role: 'teacher',
                content: 'Welcome everyone',
                broadcast: true,
                targetSlot: null,
                timestamp: 1
            }
        ];
        rich.mq.studentStates['1'] = {
            subSkillMastery: { a: 0 },
            overallMastery: 0,
            currentSubSkillId: 'a',
            masteryLevel: 'recall',
            consecutiveMisses: 0,
            openingStarted: true,
            chatHistory: [
                {
                    id: 'p1',
                    role: 'teacher',
                    content: 'What is 2*2*2?',
                    broadcast: false,
                    targetSlot: 1,
                    timestamp: 2
                }
            ]
        };
        cache.rememberGame(rich);

        const stale = makeGame();
        stale.status = 'ACTIVE';
        const merged = cache.persistNotifiedGameState(stale);

        expect(merged.mq.classIntroStarted).toBe(true);
        expect(merged.mq.broadcastMessages).toHaveLength(1);
        expect(merged.mq.studentStates['1']?.openingStarted).toBe(true);
        expect(merged.mq.studentStates['1']?.chatHistory).toHaveLength(1);
        expect(cache.getCached('g1')?.mq.broadcastMessages).toHaveLength(1);
    });
});
