import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ChatMessage, GameRecord } from '@dnd/game-core/types';
import { createStarterSheet } from '@dnd/game-core/lifecycle/phases';
import { ensurePartyLayout } from '@dnd/game-core/party/partyMigration';
import type { DmTurnHost } from './types';

vi.mock('./beatPlanPhase', () => ({ runBeatPlanPhase: vi.fn() }));
vi.mock('./movementPhase', () => ({ runMovementPhase: vi.fn() }));
vi.mock('./narrativePhase', () => ({ runNarrativePhase: vi.fn() }));
vi.mock('./bookkeeping/runBookkeepingPhase', () => ({ runBookkeepingPhase: vi.fn() }));
vi.mock('./epiloguePhase', () => ({ runEpiloguePhase: vi.fn() }));
vi.mock('../persistence/saveGame', () => ({ saveGameWithRetry: vi.fn() }));
vi.mock('../image/generateSceneImage', () => ({ generateSceneImage: vi.fn() }));
vi.mock('../llm', () => ({ createLLMProvider: vi.fn(() => ({})) }));
vi.mock('../rag', () => ({ createRagService: vi.fn(() => ({})) }));
vi.mock('../image', () => ({ createImageProvider: vi.fn(() => ({})) }));
vi.mock('../notifyMultiplayer', () => ({ notifyMultiplayerGameUpdate: vi.fn() }));

import { executeDmTurn } from './runDmTurn';
import { runBeatPlanPhase } from './beatPlanPhase';
import { runMovementPhase } from './movementPhase';
import { runNarrativePhase } from './narrativePhase';
import { runBookkeepingPhase } from './bookkeeping/runBookkeepingPhase';
import { runEpiloguePhase } from './epiloguePhase';
import { saveGameWithRetry } from '../persistence/saveGame';
import { generateSceneImage } from '../image/generateSceneImage';

function testGame(): GameRecord {
    const sheet = createStarterSheet(0, 'Hero', 'Fighter');
    const game: GameRecord = {
        gameId: 'g1',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [{ slotIndex: 0, name: 'Hero', color: '#f00', isAI: false }],
        connectedSlots: { '0': true },
        connectedAt: { '0': Date.now() },
        dnd: {
            scenarioId: 'tutorial-cave',
            sheets: { '0': sheet },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: [],
            party: { groups: [{ threadId: 'main', memberSlots: [0], visibleThreadIds: ['main'] }] }
        },
        createdAt: 0,
        lastUpdateAt: 1
    };
    ensurePartyLayout(game.dnd);
    return game;
}

function host(): DmTurnHost {
    return {
        env: {} as DmTurnHost['env'],
        broadcastToThread: vi.fn(),
        broadcastGameUpdate: vi.fn(),
        broadcastToGame: vi.fn(),
        rememberGame: vi.fn(),
        runDmTurn: vi.fn()
    };
}

function playerMsg(text: string): ChatMessage {
    return { id: 'm1', t: 1, authorSlot: 0, text, threadId: 'main' };
}

describe('executeDmTurn', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('exits early when batch normalizes to empty', async () => {
        const game = testGame();
        const h = host();
        await executeDmTurn(h, 'g1', 'main', [{ ...playerMsg('ghost'), authorSlot: 99 }], async () => game, game);
        expect(runBeatPlanPhase).not.toHaveBeenCalled();
        expect(h.broadcastToThread).toHaveBeenCalledWith(
            'g1',
            'main',
            expect.objectContaining({ type: 'sessionWorkerWarning' }),
            game
        );
    });

    it('stops after beat plan when beat phase returns done', async () => {
        const game = testGame();
        const h = host();
        vi.mocked(runBeatPlanPhase).mockResolvedValue({ done: true });
        await executeDmTurn(h, 'g1', 'main', [playerMsg('hello')], async () => game, game);
        expect(runMovementPhase).not.toHaveBeenCalled();
        expect(saveGameWithRetry).not.toHaveBeenCalled();
    });

    it('runs phases in order through epilogue', async () => {
        const game = testGame();
        const h = host();
        const order: string[] = [];
        vi.mocked(runBeatPlanPhase).mockImplementation(async () => {
            order.push('beat');
            return {
                done: false,
                threadId: 'main',
                beatPlan: { movement: { status: 'none' }, rolls: [] },
                partyResult: { applied: false, groups: game.dnd.party!.groups }
            };
        });
        vi.mocked(runMovementPhase).mockImplementation(async () => {
            order.push('movement');
            return {
                beatPlan: { movement: { status: 'none' }, rolls: [] },
                movementResolution: {} as never,
                validatedMovement: { status: 'none' },
                movementAlreadyApplied: false,
                resolvedRolls: [],
                rules: [],
                lore: []
            };
        });
        vi.mocked(runNarrativePhase).mockImplementation(async () => {
            order.push('narrative');
            return { narrative: 'The cave echoes.', imagePrompt: undefined };
        });
        vi.mocked(runBookkeepingPhase).mockImplementation(async () => {
            order.push('bookkeeping');
        });
        vi.mocked(runEpiloguePhase).mockImplementation(async () => {
            order.push('epilogue');
        });
        vi.mocked(saveGameWithRetry).mockResolvedValue(undefined);

        await executeDmTurn(h, 'g1', 'main', [playerMsg('hello')], async () => game, game);

        expect(order).toEqual(['beat', 'movement', 'narrative', 'bookkeeping', 'epilogue']);
        expect(h.rememberGame).toHaveBeenCalledWith(game);
        expect(h.broadcastGameUpdate).toHaveBeenCalled();
    });

    it('broadcasts save failure warning without aborting turn completion', async () => {
        const game = testGame();
        const h = host();
        vi.mocked(runBeatPlanPhase).mockResolvedValue({
            done: false,
            threadId: 'main',
            beatPlan: { movement: { status: 'none' }, rolls: [] },
            partyResult: { applied: false, groups: game.dnd.party!.groups }
        });
        vi.mocked(runMovementPhase).mockResolvedValue({
            beatPlan: { movement: { status: 'none' }, rolls: [] },
            movementResolution: {} as never,
            validatedMovement: { status: 'none' },
            movementAlreadyApplied: false,
            resolvedRolls: [],
            rules: [],
            lore: []
        });
        vi.mocked(runNarrativePhase).mockResolvedValue({
            narrative: 'Done.',
            imagePrompt: undefined
        });
        vi.mocked(saveGameWithRetry).mockRejectedValue(new Error('conflict'));

        await executeDmTurn(h, 'g1', 'main', [playerMsg('hello')], async () => game, game);

        expect(h.broadcastToThread).toHaveBeenCalledWith(
            'g1',
            'main',
            expect.objectContaining({
                type: 'sessionWorkerWarning',
                message: expect.stringContaining('saving the game failed')
            }),
            game
        );
        expect(h.broadcastGameUpdate).toHaveBeenCalled();
    });

    it('kicks off scene image generation when narrative includes image prompt', async () => {
        const game = testGame();
        const h = host();
        vi.mocked(runBeatPlanPhase).mockResolvedValue({
            done: false,
            threadId: 'main',
            beatPlan: { movement: { status: 'none' }, rolls: [] },
            partyResult: { applied: false, groups: game.dnd.party!.groups }
        });
        vi.mocked(runMovementPhase).mockResolvedValue({
            beatPlan: { movement: { status: 'none' }, rolls: [] },
            movementResolution: {} as never,
            validatedMovement: { status: 'none' },
            movementAlreadyApplied: false,
            resolvedRolls: [],
            rules: [],
            lore: []
        });
        vi.mocked(runNarrativePhase).mockResolvedValue({
            narrative: 'A torchlit hall.',
            imagePrompt: 'Torchlit stone hall'
        });
        vi.mocked(saveGameWithRetry).mockResolvedValue(undefined);

        await executeDmTurn(h, 'g1', 'main', [playerMsg('look')], async () => game, game);

        expect(generateSceneImage).toHaveBeenCalledWith(
            h,
            'g1',
            'main',
            'Torchlit stone hall',
            game,
            expect.anything()
        );
    });

    it('falls back to map-derived scene art when the party changes rooms without an IMAGE tag', async () => {
        const game = testGame();
        game.dnd.explorationMap = {
            locations: {
                hall: { id: 'hall', label: 'Hall', x: 0, y: 0 },
                crypt: { id: 'crypt', label: 'Crypt', x: 1, y: 0 }
            },
            connections: [],
            positions: { '0': 'hall' },
            exploredBySlot: { '0': ['hall'] }
        };
        const h = host();
        vi.mocked(runBeatPlanPhase).mockResolvedValue({
            done: false,
            threadId: 'main',
            beatPlan: { movement: { status: 'none' }, rolls: [] },
            partyResult: { applied: false, groups: game.dnd.party!.groups }
        });
        vi.mocked(runMovementPhase).mockImplementation(async ctx => {
            ctx.game.dnd.explorationMap!.positions['0'] = 'crypt';
            ctx.game.dnd.explorationMap!.exploredBySlot!['0'] = ['hall', 'crypt'];
            return {
                beatPlan: { movement: { status: 'none' }, rolls: [] },
                movementResolution: {} as never,
                validatedMovement: { status: 'none' },
                movementAlreadyApplied: false,
                resolvedRolls: [],
                rules: [],
                lore: []
            };
        });
        vi.mocked(runNarrativePhase).mockResolvedValue({
            narrative: 'You step into the crypt.',
            imagePrompt: null
        });
        vi.mocked(saveGameWithRetry).mockResolvedValue(undefined);

        await executeDmTurn(h, 'g1', 'main', [playerMsg('go east')], async () => game, game);

        expect(generateSceneImage).toHaveBeenCalledWith(
            h,
            'g1',
            'main',
            expect.stringContaining('Crypt'),
            game,
            expect.anything()
        );
    });
});
