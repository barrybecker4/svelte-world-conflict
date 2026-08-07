import { afterEach, describe, expect, it, vi } from 'vitest';
import { assignSlotClaim, createNewGameRecord } from '@mastery-quest/game-core/gameRecord';
import type { SubSkill } from '@mastery-quest/game-core/types';
import { deleteGame, loadHostGames, loadOpenGames, saveGame } from './GameStorage';

const subSkills: SubSkill[] = [
    { id: 'a', name: 'A', description: 'Skill A', order: 1 },
    { id: 'b', name: 'B', description: 'Skill B', order: 2 }
];

function makeGame(
    overrides: Partial<Parameters<typeof createNewGameRecord>[0]> = {}
) {
    return createNewGameRecord({
        gameId: 'g1',
        hostUserId: 'host-1',
        hostName: 'Teacher',
        hostClaimId: 'host-claim',
        topic: 'Arithmetic',
        subSkills,
        teacherStyle: 'neutral',
        masteryThreshold: 80,
        showPeerProgress: true,
        imageGenerationEnabled: false,
        maxStudents: 3,
        visibility: 'private',
        expirationDays: 7,
        studentInviteToken: 'student-token',
        observerInviteToken: 'observer-token',
        now: Date.now(),
        ...overrides
    });
}

function createMockKv() {
    const store = new Map<string, string>();
    return {
        store,
        get: vi.fn(async (key: string) => store.get(key) ?? null),
        put: vi.fn(async (key: string, value: string) => {
            store.set(key, value);
        }),
        delete: vi.fn(async (key: string) => {
            store.delete(key);
        }),
        list: vi.fn(async (opts?: { prefix?: string; cursor?: string; limit?: number }) => {
            const prefix = opts?.prefix ?? '';
            const keys = [...store.keys()]
                .filter(k => k.startsWith(prefix))
                .map(name => ({ name }));
            return { keys, list_complete: true, cursor: '' };
        })
    };
}

function platformWithKv(kv: ReturnType<typeof createMockKv>): App.Platform {
    return {
        env: {
            MQ_KV: kv as unknown as KVNamespace,
            MULTIPLAYER_WORKER_URL: 'https://multiplayer.example'
        }
    } as App.Platform;
}

describe('GameStorage host index and delete', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('indexes host games via backfill and lists them for the host', async () => {
        const kv = createMockKv();
        const platform = platformWithKv(kv);
        const privateGame = makeGame({ gameId: 'priv-1', visibility: 'private' });
        const publicGame = makeGame({
            gameId: 'pub-1',
            visibility: 'public',
            studentInviteToken: 'st-pub',
            observerInviteToken: 'ob-pub'
        });
        const otherHost = makeGame({
            gameId: 'other-1',
            hostUserId: 'host-2',
            studentInviteToken: 'st-other',
            observerInviteToken: 'ob-other'
        });

        await saveGame(privateGame, platform);
        await saveGame(publicGame, platform);
        await saveGame(otherHost, platform);

        const mine = await loadHostGames('host-1', platform);
        expect(mine.map(g => g.gameId).sort()).toEqual(['priv-1', 'pub-1']);
        expect(kv.store.get('mq_host_games:host-1')).toBeTruthy();
    });

    it('lists public classrooms in the open lobby', async () => {
        const kv = createMockKv();
        const platform = platformWithKv(kv);
        await saveGame(makeGame({ gameId: 'priv-1', visibility: 'private' }), platform);
        await saveGame(
            makeGame({
                gameId: 'pub-1',
                visibility: 'public',
                studentInviteToken: 'st-pub',
                observerInviteToken: 'ob-pub'
            }),
            platform
        );

        // Host index exists after loadHostGames; open list uses mq_open_games from save.
        const open = await loadOpenGames(platform);
        expect(open.map(g => g.gameId)).toEqual(['pub-1']);
        expect(open[0]?.studentInviteToken).toBe('');
    });

    it('deleteGame removes KV record, invites, open index, and host index', async () => {
        const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 404 }));
        vi.stubGlobal('fetch', fetchMock);

        const kv = createMockKv();
        const platform = platformWithKv(kv);
        const game = makeGame({
            gameId: 'pub-del',
            visibility: 'public',
            studentInviteToken: 'st-del',
            observerInviteToken: 'ob-del'
        });
        assignSlotClaim(game, 1, 'student-claim');
        await saveGame(game, platform);
        await loadHostGames('host-1', platform);

        expect(kv.store.has('mq_game:pub-del')).toBe(true);
        expect(kv.store.has('mq_invite:st-del')).toBe(true);

        const deleted = await deleteGame('pub-del', platform);
        expect(deleted).toBe(true);
        expect(kv.store.has('mq_game:pub-del')).toBe(false);
        expect(kv.store.has('mq_invite:st-del')).toBe(false);
        expect(kv.store.has('mq_invite:ob-del')).toBe(false);

        const openRaw = kv.store.get('mq_open_games');
        const openIds: string[] = openRaw ? (JSON.parse(openRaw) as string[]) : [];
        expect(openIds).not.toContain('pub-del');

        const hostRaw = kv.store.get('mq_host_games:host-1');
        const hostIds: string[] = hostRaw ? (JSON.parse(hostRaw) as string[]) : [];
        expect(hostIds).not.toContain('pub-del');

        expect(fetchMock).toHaveBeenCalledWith(
            'https://multiplayer.example/state?gameId=pub-del',
            expect.objectContaining({ method: 'DELETE' })
        );
    });

    it('loadHostGames does not return classrooms for another host', async () => {
        const kv = createMockKv();
        const platform = platformWithKv(kv);
        await saveGame(makeGame({ gameId: 'mine', hostUserId: 'host-1' }), platform);
        await saveGame(
            makeGame({
                gameId: 'theirs',
                hostUserId: 'host-2',
                studentInviteToken: 'st-2',
                observerInviteToken: 'ob-2'
            }),
            platform
        );

        const mine = await loadHostGames('host-1', platform);
        expect(mine.map(g => g.gameId)).toEqual(['mine']);
    });
});
