import { describe, it, expect } from 'vitest';
import type { GameRecord } from '#lib/server/storage/GameStorage.js';

// Extract the countActivePlayers function for testing
function countActivePlayers(game: GameRecord): number {
    const slots = game.pendingConfiguration?.playerSlots || [];
    
    let count = 0;
    for (const slot of slots) {
        if (!slot || slot.type === 'Off') continue;
        
        if (slot.type === 'Set' || slot.type === 'AI') {
            count++;
        } else if (slot.type === 'Open') {
            const hasPlayer = game.players.some(p => p.slotIndex === slot.slotIndex);
            if (hasPlayer) count++;
        }
    }
    
    return count;
}

describe('open games API player counting', () => {
    it('counts only host when 2 human seats and no AI (playtest case)', () => {
        const game = {
            gameId: 'test',
            status: 'PENDING',
            players: [{ slotIndex: 0, name: 'Host', isAI: false }],
            pendingConfiguration: {
                playerSlots: [
                    { slotIndex: 0, type: 'Set', name: 'Host', customName: '' },
                    { slotIndex: 1, type: 'Open', name: 'Player 2', customName: '' },
                    { slotIndex: 2, type: 'Off', name: 'Off', customName: '' },
                    { slotIndex: 3, type: 'Off', name: 'Off', customName: '' }
                ]
            }
        } as unknown as GameRecord;

        expect(countActivePlayers(game)).toBe(1);
    });

    it('counts host + AI when 1 human + 1 AI configured', () => {
        const game = {
            gameId: 'test',
            status: 'PENDING',
            players: [{ slotIndex: 0, name: 'Host', isAI: false }],
            pendingConfiguration: {
                playerSlots: [
                    { slotIndex: 0, type: 'Set', name: 'Host', customName: '' },
                    { slotIndex: 1, type: 'AI', name: 'AI Player', customName: '' },
                    { slotIndex: 2, type: 'Off', name: 'Off', customName: '' },
                    { slotIndex: 3, type: 'Off', name: 'Off', customName: '' }
                ]
            }
        } as unknown as GameRecord;

        expect(countActivePlayers(game)).toBe(2);
    });

    it('counts host + joiner when both have joined', () => {
        const game = {
            gameId: 'test',
            status: 'PENDING',
            players: [
                { slotIndex: 0, name: 'Host', isAI: false },
                { slotIndex: 1, name: 'Joiner', isAI: false }
            ],
            pendingConfiguration: {
                playerSlots: [
                    { slotIndex: 0, type: 'Set', name: 'Host', customName: '' },
                    { slotIndex: 1, type: 'Open', name: 'Player 2', customName: '' },
                    { slotIndex: 2, type: 'Off', name: 'Off', customName: '' },
                    { slotIndex: 3, type: 'Off', name: 'Off', customName: '' }
                ]
            }
        } as unknown as GameRecord;

        expect(countActivePlayers(game)).toBe(2);
    });
});
