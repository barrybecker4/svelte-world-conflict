/**
 * Client-side storage utilities
 */
import { logger } from 'multiplayer-framework/shared';

const STORAGE_PREFIX = 'galactopoly_';
const CREATOR_KEY = `${STORAGE_PREFIX}creator`;

export interface GameCreatorData {
    playerId: string;
    playerSlotIndex: number;
    playerName: string;
    isCreator?: boolean;
}

export function saveGameCreator(gameId: string, data: GameCreatorData): void {
    try {
        localStorage.setItem(CREATOR_KEY, JSON.stringify({ gameId, ...data }));
    } catch (error) {
        logger.error('Error saving game creator:', error);
        throw new Error(`Failed to save game creator data: ${error instanceof Error ? error.message : String(error)}`);
    }
}

export function loadGameCreator(gameId: string): GameCreatorData | null {
    try {
        const raw = localStorage.getItem(CREATOR_KEY);
        if (!raw) return null;
        const stored = JSON.parse(raw) as { gameId: string } & GameCreatorData;
        if (stored.gameId !== gameId) return null;
        const { gameId: _g, ...data } = stored;
        return data as GameCreatorData;
    } catch (error) {
        logger.error('Error loading game creator:', error);
        throw new Error(`Failed to load game creator data: ${error instanceof Error ? error.message : String(error)}`);
    }
}

export function removeGameCreator(_gameId?: string): void {
    try {
        localStorage.removeItem(CREATOR_KEY);
    } catch (error) {
        logger.error('Error removing game creator:', error);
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

