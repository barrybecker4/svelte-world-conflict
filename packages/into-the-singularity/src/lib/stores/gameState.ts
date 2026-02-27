// Reactive game state store

import { writable, get, type Writable } from 'svelte/store';
import type { GameState, Company, MacroState, GameStateData } from '$lib/game/types';
import { deserializeGameState } from '$lib/game/state/gameStateDeserializer';

// Main game state store
export const gameState: Writable<GameState | null> = writable(null);

// Helper stores for easy access to nested state
export const currentCompany: Writable<Company | null> = writable(null);
export const macroState: Writable<MacroState | null> = writable(null);

// Store for playerId to determine which company to show
let currentPlayerId: string | null = null;

/**
 * Set the current player ID (used to determine which company to show)
 */
export function setCurrentPlayerId(playerId: string | null): void {
    currentPlayerId = playerId;
    // Update currentCompany if gameState is already loaded
    const state = get(gameState);
    if (state) {
        updateCurrentCompany(state);
    }
}

/**
 * Initialize game state store
 */
export function initializeGameState(state: GameStateData | GameState, playerId?: string | null): void {
    if (playerId !== undefined) {
        currentPlayerId = playerId;
    }
    const deserialized = deserializeGameState(state);
    gameState.set(deserialized);
    updateDerivedStores(deserialized);
}

/**
 * Update game state (called when simulation ticks or WebSocket updates).
 * Preserves the fuller macro history when the incoming update has fewer entries (e.g. WebSocket
 * broadcast trims to ~100 while tick returns full 200). Prevents charts from flipping between
 * 3, 4, and 5 data points for "Last 5 Years".
 * Similarly preserves the fuller event log when incoming has fewer (WebSocket broadcasts
 * only last 30 entries). Prevents Events page from flipping between long and short lists.
 */
export function updateGameState(state: GameState | GameStateData, playerId?: string | null): void {
    if (playerId !== undefined) {
        currentPlayerId = playerId;
    }
    const deserialized = deserializeGameState(state);
    const current = get(gameState);
    if (
        current?.macroHistory &&
        deserialized.macroHistory &&
        current.macroHistory.length > deserialized.macroHistory.length
    ) {
        deserialized.macroHistory = current.macroHistory;
    }
    if (
        current?.eventLog &&
        deserialized.eventLog &&
        current.eventLog.length > deserialized.eventLog.length
    ) {
        deserialized.eventLog = current.eventLog;
    }
    gameState.set(deserialized);
    updateDerivedStores(deserialized);
}

/**
 * Update current company based on playerId
 */
function updateCurrentCompany(state: GameState): void {
    if (currentPlayerId) {
        // Find player's company by founderId
        const playerCompany = Array.from(state.companies.values()).find(c => c.founderId === currentPlayerId);
        if (playerCompany) {
            currentCompany.set(playerCompany);
            return;
        }
    }
    // Fallback to first company if no playerId or player's company not found
    const firstCompany = Array.from(state.companies.values())[0] || null;
    currentCompany.set(firstCompany);
}

/**
 * Update derived stores from main game state
 */
function updateDerivedStores(state: GameState): void {
    updateCurrentCompany(state);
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
        day: 'numeric'
    });
}
