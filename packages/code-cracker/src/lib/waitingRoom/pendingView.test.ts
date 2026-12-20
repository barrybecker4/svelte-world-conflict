import { describe, expect, it } from 'vitest';
import { releasePendingNamedSeat } from 'multiplayer-framework/server';
import {
    countActivePlayers,
    countOpenSlots,
    countTotalActiveSlots
} from '../../../../shared-ui/src/utils/slotUtils';
import { createInitialCodeCracker } from '#lib/game/logic.js';
import type { GameRecord, Player } from '#lib/game/types.js';
import {
    codeCrackerRematchWaitingText,
    codeCrackerSlotLabel,
    creatorRecordWithHostFlag,
    toWaitingRoomPending,
    type CodeCrackerWaitingGame,
    waitingRoomSettingsText
} from './pendingView';

function makePending(players: Player[], hostSlotIndex = 0): GameRecord {
    const now = 1_000_000;
    return {
        gameId: 'g1',
        status: 'PENDING',
        players,
        codeCracker: createInitialCodeCracker(
            { positions: 4, numColors: 6, scoringMode: 'easy', maxGuesses: 10 },
            players.filter(p => p.role === 'guesser').map(p => p.slotIndex)
        ),
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        hostSlotIndex,
        masterSlotIndex: hostSlotIndex
    };
}

const host: Player = {
    slotIndex: 0,
    name: 'Host',
    color: '#ef4444',
    isAI: false,
    role: 'master'
};

const openGuesser: Player = {
    slotIndex: 1,
    name: '',
    color: '#3b82f6',
    isAI: false,
    role: 'guesser'
};

describe('toWaitingRoomPending', () => {
    it('keeps the public room code on the waiting-room view', () => {
        const view = toWaitingRoomPending({ ...makePending([host, openGuesser]), roomCode: 'ABCD' });
        expect(view.roomCode).toBe('ABCD');
    });

    it('exposes empty seats as open slots for the shared Start Anyway button', () => {
        const view = toWaitingRoomPending(makePending([host, openGuesser]));

        expect(countOpenSlots(view)).toBe(1);
        expect(countActivePlayers(view)).toBe(1);
        expect(countTotalActiveSlots(view)).toBe(2);
        expect(view.pendingConfiguration.playerSlots.map(slot => slot.type)).toEqual(['Set', 'Open']);
        expect(view.players.map(player => player.slotIndex)).toEqual([0]);
        expect(view.roomCode).toBeUndefined();
        expect(view.pendingConfiguration.settings).toMatchObject({
            positions: 4,
            numColors: 6,
            scoringMode: 'easy',
            maxGuesses: 10
        });
    });

    it('keeps seated humans and AI out of the open-slot count', () => {
        const view = toWaitingRoomPending(
            makePending([
                host,
                { ...openGuesser, name: 'G1' },
                {
                    slotIndex: 2,
                    name: 'AI (Medium)',
                    color: '#22c55e',
                    isAI: true,
                    aiDifficulty: 'medium',
                    role: 'guesser'
                }
            ])
        );

        expect(countOpenSlots(view)).toBe(0);
        expect(countActivePlayers(view)).toBe(3);
        expect(view.pendingConfiguration.playerSlots.map(slot => slot.type)).toEqual([
            'Set',
            'Human',
            'AI'
        ]);
    });
});

describe('codeCrackerSlotLabel', () => {
    it('names the master seat and guesser seats', () => {
        const game = { masterSlotIndex: 0 };
        expect(codeCrackerSlotLabel(0, game)).toBe('Master');
        expect(codeCrackerSlotLabel(1, game)).toBe('Guesser 1');
    });

    it('numbers guessers in seat order when the Master is not the first seat', () => {
        const game = { masterSlotIndex: 2 };
        expect([0, 1, 2, 3, 4].map(i => codeCrackerSlotLabel(i, game))).toEqual([
            'Guesser 1',
            'Guesser 2',
            'Master',
            'Guesser 3',
            'Guesser 4'
        ]);
    });
});

describe('creatorRecordWithHostFlag', () => {
    it('marks the host so the shared shell shows Start Anyway', () => {
        const record = creatorRecordWithHostFlag(
            { playerId: '0', playerSlotIndex: 0, playerName: 'Host' },
            0
        );
        expect(record).toMatchObject({ isCreator: true, playerSlotIndex: 0 });
    });

    it('does not mark a joiner as the host', () => {
        const record = creatorRecordWithHostFlag(
            { playerId: '1', playerSlotIndex: 1, playerName: 'G1' },
            0
        );
        expect(record).toMatchObject({ playerSlotIndex: 1 });
        expect(record && 'isCreator' in record ? record.isCreator : undefined).not.toBe(true);
    });
});

describe('releasePendingNamedSeat', () => {
    it('clears a seated human and leaves the slot in the roster', () => {
        const game = makePending([host, { ...openGuesser, name: 'G1' }]);
        const result = releasePendingNamedSeat(game, 1, 2_000_000);
        expect(result.kind).toBe('update');
        if (result.kind !== 'update') return;
        expect(result.game.players).toHaveLength(2);
        expect(result.game.players[1]).toMatchObject({ slotIndex: 1, name: '', isAI: false, role: 'guesser' });
        expect(result.game.lastUpdateAt).toBe(2_000_000);
        expect(game.players[1].name).toBe('G1');
    });

    it('refuses to clear an empty seat or a started game', () => {
        const pending = makePending([host, openGuesser]);
        expect(releasePendingNamedSeat(pending, 1).kind).toBe('invalid');
        expect(releasePendingNamedSeat({ ...pending, status: 'ACTIVE' }, 0).kind).toBe('invalid');
    });
});

describe('codeCrackerRematchWaitingText', () => {
    const rematch = (overrides: Partial<CodeCrackerWaitingGame> = {}): CodeCrackerWaitingGame => ({
        status: 'PENDING',
        hostSlotIndex: 0,
        masterSlotIndex: 0,
        rematchArrivedSlots: [1],
        masterReservedFor: 'Mia',
        players: [{ slotIndex: 1, name: 'Gus' }],
        pendingConfiguration: {
            playerSlots: [
                { slotIndex: 0, type: 'Open' },
                { slotIndex: 1, type: 'Human', name: 'Gus' }
            ],
            settings: createInitialCodeCracker({}, [1]).options
        },
        ...overrides
    });

    it('tells guessers the rematch waits on the named Master', () => {
        expect(codeCrackerRematchWaitingText(rematch())).toMatch(/^Waiting for Mia \(the Master\) to rejoin\./);
    });

    it('falls back to "the Master" when no name is reserved', () => {
        expect(codeCrackerRematchWaitingText(rematch({ masterReservedFor: undefined }))).toMatch(
            /^Waiting for the Master to rejoin/
        );
    });

    it('uses the generic copy once the Master is back or is an AI', () => {
        expect(codeCrackerRematchWaitingText(rematch({ rematchArrivedSlots: [1, 0] }))).toMatch(/^Rematch starts/);
        const aiMaster = rematch();
        aiMaster.pendingConfiguration.playerSlots[0] = { slotIndex: 0, type: 'AI', name: 'AI (Easy)' };
        expect(codeCrackerRematchWaitingText(aiMaster)).toMatch(/^Rematch starts/);
    });
});

describe('toWaitingRoomPending masterReservedFor', () => {
    it('carries the absent Master reservation from a rematch lobby', () => {
        const game = makePending(
            [
                { slotIndex: 0, name: '', color: '#f00', isAI: false, role: 'master' },
                { slotIndex: 1, name: 'Gus', color: '#0f0', isAI: false, role: 'guesser' }
            ],
            1
        );
        game.masterSlotIndex = 0;
        game.pendingConfiguration = {
            playerSlots: [
                { slotIndex: 0, type: 'Open', reservedFor: 'Mia' },
                { slotIndex: 1, type: 'Set', name: 'Gus' }
            ]
        };
        expect(toWaitingRoomPending(game).masterReservedFor).toBe('Mia');
    });
});

describe('waitingRoomSettingsText', () => {
    it('includes the auto-score timer and AI think delay', () => {
        expect(
            waitingRoomSettingsText({
                positions: 4,
                numColors: 4,
                scoringMode: 'traditional',
                consistencyCheck: false,
                maxGuesses: 12,
                autoScoreSeconds: 10,
                aiThinkDelaySeconds: 2
            })
        ).toBe('4 pegs · 4 colors · traditional scoring · 12 guesses · auto-score after 10s · AI think delay 2s');
    });

    it('labels easy mode as enhanced scoring and mentions consistency check when on', () => {
        expect(
            waitingRoomSettingsText({
                positions: 4,
                numColors: 6,
                scoringMode: 'easy',
                consistencyCheck: true,
                maxGuesses: 10,
                autoScoreSeconds: 8,
                aiThinkDelaySeconds: 1
            })
        ).toBe(
            '4 pegs · 6 colors · enhanced scoring · 10 guesses · auto-score after 8s · AI think delay 1s · consistency check'
        );
    });

    it('falls back when settings are missing', () => {
        expect(waitingRoomSettingsText(null)).toBe('Default rules');
    });
});
