// Factory for creating initial game state

import { v4 as uuidv4 } from 'uuid';
import type { GameState, GameConfiguration, PlayerSetup, MacroState, PlayerSlot, PlayerRecord } from '$lib/game/types';
import { TimeControlImpl } from '$lib/game/time/TimeControl';
import { createCompany } from '$lib/game/company/companyInit';
import { getRandomAISetup } from '$lib/game/ai/aiSetup';
import { BLACK_SWAN_EVENTS } from '$lib/game/events/eventCatalog';
import { TECH_CATEGORIES } from '$lib/game/techTree/techTree';
import { BTC_AVAILABLE_SUPPLY } from '$lib/game/constants/gameConstants';

/**
 * Create initial macro state with default values
 */
function createInitialMacroState(config: GameConfiguration): MacroState {
    return {
        // Economic
        gdpGrowthRate: 0.025, // 2.5% default
        globalGdp: 100_000_000_000_000, // ~$100T, 2024 baseline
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
        initialStockIndex: config.initialAssetPrices.stockIndex,
        marketSentiment: 0.5, // Neutral (0-1 scale)
        fearIndex: 20, // Low fear (0-100 scale)

        // Monetary
        monetaryStandard: 'fiat',
        fiatConfidence: 95,
        bitcoinAdoption: 1,
        btcCirculatingSupply: BTC_AVAILABLE_SUPPLY, // Unmined + lost ~balance after ~2028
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
        techProgressMultiplier: Object.fromEntries(TECH_CATEGORIES.map((c) => [c, 1.0])),

        // Social
        globalPopulation: 8_000_000_000,
        populationGrowthRateMultiplier: 1.0,
        lifeExpectancy: 75,
        ubiAmount: 0,
        politicalStability: 0.8,

        // Political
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

        // Policy decisions
        policyDecisions: new Map(),
        pendingPolicyQuestions: [],

        // Game progress
        yearsElapsed: 0,
        singularityReached: false,

        // Initialize periodic update tracking
        lastGdpUpdate: new Date(config.startDate),
        lastInflationUpdate: new Date(config.startDate),
        lastUnemploymentUpdate: new Date(config.startDate),
        lastInterestRateUpdate: new Date(config.startDate),
        lastBitcoinAdoptionUpdate: new Date(config.startDate),
        lastBtcSupplyDecay: new Date(config.startDate),

        // Lag effects and expectations
        interestRateHistory: [0.05], // Initialize with default interest rate
        effectiveInterestRate: 0.05, // Initialize with default interest rate
        marketStress: 0.0, // No stress initially
        expectedInflation: 0.03, // Initialize with default inflation
        expectedInterestRate: 0.05, // Initialize with default interest rate
        unemploymentHistory: [0.05], // Initialize with default unemployment
        previousUnemploymentRate: 0.05, // Initialize with default unemployment

        // Wealth effect tracking - initialize with calculated baseline wealth
        // Calculate initial wealth from initial asset prices
        aggregateWealth: (() => {
            const stockWealth = config.initialAssetPrices.stockIndex * 0.5;
            const bondWealth = config.initialAssetPrices.bondIndex * 0.3;
            const realEstateWealth = config.initialAssetPrices.realEstateIndex * 0.8;
            const goldWealth = config.initialAssetPrices.goldPerOz * 0.2;
            const bitcoinWealth = config.initialAssetPrices.bitcoinPrice * 0.2;
            const wealthMultiplier = 1_000_000;
            return (stockWealth + bondWealth + realEstateWealth + goldWealth + bitcoinWealth) * wealthMultiplier;
        })(),
        previousAggregateWealth: (() => {
            // Initialize to same as aggregateWealth so first calculation shows no change
            const stockWealth = config.initialAssetPrices.stockIndex * 0.5;
            const bondWealth = config.initialAssetPrices.bondIndex * 0.3;
            const realEstateWealth = config.initialAssetPrices.realEstateIndex * 0.8;
            const goldWealth = config.initialAssetPrices.goldPerOz * 0.2;
            const bitcoinWealth = config.initialAssetPrices.bitcoinPrice * 0.2;
            const wealthMultiplier = 1_000_000;
            return (stockWealth + bondWealth + realEstateWealth + goldWealth + bitcoinWealth) * wealthMultiplier;
        })(),
        wealthChangeRate: 0, // No change initially

        // Dynamic asset correlations - baseline correlations (normal market conditions)
        assetCorrelations: {
            stockBond: -0.3, // Negative: stocks up when bonds down (rate changes)
            stockGold: -0.2, // Negative: gold as safe haven
            stockBitcoin: 0.4, // Positive: both risk-on assets
            stockRealEstate: 0.6, // Positive: both respond to growth
            bondGold: 0.3, // Positive: both safe havens
            bondBitcoin: -0.2, // Negative: different asset classes
            bondRealEstate: -0.4, // Negative: rates affect both inversely
            goldBitcoin: 0.1, // Low positive: both alternative assets
            goldRealEstate: 0.0, // Near zero: different drivers
            bitcoinRealEstate: 0.1, // Low positive: minimal correlation
        },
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

    // Create companies for all players (both human and AI)
    for (const player of players) {
        if (player.slotIndex !== undefined) {
            let setup = playerSetups.get(player.slotIndex);

            // For AI players, create random setup if not provided
            if (player.isAI && !setup) {
                const aiSlot = playerSlots.find(s => s.slotIndex === player.slotIndex && s.type === 'AI');
                const companyName = player.name || aiSlot?.name || `AI Company ${player.slotIndex + 1}`;
                setup = getRandomAISetup(companyName);
            }

            if (setup) {
                const company = createCompany(setup, config, player.playerId);
                companies.set(company.id, company);
                player.companyId = company.id;
                // Set initial player vote only for human players (AI players don't vote on time rate)
                if (!player.isAI) {
                    timeControl.setPlayerVote(player.playerId, config.baseTimeRate);
                }
            }
        }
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
