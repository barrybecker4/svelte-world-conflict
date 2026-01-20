/**
 * Shared validation utilities for multiplayer games
 */

/**
 * Interface for any player-like object with a name property
 */
export interface PlayerLike {
    name: string;
    [key: string]: unknown;
}

/**
 * Check if a player name already exists in a list of players (case-insensitive)
 * 
 * @param playerName - The name to check for duplicates
 * @param existingPlayers - Array of existing players
 * @returns The existing player with the duplicate name, or undefined if no duplicate
 */
export function findDuplicatePlayerName(
    playerName: string,
    existingPlayers: PlayerLike[]
): PlayerLike | undefined {
    const normalizedName = playerName.trim().toLowerCase();
    return existingPlayers.find(
        (player) => player.name.trim().toLowerCase() === normalizedName
    );
}

/**
 * Validate that a player name is not a duplicate
 * 
 * @param playerName - The name to validate
 * @param existingPlayers - Array of existing players
 * @returns Object with validation result and error message if invalid
 */
export function validatePlayerNameNotDuplicate(
    playerName: string,
    existingPlayers: PlayerLike[]
): { valid: boolean; error?: string } {
    if (!playerName?.trim()) {
        return {
            valid: false,
            error: 'Player name is required'
        };
    }

    const duplicate = findDuplicatePlayerName(playerName, existingPlayers);
    if (duplicate) {
        return {
            valid: false,
            error: `Player name "${playerName}" is already taken`
        };
    }

    return { valid: true };
}
