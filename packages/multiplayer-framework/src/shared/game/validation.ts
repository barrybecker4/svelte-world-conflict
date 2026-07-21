/**
 * Shared validation utilities for multiplayer games
 */

/** Maximum allowed length for a player display name (characters after trim). */
export const PLAYER_NAME_MAX_LENGTH = 40;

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
export function findDuplicatePlayerName(playerName: string, existingPlayers: PlayerLike[]): PlayerLike | undefined {
    const normalizedName = playerName.trim().toLowerCase();
    return existingPlayers.find(player => player.name.trim().toLowerCase() === normalizedName);
}

/**
 * Validate required + max length for a player name (no duplicate check).
 */
export function validatePlayerNameLength(playerName: string): { valid: boolean; error?: string } {
    if (!playerName?.trim()) {
        return {
            valid: false,
            error: 'Player name is required'
        };
    }

    if (playerName.trim().length > PLAYER_NAME_MAX_LENGTH) {
        return {
            valid: false,
            error: `Player name must be ${PLAYER_NAME_MAX_LENGTH} characters or fewer`
        };
    }

    return { valid: true };
}

/**
 * Validate that a player name is required, within max length, and not a duplicate
 *
 * @param playerName - The name to validate
 * @param existingPlayers - Array of existing players
 * @returns Object with validation result and error message if invalid
 */
export function validatePlayerNameNotDuplicate(
    playerName: string,
    existingPlayers: PlayerLike[]
): { valid: boolean; error?: string } {
    const lengthResult = validatePlayerNameLength(playerName);
    if (!lengthResult.valid) {
        return lengthResult;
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
