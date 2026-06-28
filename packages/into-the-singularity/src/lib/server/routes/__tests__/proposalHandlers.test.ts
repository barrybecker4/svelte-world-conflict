import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handleCreateProposal, handleRespondToProposal } from '../proposalHandlers';
import type { GameRecordWithState } from '../gameLoadResponses';
import type { Company, GameState, Proposal } from '$lib/game/types';
import { GameStorage } from '$lib/server/storage/GameStorage';

const saveGame = vi.fn();
const gameUpdate = vi.fn();

vi.mock('$lib/server/websocket/WebSocketNotifications', () => ({
    WebSocketNotifications: {
        gameUpdate: (...args: unknown[]) => gameUpdate(...args)
    }
}));

vi.mock('multiplayer-framework/shared', async (importOriginal) => {
    const actual = await importOriginal<typeof import('multiplayer-framework/shared')>();
    return {
        ...actual,
        logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn() }
    };
});

vi.mock('$lib/server/websocket/gameBroadcast', () => ({
    broadcastGameAction: vi.fn().mockResolvedValue(undefined),
    broadcastGameSnapshot: vi.fn().mockResolvedValue(undefined)
}));

function company(id: string, founderId: string): Company {
    return {
        id,
        founderId,
        name: id,
        status: 'active',
        cash: 1_000_000,
        valuation: 1_000_000,
        sharePrice: 10,
        sharesOutstanding: 100_000,
        totalDebt: 0,
        netWorth: 1_000_000,
        timeVote: 1,
        portfolio: {} as Company['portfolio'],
        weeklyBudget: {} as Company['weeklyBudget'],
        techState: {} as Company['techState'],
        humanEmployees: 0,
        aiEmployees: { assistants: 0, workers: 0, managers: 0, executives: 0 },
        humanWorkforce: { count: 0, averageSalary: 0 }
    } as Company;
}

function baseGame(): GameRecordWithState {
    const proposals = new Map<string, Proposal>();
    const gameState = {
        companies: new Map([
            ['c1', company('c1', 'p1')],
            ['c2', company('c2', 'p2')]
        ]),
        macro: { proposals: new Map(), policyDecisions: new Map(), pendingPolicyQuestions: [] },
        proposals,
        config: { aiDifficulty: 'medium' }
    } as unknown as GameState;
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        players: [
            { playerId: 'p1', name: 'P1', isAI: false, joinedAt: 0, slotIndex: 0, companyId: 'c1' },
            { playerId: 'p2', name: 'P2', isAI: false, joinedAt: 0, slotIndex: 1, companyId: 'c2' }
        ],
        gameState,
        createdAt: 0,
        lastUpdateAt: 0
    };
}

describe('handleCreateProposal', () => {
    beforeEach(() => {
        saveGame.mockReset();
        gameUpdate.mockReset();
    });

    it('returns 400 when proposal body is missing', async () => {
        const storage = { saveGame } as unknown as GameStorage;
        const res = await handleCreateProposal(baseGame(), { playerId: 'p1' }, storage);
        expect(res.status).toBe(400);
    });
});

describe('handleRespondToProposal', () => {
    beforeEach(() => {
        saveGame.mockReset();
        gameUpdate.mockReset();
    });

    it('returns 403 when player company is not the recipient', async () => {
        const game = baseGame();
        const proposal: Proposal = {
            id: 'pr1',
            fromCompanyId: 'c1',
            toCompanyId: 'c2',
            type: 'trade',
            terms: { offering: [], requesting: [{ type: 'cash', amount: 1 }] },
            status: 'pending',
            createdAt: new Date(),
            expiresAt: new Date()
        };
        game.gameState.proposals.set('pr1', proposal);
        const storage = { saveGame } as unknown as GameStorage;
        const res = await handleRespondToProposal(
            game,
            {
                playerId: 'p1',
                response: { proposalId: 'pr1', response: 'accept' }
            },
            storage
        );
        expect(res.status).toBe(403);
    });

    it('returns 400 when response payload is missing', async () => {
        const storage = { saveGame } as unknown as GameStorage;
        const res = await handleRespondToProposal(baseGame(), { playerId: 'p2' }, storage);
        expect(res.status).toBe(400);
    });
});
