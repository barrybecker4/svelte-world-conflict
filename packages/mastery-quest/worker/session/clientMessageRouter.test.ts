import { describe, expect, it, vi } from 'vitest';
import { createInitialStudentState } from '@mastery-quest/game-core/mastery';
import type { MasteryQuestGameRecord, SubSkill } from '@mastery-quest/game-core/types';
import { routeClientMessage, type ClientMessageHost } from './clientMessageRouter';
import { TurnDebounce } from './TurnDebounce';
import type { Session } from './types';

const skills: SubSkill[] = [{ id: 'basics', name: 'Basics', description: 'Start', order: 1 }];

function activeGame(): MasteryQuestGameRecord {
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
        slotClaims: { '1': 'claim-ada' },
        mq: {
            topic: 'Exponents',
            teacherStyle: 'socratic',
            masteryThreshold: 80,
            showPeerProgress: true,
            enableImages: false,
            subSkills: skills,
            studentStates: { '1': createInitialStudentState(skills) },
            broadcastMessages: [],
            winnersInOrder: [],
            classIntroStarted: true,
            pendingImagesBySlot: {}
        }
    } as MasteryQuestGameRecord;
}

function makeHost(game: MasteryQuestGameRecord): ClientMessageHost & { turnDebounce: TurnDebounce } {
    const turnDebounce = new TurnDebounce();
    return {
        env: {} as ClientMessageHost['env'],
        gameCache: {
            loadGameForSession: vi.fn().mockResolvedValue(game),
            rememberGame: vi.fn()
        } as unknown as ClientMessageHost['gameCache'],
        turnDebounce,
        sendToSession: vi.fn(),
        broadcastGameUpdate: vi.fn(),
        markPlayerPresent: vi.fn().mockResolvedValue(undefined),
        flushTeacherTurn: vi.fn().mockResolvedValue(undefined),
        ensureOpeningsForSubscriber: vi.fn(),
        sessions: new Map()
    };
}

function session(overrides: Partial<Session> = {}): Session {
    return {
        ws: {} as WebSocket,
        gameId: 'g1',
        slotIndex: 1,
        lastActivity: Date.now(),
        ...overrides
    };
}

describe('routeClientMessage', () => {
    it('rejects an invalid slot claim on subscribe', async () => {
        const game = activeGame();
        const host = makeHost(game);
        await routeClientMessage(host, 's1', session({ slotIndex: undefined }), {
            type: 'subscribe',
            gameId: 'g1',
            slotIndex: 1,
            claimId: 'wrong'
        });
        expect(host.sendToSession).toHaveBeenCalledWith('s1', {
            type: 'error',
            error: 'Invalid slot claim'
        });
    });

    it('queues student answers and acknowledges', async () => {
        const game = activeGame();
        const host = makeHost(game);
        const scheduleSpy = vi.spyOn(host.turnDebounce, 'schedule');
        await routeClientMessage(host, 's1', session(), {
            type: 'answer',
            text: '  8  '
        });
        expect(host.turnDebounce.queuedCount('g1', 1)).toBe(1);
        expect(scheduleSpy).toHaveBeenCalled();
        expect(host.sendToSession).toHaveBeenCalledWith('s1', { type: 'messageQueued' });
    });

    it('rejects observer answers and empty text', async () => {
        const game = activeGame();
        const host = makeHost(game);
        await routeClientMessage(host, 's0', session({ slotIndex: 0 }), {
            type: 'answer',
            text: 'I am the host'
        });
        expect(host.sendToSession).toHaveBeenCalledWith('s0', {
            type: 'error',
            error: 'Observers cannot send answers'
        });
        expect(host.turnDebounce.queuedCount('g1', 0)).toBe(0);

        await routeClientMessage(host, 's1', session(), { type: 'answer', text: '   ' });
        expect(host.turnDebounce.queuedCount('g1', 1)).toBe(0);
    });

    it('rejects student messages when the classroom is not active', async () => {
        const game = activeGame();
        game.status = 'PENDING';
        const host = makeHost(game);
        await routeClientMessage(host, 's1', session(), { type: 'answer', text: 'too early' });
        expect(host.sendToSession).toHaveBeenCalledWith('s1', {
            type: 'error',
            error: 'Game not active'
        });
    });

    it('responds to ping with pong', async () => {
        const host = makeHost(activeGame());
        await routeClientMessage(host, 's1', session(), { type: 'ping' });
        expect(host.sendToSession).toHaveBeenCalledWith('s1', { type: 'pong' });
    });
});
