/**
 * Pure validation functions for waiting room join logic.
 * Extracted to enable testing without component dependencies.
 */

import type { PendingGameData } from '#lib/game/entities/gameTypes.js';
import type { GameCreatorInfo } from './clientStorage.js';

export interface ValidationResult {
    isValid: boolean;
    shouldClearCreatorInfo: boolean;
    shouldClearPlayerName: boolean;
    errorMessage?: string;
}

/**
 * Validate stored creator info against current game state.
 * Returns true if the stored info should be cleared (is stale).
 */
export function validateStoredCreator(
    game: PendingGameData | null,
    creatorInfo: GameCreatorInfo | null
): ValidationResult {
    if (!game || !creatorInfo) {
        return { isValid: true, shouldClearCreatorInfo: false, shouldClearPlayerName: false };
    }

    const storedSlot = creatorInfo.playerSlotIndex;

    // Check if player with this slot is actually in the game
    const playerInGame = game.players?.some(p => p.slotIndex === storedSlot);

    if (!playerInGame) {
        // Player not in game - stale creator info
        return {
            isValid: false,
            shouldClearCreatorInfo: true,
            shouldClearPlayerName: false,
            errorMessage: 'Stored player data is outdated'
        };
    }

    // If claiming to be creator, verify this matches a 'Set' slot (host slot)
    if (creatorInfo.isCreator) {
        const isHostSlot = game.pendingConfiguration?.playerSlots?.some(
            slot => slot.slotIndex === storedSlot && slot.type === 'Set'
        );

        if (!isHostSlot) {
            // Claiming to be creator but not in a host slot - suspicious
            // This handles the case where someone opens a join link with leftover
            // creator info that points to a slot the actual host now occupies
            return {
                isValid: false,
                shouldClearCreatorInfo: true,
                shouldClearPlayerName: false,
                errorMessage: 'You are not the creator of this game'
            };
        }
    }

    return { isValid: true, shouldClearCreatorInfo: false, shouldClearPlayerName: false };
}

/**
 * Check if stored player name conflicts with reserved names (host or existing players).
 */
export function validatePlayerName(
    game: PendingGameData | null,
    playerName: string,
    currentPlayerId: number | null
): ValidationResult {
    if (!game || !playerName || currentPlayerId !== null) {
        // Not joining, or no name to check
        return { isValid: true, shouldClearCreatorInfo: false, shouldClearPlayerName: false };
    }

    const reservedNames = new Set<string>();

    // Add existing players' names
    game.players?.forEach(p => {
        if (p.name) reservedNames.add(p.name.toLowerCase().trim());
    });

    // Add 'Set' slot names (host)
    game.pendingConfiguration?.playerSlots
        ?.filter(slot => slot.type === 'Set')
        .forEach(slot => {
            const name = slot.customName || slot.name || '';
            if (name.trim()) reservedNames.add(name.toLowerCase().trim());
        });

    // Check if stored name is reserved
    if (reservedNames.has(playerName.toLowerCase().trim())) {
        return {
            isValid: false,
            shouldClearCreatorInfo: false,
            shouldClearPlayerName: true,
            errorMessage: `Name "${playerName}" is already taken. Please choose a different name.`
        };
    }

    return { isValid: true, shouldClearCreatorInfo: false, shouldClearPlayerName: false };
}
