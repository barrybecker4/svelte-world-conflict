import { describe, expect, it } from 'vitest';
import { createInitialCodeCracker } from './logic';
import { PLAYER_COLORS } from './constants';
import type { GameRecord, Player } from './types';
import { createRematchRecord } from './rematch';
import { canStartAnyway } from './startFromLobby';
import { countOpenSlots } from '../../../../shared-ui/src/utils/slotUtils';
import { toWaitingRoomPending } from '../waitingRoom/pendingView';

function completedSource(overrides: Partial<GameRecord> = {}): GameRecord {
    const now = 1000;
    const players: Player[] = [
        {
            slotIndex: 0,
            name: 'Barry',
            color: PLAYER_COLORS[0],
            isAI: false,
            role: 'master'
        },
        {
            slotIndex: 1,
            name: 'AI (Medium)',
            color: PLAYER_COLORS[1],
            isAI: true,
            role: 'guesser',
            aiDifficulty: 'medium'
        },
        {
            slotIndex: 2,
            name: 'hoho',
            color: PLAYER_COLORS[2],
            isAI: false,
            role: 'guesser'
        },
        {
            slotIndex: 3,
            name: 'AI (Medium)',
            color: PLAYER_COLORS[3],
            isAI: true,
            role: 'guesser',
            aiDifficulty: 'medium'
        },
        {
            slotIndex: 4,
            name: 'AI (Easy)',
            color: PLAYER_COLORS[4],
            isAI: true,
            role: 'guesser',
            aiDifficulty: 'easy'
        }
    ];
    return {
        gameId: 'old',
        status: 'COMPLETED',
        hostSlotIndex: 0,
        masterSlotIndex: 0,
        players,
        codeCracker: createInitialCodeCracker(
            { positions: 4, numColors: 6, scoringMode: 'easy', maxGuesses: 10 },
            [1, 2, 3, 4]
        ),
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        ...overrides
    };
}

describe('createRematchRecord', () => {
    it('gives the initiating guesser hosting without moving the absent Master', () => {
        const rematch = createRematchRecord(completedSource(), 'cc-next', 2000, 2);
        expect(rematch.hostSlotIndex).toBe(2);
        expect(rematch.masterSlotIndex).toBe(0);
        expect(canStartAnyway(rematch)).toBe(false);
        expect(rematch.players[0]).toMatchObject({ role: 'master', name: '' });
        expect(rematch.players[2]).toMatchObject({ role: 'guesser', name: 'hoho' });
    });

    it('opens absent human seats so the lobby can show Join', () => {
        const rematch = createRematchRecord(completedSource(), 'cc-next', 2000, 0);

        expect(rematch.status).toBe('PENDING');
        expect(rematch.players.map(p => p.name)).toEqual([
            'Barry',
            'AI (Medium)',
            '',
            'AI (Medium)',
            'AI (Easy)'
        ]);
        expect(rematch.players[2]?.role).toBe('guesser');
        expect(rematch.rematchArrivedSlots).toEqual([0]);
        expect(rematch.pendingConfiguration?.playerSlots).toEqual([
            { slotIndex: 0, type: 'Set', name: 'Barry' },
            { slotIndex: 1, type: 'AI', name: 'AI (Medium)', difficulty: 'medium' },
            { slotIndex: 2, type: 'Open', reservedFor: 'hoho' },
            { slotIndex: 3, type: 'AI', name: 'AI (Medium)', difficulty: 'medium' },
            { slotIndex: 4, type: 'AI', name: 'AI (Easy)', difficulty: 'easy' }
        ]);

        const waiting = toWaitingRoomPending(rematch);
        expect(countOpenSlots(waiting)).toBe(1);
        // Lobby joinMode=single shows Join when any seat has an empty name.
        expect(rematch.players.some(p => !p.name.trim())).toBe(true);
    });

    it('auto-starts human+AI rematches with no absent peers', () => {
        const rematch = createRematchRecord(
            completedSource({
                players: [
                    {
                        slotIndex: 0,
                        name: 'Barry',
                        color: PLAYER_COLORS[0],
                        isAI: false,
                        role: 'master'
                    },
                    {
                        slotIndex: 1,
                        name: 'AI (Medium)',
                        color: PLAYER_COLORS[1],
                        isAI: true,
                        role: 'guesser',
                        aiDifficulty: 'medium'
                    }
                ]
            }),
            'cc-solo',
            2000,
            0
        );
        expect(rematch.status).toBe('ACTIVE');
        expect(rematch.rematchArrivedSlots).toBeUndefined();
    });
});
