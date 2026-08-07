import { describe, expect, it, vi } from 'vitest';
import { runOpeningBroadcast, runStudentOpening } from './responsePhase';
import type { TurnHost } from './types';
import type { LLMProvider, ResponseChunk } from '../llm/types';
import type { MasteryQuestGameRecord } from '@mastery-quest/game-core/types';

function emptyStreamProvider(): LLMProvider {
    return {
        name: 'test',
        async *streamResponse(): AsyncIterable<ResponseChunk> {
            yield { type: 'done', data: '' };
        },
        async generateStructured() {
            throw new Error('not used');
        }
    };
}

function throwingStreamProvider(): LLMProvider {
    return {
        name: 'test',
        async *streamResponse(): AsyncIterable<ResponseChunk> {
            throw new Error('stream boom');
        },
        async generateStructured() {
            throw new Error('not used');
        }
    };
}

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
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        players: [
            { name: 'Host', color: '#000' },
            { name: 'Ada', color: '#111' }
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
            subSkills: [
                { id: 'basics', name: 'Exponent basics', description: 'Powers of numbers', order: 1 }
            ],
            studentStates: {},
            broadcastMessages: [],
            classIntroStarted: false,
            pendingImagesBySlot: {}
        }
    } as MasteryQuestGameRecord;
}

describe('opening messages', () => {
    it('falls back when opening broadcast stream yields no text', async () => {
        const msg = await runOpeningBroadcast(host(), 'g1', gameFixture(), emptyStreamProvider());
        expect(msg.content.length).toBeGreaterThan(0);
        expect(msg.content).toContain('Exponents');
        expect(msg.broadcast).toBe(true);
    });

    it('falls back when student opening stream yields no text', async () => {
        const msg = await runStudentOpening(host(), 'g1', gameFixture(), 1, emptyStreamProvider());
        expect(msg.content.length).toBeGreaterThan(0);
        expect(msg.content).toContain('Ada');
        expect(msg.content).toContain('Exponent basics');
        expect(msg.broadcast).toBe(false);
        expect(msg.targetSlot).toBe(1);
    });

    it('falls back when student opening stream throws', async () => {
        const msg = await runStudentOpening(host(), 'g1', gameFixture(), 1, throwingStreamProvider());
        expect(msg.content.length).toBeGreaterThan(0);
        expect(msg.content).toContain('Ada');
    });
});
