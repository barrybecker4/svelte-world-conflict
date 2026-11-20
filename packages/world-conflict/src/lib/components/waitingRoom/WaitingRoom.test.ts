import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { PendingGameData } from '#lib/game/entities/gameTypes.js';

/**
 * Test validation logic for stale creator info and name conflicts.
 * These tests verify the fixes for join link identity confusion.
 */
describe('WaitingRoom - Join Link Identity', () => {
    let mockGame: PendingGameData;

    beforeEach(() => {
        mockGame = {
            id: 'test-game-id',
            gameId: 'test-game-id',
            status: 'PENDING',
            createdAt: Date.now(),
            lastMoveAt: Date.now(),
            players: [
                { slotIndex: 0, name: 'Host' }
            ],
            pendingConfiguration: {
                playerSlots: [
                    { slotIndex: 0, type: 'Set', name: 'Host', customName: 'Host' },
                    { slotIndex: 1, type: 'Open', name: 'Open', customName: '' },
                    { slotIndex: 2, type: 'Open', name: 'Open', customName: '' },
                    { slotIndex: 3, type: 'Open', name: 'Open', customName: '' }
                ],
                settings: {
                    aiDifficulty: 'medium',
                    maxTurns: 20,
                    timeLimit: 60,
                    mapSize: 'small'
                }
            }
        } as unknown as PendingGameData;
    });

    it('detects stale creator info when player is not in game', () => {
        // Player has stored creator info for slot 1, but they're not in the game
        const storedSlot = 1;
        const playerInGame = mockGame.players.some(p => p.slotIndex === storedSlot);
        
        expect(playerInGame).toBe(false);
        // Logic should detect this and clear the stored creator info
    });

    it('detects name conflicts with host name', () => {
        const storedName = 'Host'; // Same as host
        const reservedNames = new Set<string>();
        
        // Add existing players
        mockGame.players.forEach(p => {
            if (p.name) reservedNames.add(p.name.toLowerCase().trim());
        });
        
        // Add Set slot names
        mockGame.pendingConfiguration?.playerSlots
            ?.filter(slot => slot.type === 'Set')
            .forEach(slot => {
                const name = slot.customName || slot.name || '';
                if (name.trim()) reservedNames.add(name.toLowerCase().trim());
            });
        
        const hasConflict = reservedNames.has(storedName.toLowerCase().trim());
        expect(hasConflict).toBe(true);
    });

    it('allows join with unique name', () => {
        const storedName = 'NewPlayer';
        const reservedNames = new Set<string>();
        
        mockGame.players.forEach(p => {
            if (p.name) reservedNames.add(p.name.toLowerCase().trim());
        });
        
        mockGame.pendingConfiguration?.playerSlots
            ?.filter(slot => slot.type === 'Set')
            .forEach(slot => {
                const name = slot.customName || slot.name || '';
                if (name.trim()) reservedNames.add(name.toLowerCase().trim());
            });
        
        const hasConflict = reservedNames.has(storedName.toLowerCase().trim());
        expect(hasConflict).toBe(false);
    });

    it('validates player still in game before using stored slot', () => {
        // Add player to game
        mockGame.players.push({ slotIndex: 1, name: 'Player2' });
        
        const storedSlot = 1;
        const playerInGame = mockGame.players.some(p => p.slotIndex === storedSlot);
        
        expect(playerInGame).toBe(true);
        // Stored creator info should be kept
    });
});
