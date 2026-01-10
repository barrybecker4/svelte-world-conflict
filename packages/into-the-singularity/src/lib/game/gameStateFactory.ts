// Factory for creating initial game state

import { v4 as uuidv4 } from 'uuid';
import type { GameState, GameConfiguration, PlayerSetup, MacroState, PlayerSlot, PlayerRecord } from './types';
import { TimeControlImpl } from './TimeControl';
import { createCompany } from './companyInit';
import { BLACK_SWAN_EVENTS } from './eventCatalog';

/**
 * Create initial macro state with default values
 */
function createInitialMacroState(config: GameConfiguration): MacroState {
    return {
        // Economic
        gdpGrowthRate: 0.025, // 2.5% default
        inflationRate: 0.03, // 3% default
        interestRate: 0.05, // 5% default
        unemploymentRate: 0.05, // 5% default
        debtToGdp: 1.0, // 100% default
        laborForce: 160_000_000, // US labor force approximation

        // Markets
        assetPrices: {
            stockIndex: config.initialAssetPrices.stockIndex,
            bondIndex: config.initialAssetPrices.bondIndex,
            gold: config.initialAssetPrices.goldPerOz,
            bitcoin: config.initialAssetPrices.bitcoinPrice,
            realEstate: config.initialAssetPrices.realEstateIndex,
        },
        marketSentiment: 0.5, // Neutral
        fearIndex: 0.2, // Low fear

        // Monetary
        monetaryStandard: 'fiat',
        fiatConfidence: 95,
        bitcoinAdoption: 1,
        btcDeflationRate: 0,
        cumulativeInflation: 0,
        yearsOnBtcStandard: 0,

        // Tech
        achievedMilestones: [],
        globalAIPopulation: {
            total: 0,
            byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 },
        },
        aiProductivityGain: 0,
        energyCostMultiplier: 1.0,

        // Social
        globalPopulation: 8_000_000_000,
        lifeExpectancy: 75,
        ubiAmount: 0,
        politicalStability: 0.8,

        // Political
        political: {},
        regulatoryEnvironment: {
            ai_ml: 0.5,
            robotics: 0.5,
            biotech: 0.5,
            energy: 0.5,
            finance: 0.5,
            semiconductors: 0.5,
            consumer_tech: 0.5,
            defense: 0.5,
        },

        // Events
        activeEvents: [],
        pendingCascades: [],

        // Game progress
        yearsElapsed: 0,
        singularityReached: false,

        // Initialize periodic update tracking
        lastGdpUpdate: new Date(config.startDate),
        lastInflationUpdate: new Date(config.startDate),
        lastUnemploymentUpdate: new Date(config.startDate),
        lastInterestRateUpdate: new Date(config.startDate),
        lastBitcoinAdoptionUpdate: new Date(config.startDate),
    };
}

/**
 * Create initial game state
 */
export function createInitialGameState(
    config: GameConfiguration,
    playerSetup: PlayerSetup,
    playerId: string
): GameState {
    const macro = createInitialMacroState(config);
    const timeControl = new TimeControlImpl(config.baseTimeRate);

    // Create player company
    const company = createCompany(playerSetup, config, playerId);

    const gameState: GameState = {
        config,
        macro,
        companies: new Map([[company.id, company]]),
        events: BLACK_SWAN_EVENTS, // Initialize with event catalog
        eventLog: [],
        proposals: new Map(),
        alliances: [],
        techMilestones: [],
        currentDate: new Date(config.startDate),
        tickCount: 0,
        timeControl,
        macroHistory: [],
    };

    // Set initial player vote
    timeControl.setPlayerVote(playerId, config.baseTimeRate);

    return gameState;
}

/**
 * Create initial game state from player slots (for multiplayer games)
 */
export function createInitialGameStateFromSlots(
    config: GameConfiguration,
    playerSlots: PlayerSlot[],
    players: PlayerRecord[],
    playerSetups: Map<number, PlayerSetup> // Map slotIndex to PlayerSetup
): GameState {
    const macro = createInitialMacroState(config);
    const timeControl = new TimeControlImpl(config.baseTimeRate);
    const companies = new Map();

    // Create companies for all players
    for (const player of players) {
        if (!player.isAI && player.slotIndex !== undefined) {
            const setup = playerSetups.get(player.slotIndex);
            if (setup) {
                const company = createCompany(setup, config, player.playerId);
                companies.set(company.id, company);
                // Set initial player vote
                timeControl.setPlayerVote(player.playerId, config.baseTimeRate);
            }
        }
        // Note: AI companies would be created here if AI support is added
    }

    const gameState: GameState = {
        config,
        macro,
        companies,
        events: BLACK_SWAN_EVENTS,
        eventLog: [],
        proposals: new Map(),
        alliances: [],
        techMilestones: [],
        currentDate: new Date(config.startDate),
        tickCount: 0,
        timeControl,
        macroHistory: [],
    };

    return gameState;
}
