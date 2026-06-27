/**
 * Game State Serialization
 * Helper functions for serializing and deserializing game state
 */
import type { GalactopolyGameStateData } from '../entities/gameTypes';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';

/**
 * Prepare game state data for JSON serialization
 * Converts Sets to Arrays and saves RNG state
 * @param state The game state data
 * @param rng The random number generator
 * @returns JSON-serializable object
 */
export function serializeGameState(state: GalactopolyGameStateData, rng: RandomNumberGenerator): any {
    const json: any = { ...state };
    // Convert Set to Array for JSON serialization
    if (json.mortgagedProperties instanceof Set) {
        json.mortgagedProperties = Array.from(json.mortgagedProperties);
    }
    // Save RNG state - getState() returns { seed, state }, we need to save them separately
    const rngState = rng.getState();
    json.rngSeed = rngState.seed;
    json.rngState = rngState.state;
    return json;
}

/**
 * Deserialize game state data from JSON
 * Converts Arrays back to Sets
 * @param data The JSON data
 * @returns Prepared game state data
 */
export function deserializeGameState(data: GalactopolyGameStateData | any): GalactopolyGameStateData {
    const copy: GalactopolyGameStateData = { ...data };
    if (copy.mortgagedProperties && Array.isArray(copy.mortgagedProperties)) {
        copy.mortgagedProperties = new Set(copy.mortgagedProperties);
    } else if (!(copy.mortgagedProperties instanceof Set)) {
        copy.mortgagedProperties = new Set();
    }
    return copy;
}
