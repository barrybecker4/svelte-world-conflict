/**
 * Client-side storage utilities
 */
import { logger } from 'multiplayer-framework/shared';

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
        logger.error('Error saving game creator:', error);
        throw new Error(`Failed to save game creator data: ${error instanceof Error ? error.message : String(error)}`);
    }
}

export function loadGameCreator(gameId: string): GameCreatorData | null {
    try {
        const data = localStorage.getItem(`${STORAGE_PREFIX}creator:${gameId}`);
        if (!data) {
            return null;
        }
        return JSON.parse(data) as GameCreatorData;
    } catch (error) {
        logger.error('Error loading game creator:', error);
        throw new Error(`Failed to load game creator data: ${error instanceof Error ? error.message : String(error)}`);
    }
}

export function savePlayerName(name: string): void {
    try {
        localStorage.setItem(`${STORAGE_PREFIX}playerName`, name);
    } catch (error) {
        logger.error('Error saving player name:', error);
        throw new Error(`Failed to save player name: ${error instanceof Error ? error.message : String(error)}`);
    }
}

export function loadPlayerName(): string | null {
    try {
        return localStorage.getItem(`${STORAGE_PREFIX}playerName`);
    } catch (error) {
        logger.error('Error loading player name:', error);
        throw new Error(`Failed to load player name: ${error instanceof Error ? error.message : String(error)}`);
    }
}

