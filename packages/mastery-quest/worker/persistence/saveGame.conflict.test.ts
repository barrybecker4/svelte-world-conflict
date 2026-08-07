import { afterEach, describe, expect, it, vi } from 'vitest';
import { saveGameWithRetry } from './saveGame';
import type { MqWorkerEnv } from '../env';
import { createNewGameRecord } from '@mastery-quest/game-core/gameRecord';
import type { MasteryQuestGameRecord, SubSkill } from '@mastery-quest/game-core/types';

const subSkills: SubSkill[] = [{ id: 'a', name: 'A', description: 'A', order: 1 }];

function makeGame(): MasteryQuestGameRecord {
    return createNewGameRecord({
        gameId: 'g-conflict',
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

describe('saveGameWithRetry conflict merge', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('does not let a stale local mq wipe openings from the server', async () => {
        const withOpenings = makeGame();
        withOpenings.lastUpdateAt = 200;
        withOpenings.mq.classIntroStarted = true;
        withOpenings.mq.broadcastMessages = [
            {
                id: 'b1',
                role: 'teacher',
                content: 'Welcome',
                broadcast: true,
                targetSlot: null,
                timestamp: 1
            }
        ];

        const staleLocal = makeGame();
        staleLocal.lastUpdateAt = 100;
        staleLocal.status = 'ACTIVE';

        let putBody: MasteryQuestGameRecord | null = null;
        let attempt = 0;
        vi.stubGlobal(
            'fetch',
            vi.fn(async (url: string, init?: RequestInit) => {
                if (init?.method === 'PUT') {
                    attempt += 1;
                    if (attempt === 1) {
                        return new Response('conflict', { status: 409 });
                    }
                    putBody = JSON.parse(init.body as string).gameRecord as MasteryQuestGameRecord;
                    return new Response(JSON.stringify({ lastUpdateAt: 300 }), { status: 200 });
                }
                // loadGame after conflict
                return new Response(JSON.stringify({ gameRecord: withOpenings }), { status: 200 });
            })
        );

        const env = {
            MQ_KV: { get: vi.fn(), put: vi.fn().mockResolvedValue(undefined) },
            SHARED_STATE_WORKER_URL: 'http://127.0.0.1:8787'
        } as unknown as MqWorkerEnv;

        await saveGameWithRetry(env, staleLocal);

        expect(putBody?.mq.classIntroStarted).toBe(true);
        expect(putBody?.mq.broadcastMessages).toHaveLength(1);
        expect(staleLocal.mq.broadcastMessages).toHaveLength(1);
    });
});
