import { describe, it, expect, vi } from 'vitest';
import { computeGameStatusAndType, buildPlayerSetups } from '../newGameRouteLogic';
import type { PlayerRecord, PlayerSlot, PlayerSetup } from '#lib/game/types.js';

vi.mock('#lib/game/ai/aiSetup.js', () => ({
    getRandomAISetup: (companyName: string, difficulty: string) =>
        ({
            companyName,
            industry: 'ai_ml',
            location: 'san_francisco',
            startingTier: 'small',
            _mockDifficulty: difficulty
        }) as PlayerSetup
}));

const baseSetup: PlayerSetup = {
    companyName: 'Human Co',
    industry: 'ai_ml',
    location: 'san_francisco',
    startingTier: 'small'
};

describe('computeGameStatusAndType', () => {
    it('is PENDING and MULTIPLAYER when any slot is Open', () => {
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'Set', name: 'A' },
            { slotIndex: 1, type: 'Open', name: '' }
        ];
        expect(computeGameStatusAndType(slots)).toEqual({ gameStatus: 'PENDING', gameType: 'MULTIPLAYER' });
    });

    it('is ACTIVE and AI when all filled and at least one AI', () => {
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'Set', name: 'A' },
            { slotIndex: 1, type: 'AI', name: 'Bot', difficulty: 'hard' }
        ];
        expect(computeGameStatusAndType(slots)).toEqual({ gameStatus: 'ACTIVE', gameType: 'AI' });
    });

    it('is ACTIVE and MULTIPLAYER when all Set (no Open, no AI)', () => {
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'Set', name: 'A' },
            { slotIndex: 1, type: 'Set', name: 'B' }
        ];
        expect(computeGameStatusAndType(slots)).toEqual({ gameStatus: 'ACTIVE', gameType: 'MULTIPLAYER' });
    });
});

describe('buildPlayerSetups', () => {
    it('sets slot 0 to creator setup and adds AI setups for AI players', () => {
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'Set', name: 'You' },
            { slotIndex: 1, type: 'AI', name: 'Rival', difficulty: 'hard' }
        ];
        const players: PlayerRecord[] = [
            { playerId: 'p0', name: 'You', isAI: false, joinedAt: 0, slotIndex: 0 },
            { playerId: 'p1', name: 'Rival', isAI: true, joinedAt: 0, slotIndex: 1 }
        ];
        const map = buildPlayerSetups(slots, baseSetup, players);
        expect(map.get(0)).toBe(baseSetup);
        const aiSetup = map.get(1);
        expect(aiSetup).toBeDefined();
        expect(aiSetup!.companyName).toBe('Rival');
        expect((aiSetup as PlayerSetup & { _mockDifficulty?: string })._mockDifficulty).toBe('hard');
    });

    it('uses default AI label when player name and slot name are missing', () => {
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'Set', name: 'You' },
            { slotIndex: 1, type: 'AI', difficulty: 'medium' }
        ];
        const players: PlayerRecord[] = [
            { playerId: 'p0', name: 'You', isAI: false, joinedAt: 0, slotIndex: 0 },
            { playerId: 'p1', name: '', isAI: true, joinedAt: 0, slotIndex: 1 }
        ];
        const map = buildPlayerSetups(slots, baseSetup, players);
        expect(map.get(1)?.companyName).toBe('AI Company 2');
    });

    it('does not add setups for human players beyond slot 0', () => {
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'Set', name: 'A' },
            { slotIndex: 1, type: 'Set', name: 'B' }
        ];
        const players: PlayerRecord[] = [
            { playerId: 'p0', name: 'A', isAI: false, joinedAt: 0, slotIndex: 0 },
            { playerId: 'p1', name: 'B', isAI: false, joinedAt: 0, slotIndex: 1 }
        ];
        const map = buildPlayerSetups(slots, baseSetup, players);
        expect(map.size).toBe(1);
        expect(map.has(1)).toBe(false);
    });
});
