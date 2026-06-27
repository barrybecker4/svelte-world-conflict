/**
 * Test helpers for mechanics tests
 * Utilities to create mock game states for testing
 */
import type { GalactopolyGameState } from '../../state/GalactopolyGameState';
import type { GalactopolyGameStateData, Player, GameSettings, TokenType } from '../../entities/gameTypes';
import { GalactopolyGameStateFactory } from '../../state/GalactopolyGameStateFactory';
import { GALACTOPOLY_CONSTANTS } from '../../constants/gameConstants';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';

/**
 * Create a minimal game state for testing
 */
export function createTestGameState(
    options: {
        players?: Player[];
        playerCredits?: Record<number, number>;
        playerProperties?: Record<number, number[]>;
        mortgagedProperties?: number[];
        buildings?: Record<number, any[]>;
        currentPlayerSlot?: number;
        playersInJail?: Record<number, any>;
        getOutOfJailCards?: Record<number, number>;
        settings?: Partial<GameSettings>;
        seed?: string;
    } = {}
): GalactopolyGameState {
    const defaultPlayers: Player[] = options.players || [
        { slotIndex: 0, name: 'Player 1', isAI: false, color: '#ffffff', token: 'rocket' },
        { slotIndex: 1, name: 'Player 2', isAI: false, color: '#cccccc', token: 'star-4' }
    ];

    const defaultSettings: GameSettings = {
        planetsCostMultiple: 1.0,
        fixedLotteryPayout: 500,
        lotteryIncludesFees: false,
        hyperwarpPassingAmount: 200,
        ...options.settings
    };

    // Create initial state using factory
    const state = GalactopolyGameStateFactory.createInitialState(
        'test-game',
        defaultPlayers.map(p => ({
            slotIndex: p.slotIndex,
            type: p.isAI ? 'AI' : 'Set',
            name: p.name,
            defaultName: p.name
        })),
        defaultSettings,
        options.seed || 'test-seed',
        defaultPlayers
    );

    // Override with test-specific values
    if (options.playerCredits) {
        Object.assign(state.state.playerCredits, options.playerCredits);
    }

    if (options.playerProperties) {
        Object.assign(state.state.playerProperties, options.playerProperties);
    }

    if (options.mortgagedProperties) {
        for (const propId of options.mortgagedProperties) {
            state.state.mortgagedProperties.add(propId);
        }
    }

    if (options.buildings) {
        Object.assign(state.state.buildings, options.buildings);
    }

    if (options.currentPlayerSlot !== undefined) {
        state.state.currentPlayerSlot = options.currentPlayerSlot;
    }

    if (options.playersInJail) {
        Object.assign(state.state.playersInJail, options.playersInJail);
    }

    if (options.getOutOfJailCards) {
        Object.assign(state.state.getOutOfJailCards, options.getOutOfJailCards);
    }

    return state;
}

/**
 * Create a player with default values
 */
export function createTestPlayer(
    slotIndex: number,
    name: string = `Player ${slotIndex + 1}`,
    isAI: boolean = false
): Player {
    return {
        slotIndex,
        name,
        isAI,
        color: '#ffffff',
        token: 'rocket' as TokenType
    };
}

/**
 * Create a property ownership scenario
 */
export function createPropertyOwnershipScenario(
    state: GalactopolyGameState,
    playerSlot: number,
    propertyIds: number[]
): void {
    for (const propId of propertyIds) {
        state.addProperty(playerSlot, propId);
    }
}

/**
 * Create a monopoly scenario (player owns all properties of a color)
 */
export function createMonopolyScenario(state: GalactopolyGameState, playerSlot: number, color: string): void {
    const propertiesOfColor = state.state.properties.filter(p => p.color === color);
    for (const prop of propertiesOfColor) {
        state.addProperty(playerSlot, prop.id);
    }
}
