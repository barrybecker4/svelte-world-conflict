/**
 * Client-side storage utilities
 */
const STORAGE_PREFIX = 'galactopoly_';

export interface GameCreatorData {
    playerId: string;
    playerSlotIndex: number;
    playerName: string;
    isCreator?: boolean;
}

export function saveGameCreator(gameId: string, data: GameCreatorData): void {
    try {
        localStorage.setItem(`${STORAGE_PREFIX}creator:${gameId}`, JSON.stringify(data));
    } catch (error) {
        console.error('Error saving game creator:', error);
    }
}

export function loadGameCreator(gameId: string): GameCreatorData | null {
    try {
        const data = localStorage.getItem(`${STORAGE_PREFIX}creator:${gameId}`);
        return data ? JSON.parse(data) : null;
    } catch (error) {
        console.error('Error loading game creator:', error);
        return null;
    }
}

export function savePlayerName(name: string): void {
    try {
        localStorage.setItem(`${STORAGE_PREFIX}playerName`, name);
    } catch (error) {
        console.error('Error saving player name:', error);
    }
}

export function loadPlayerName(): string | null {
    try {
        return localStorage.getItem(`${STORAGE_PREFIX}playerName`);
    } catch (error) {
        console.error('Error loading player name:', error);
        return null;
    }
}

