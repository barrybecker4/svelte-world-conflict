/**
 * Factory for creating initial Galactopoly game state
 */
import type { GalactopolyGameStateData, Player, GameSettings, PlayerSlot } from '#lib/game/entities/gameTypes.js';
import { GalactopolyGameState } from './GalactopolyGameState';
import { GALACTOPOLY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { BOARD_LAYOUT, SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '#lib/game/constants/boardLayout.js';
import { PROPERTIES } from '#lib/game/constants/properties.js';
import { shuffleChanceCards } from '#lib/game/constants/chanceCards.js';
import { shuffleSocialAdminCards } from '#lib/game/constants/socialAdminCards.js';
import { createPlayerWithConfig } from '#lib/game/constants/playerConfigs.js';
import { RandomNumberGenerator, logger } from 'multiplayer-framework/shared';
import { normalizeGameSettings } from '#lib/game/utils/normalizeGameSettings.js';

export class GalactopolyGameStateFactory {
    static createInitialState(
        gameId: string,
        playerSlots: PlayerSlot[],
        settings: GameSettings,
        seed?: string,
        existingPlayers?: Player[]
    ): GalactopolyGameState {
        const normalizedSettings = normalizeGameSettings(settings);
        const rngSeed = seed || `galactopoly-${gameId}-${Date.now()}`;
        const rng = new RandomNumberGenerator(rngSeed);

        // Use existing players if provided, otherwise create from slots
        const players: Player[] = existingPlayers ? [...existingPlayers] : [];

        // Create players from slots (either all slots if no existingPlayers, or merge with existingPlayers)
        // If existingPlayers is provided, it contains players who joined open slots
        // We still need to create players from 'Set' and 'AI' slots
        const existingPlayerSlotIndices = new Set(players.map(p => p.slotIndex));
        for (const slot of playerSlots) {
            if (slot.type === 'Set' || slot.type === 'AI') {
                // Only create if not already in existingPlayers
                if (!existingPlayerSlotIndices.has(slot.slotIndex)) {
                    const name = slot.customName || slot.defaultName || slot.name || `Player ${slot.slotIndex + 1}`;
                    const isAI = slot.type === 'AI';
                    players.push(createPlayerWithConfig(name, slot.slotIndex, isAI, slot.difficulty));
                }
            }
        }

        // Initialize player positions (all start at Hyperwarp - position 10)
        const playerPositions: Record<number, number> = {};
        const playerCredits: Record<number, number> = {};
        const playerProperties: Record<number, number[]> = {};
        const buildings: Record<number, any[]> = {};
        const getOutOfJailCards: Record<number, number> = {};

        for (const player of players) {
            playerPositions[player.slotIndex] = 10; // Hyperwarp position
            playerCredits[player.slotIndex] = GALACTOPOLY_CONSTANTS.STARTING_CREDITS;
            playerProperties[player.slotIndex] = [];
            buildings[player.slotIndex] = [];
            getOutOfJailCards[player.slotIndex] = 0;
        }

        // Random property distribution if enabled
        if (normalizedSettings.randomPropertyDistribution && players.length > 0) {
            this.distributePropertiesRandomly(players, playerProperties, rng);
        }

        // Shuffle card decks
        const chanceCards = shuffleChanceCards(rngSeed);
        const socialAdminCards = shuffleSocialAdminCards(rngSeed);

        // Determine turn order: random if enabled, otherwise slot order
        // Default to random if not explicitly set to false
        let firstPlayerSlot: number;
        let turnOrder: number[] | undefined;
        const randomTurnOrderValue = normalizedSettings.randomTurnOrder ?? true; // Default to true if undefined
        const useRandomOrder = randomTurnOrderValue !== false; // true if undefined or true

        if (useRandomOrder && players.length > 0) {
            // Random turn order (default behavior)
            // Shuffle players array to create a random turn order sequence
            const playersCopy = [...players];
            const shuffledPlayers = rng.shuffle(playersCopy);
            turnOrder = shuffledPlayers.map(p => p.slotIndex);
            firstPlayerSlot = turnOrder[0];
        } else {
            // Slot order (creator goes first)
            turnOrder = undefined; // No turn order means use slot order
            firstPlayerSlot = players[0]?.slotIndex ?? 0;
        }

        // Create initial game state data
        const stateData: GalactopolyGameStateData = {
            gameId,
            status: 'ACTIVE',
            players,
            currentPlayerSlot: firstPlayerSlot,
            turnNumber: 1,
            board: BOARD_LAYOUT,
            properties: PROPERTIES,
            playerPositions,
            playerCredits,
            playerProperties,
            mortgagedProperties: new Set(),
            buildings,
            chanceCards,
            socialAdminCards,
            chanceDeckIndex: 0,
            socialAdminDeckIndex: 0,
            playersInJail: {},
            getOutOfJailCards,
            lotteryPool: 0,
            settings: normalizedSettings,
            turnOrder,
            hasRolled: false,
            doublesCount: 0,
            canBuild: false,
            eliminatedPlayers: [],
            disconnectedPlayerSlots: [],
            rngSeed,
            createdAt: Date.now(),
            lastUpdateTime: Date.now(),
            recentMovementReplays: [],
            playerEventHistory: [],
            actionSeq: 0
        };

        return new GalactopolyGameState(stateData);
    }

    /**
     * Distributes all properties randomly and evenly among players
     */
    private static distributePropertiesRandomly(
        players: Player[],
        playerProperties: Record<number, number[]>,
        rng: RandomNumberGenerator
    ): void {
        // Collect all property IDs: regular properties, spaceports, and utilities
        const allPropertyIds: number[] = [
            ...PROPERTIES.map(p => p.id),
            ...SPACEPORT_PROPERTIES.map(sp => sp.id),
            ...UTILITY_PROPERTIES.map(u => u.id)
        ];

        // Shuffle properties using RNG for deterministic randomness
        const shuffledPropertyIds = rng.shuffle([...allPropertyIds]);

        // Distribute properties evenly among players
        const playerCount = players.length;
        for (let i = 0; i < shuffledPropertyIds.length; i++) {
            const propertyId = shuffledPropertyIds[i];
            const playerIndex = i % playerCount;
            const playerSlot = players[playerIndex].slotIndex;
            playerProperties[playerSlot].push(propertyId);
        }
    }
}
