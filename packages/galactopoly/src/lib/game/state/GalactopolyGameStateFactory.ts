/**
 * Factory for creating initial Galactopoly game state
 */
import type {
    GalactopolyGameStateData,
    Player,
    GameSettings,
    PlayerSlot
} from '$lib/game/entities/gameTypes';
import { GalactopolyGameState } from './GalactopolyGameState';
import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';
import { BOARD_LAYOUT, SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '$lib/game/constants/boardLayout';
import { PROPERTIES } from '$lib/game/constants/properties';
import { shuffleChanceCards } from '$lib/game/constants/chanceCards';
import { shuffleSocialAdminCards } from '$lib/game/constants/socialAdminCards';
import { createPlayerWithConfig } from '$lib/game/constants/playerConfigs';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';

export class GalactopolyGameStateFactory {
    static createInitialState(
        gameId: string,
        playerSlots: PlayerSlot[],
        settings: GameSettings,
        seed?: string,
        existingPlayers?: Player[]
    ): GalactopolyGameState {
        const rngSeed = seed || `galactopoly-${gameId}-${Date.now()}`;
        const rng = new RandomNumberGenerator(rngSeed);

        // Use existing players if provided, otherwise create from slots
        const players: Player[] = existingPlayers ? [...existingPlayers] : [];
        if (!existingPlayers) {
            for (const slot of playerSlots) {
                if (slot.type === 'Set' || slot.type === 'AI') {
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
        if (settings.randomPropertyDistribution && players.length > 0) {
            this.distributePropertiesRandomly(players, playerProperties, rng);
        }

        // Shuffle card decks
        const chanceCards = shuffleChanceCards(rngSeed);
        const socialAdminCards = shuffleSocialAdminCards(rngSeed);

        // Create initial game state data
        const stateData: GalactopolyGameStateData = {
            gameId,
            status: 'ACTIVE',
            players,
            currentPlayerSlot: players[0]?.slotIndex ?? 0,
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
            settings,
            hasRolled: false,
            doublesCount: 0,
            canBuild: false,
            eliminatedPlayers: [],
            rngSeed,
            createdAt: Date.now(),
            lastUpdateTime: Date.now(),
            recentMovementReplays: []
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

