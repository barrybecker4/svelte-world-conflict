// Reactive game state store

import { writable, type Writable } from 'svelte/store';
import type { GameState, Company, MacroState, GameStateData } from '$lib/game/types';
import { deserializeGameState } from '$lib/game/gameStateDeserializer';

// Main game state store
export const gameState: Writable<GameState | null> = writable(null);

// Helper stores for easy access to nested state
export const currentCompany: Writable<Company | null> = writable(null);
export const macroState: Writable<MacroState | null> = writable(null);

/**
 * Initialize game state store
 */
export function initializeGameState(state: GameStateData | GameState): void {
    const deserialized = deserializeGameState(state);
    gameState.set(deserialized);
    updateDerivedStores(deserialized);
}

/**
 * Update game state (called when simulation ticks or WebSocket updates)
 */
export function updateGameState(state: GameState | GameStateData): void {
    const deserialized = deserializeGameState(state);
    gameState.set(deserialized);
    updateDerivedStores(deserialized);
}

/**
 * Update derived stores from main game state
 */
function updateDerivedStores(state: GameState): void {
    // Get first company (for Phase 1 single-player)
    const firstCompany = Array.from(state.companies.values())[0] || null;
    currentCompany.set(firstCompany);
    macroState.set(state.macro);
}

/**
 * Get company by ID
 */
export function getCompany(state: GameState, companyId: string): Company | null {
    return state.companies.get(companyId) || null;
}

/**
 * Get current date as formatted string
 * Handles both Date objects and date strings (for defensive programming)
 */
export function formatGameDate(date: Date | string): string {
    const dateObj = date instanceof Date ? date : new Date(date);
    if (isNaN(dateObj.getTime())) {
        return 'Invalid Date';
    }
    return dateObj.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
    });
}
