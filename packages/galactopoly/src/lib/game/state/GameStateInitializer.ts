/**
 * Game State Initialization
 * Helper functions for initializing game state data
 */
import type { GalactopolyGameStateData } from '../entities/gameTypes';
import { BOARD_LAYOUT } from '../constants/boardLayout';
import { PROPERTIES } from '../constants/properties';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';

/**
 * Initialize default values for game state data
 * @param state The game state data to initialize
 */
export function initializeDefaultValues(state: GalactopolyGameStateData): void {
    if (!state.players) state.players = [];
    if (!state.board) state.board = BOARD_LAYOUT;
    if (!state.properties) state.properties = PROPERTIES;
    if (!state.playerPositions) state.playerPositions = {};
    if (!state.playerCredits) state.playerCredits = {};
    if (!state.playerProperties) state.playerProperties = {};
    // Ensure mortgagedProperties is always a Set (convert from array if needed)
    if (!state.mortgagedProperties || Array.isArray(state.mortgagedProperties)) {
        state.mortgagedProperties = Array.isArray(state.mortgagedProperties)
            ? new Set(state.mortgagedProperties)
            : new Set();
    }
    if (!state.buildings) state.buildings = {};
    if (!state.playersInJail) state.playersInJail = {};
    if (!state.getOutOfJailCards) state.getOutOfJailCards = {};
    if (!state.eliminatedPlayers) state.eliminatedPlayers = [];
    if (!state.disconnectedPlayerSlots) state.disconnectedPlayerSlots = [];
    if (!state.lotteryPool) state.lotteryPool = 0;
    if (!state.hasRolled) state.hasRolled = false;
    if (!state.doublesCount) state.doublesCount = 0;
    if (!state.canBuild) state.canBuild = false;
    if (!state.recentMovementReplays) state.recentMovementReplays = [];
    if (!state.playerEventHistory) state.playerEventHistory = [];
    if (!state.negativeCreditsTimer) state.negativeCreditsTimer = {};
    if (!state.pendingTrades) state.pendingTrades = [];
}

/**
 * Initialize RNG for game state
 * @param state The game state data
 * @returns The initialized RandomNumberGenerator
 */
export function initializeRNG(state: GalactopolyGameStateData): RandomNumberGenerator {
    if (state.rngSeed && state.rngState) {
        return new RandomNumberGenerator(state.rngSeed, state.rngState);
    } else if (state.rngSeed) {
        return new RandomNumberGenerator(state.rngSeed);
    } else {
        state.rngSeed = `galactopoly-${Date.now()}`;
        return new RandomNumberGenerator(state.rngSeed);
    }
}
