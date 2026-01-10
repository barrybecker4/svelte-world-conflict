// Core game type definitions for Into the Singularity

export type Industry =
    | 'ai_ml'
    | 'robotics'
    | 'biotech'
    | 'energy'
    | 'finance'
    | 'semiconductors'
    | 'consumer_tech'
    | 'defense';

export type Location =
    | 'san_francisco'
    | 'austin'
    | 'new_york'
    | 'shenzhen'
    | 'london'
    | 'singapore'
    | 'berlin'
    | 'dubai';

export type StartingTier = 'seed' | 'seriesA' | 'established';

export type EndCondition =
    | { type: 'singularity' }
    | { type: 'lastPlayerStanding' }
    | { type: 'timeLimit'; years: number }
    | { type: 'any' };

export type MonetaryStandard = 'fiat' | 'transitional' | 'bitcoin';

export type PlayerId = string;

export interface GameConfiguration {
    gameName: string;
    maxPlayers: number;                    // 2-100
    aiPlayerCount: number;                 // 0 to (maxPlayers - 1)
    aiDifficulty: 'easy' | 'medium' | 'hard';

    // Time settings
    startDate: Date;
    endCondition: EndCondition;
    baseTimeRate: number;                  // 1-10 game-days per real second

    // Economic settings
    startingTier: StartingTier;
    startingCapitalRange: [number, number];
    startingEmployeeRange: [number, number];

    // Asset starting prices
    initialAssetPrices: {
        stockIndex: number;
        bondIndex: number;
        goldPerOz: number;
        bitcoinPrice: number;
        realEstateIndex: number;
    };

    // Event settings
    blackSwanMultiplier: number;           // 0.0 - 1.0, default 1.0

    // Victory settings
    wealthWeight: number;                  // 0.0 - 1.0, default 0.7
    humanityWeight: number;                // 0.0 - 1.0, default 0.3
}

export interface PlayerSetup {
    companyName: string;
    industry: Industry;
    location: Location;
    startingTier: StartingTier;
}

// ==================== PLAYER SLOTS & PENDING CONFIGURATION ====================

export type PlayerSlotType = 'Set' | 'AI' | 'Open';

export type AiDifficulty = 'easy' | 'medium' | 'hard';

export interface PlayerSlot {
    slotIndex: number;
    type: PlayerSlotType;
    name?: string;
    difficulty?: AiDifficulty;
    customName?: string;
    defaultName?: string;
}

export interface PendingGameConfiguration {
    playerSlots: PlayerSlot[];
    settings: GameConfiguration;
}

export interface TimeControl {
    baseRate: number;
    playerVotes: Map<PlayerId, number>;
    calculateActualRate(humanPlayerIds?: Set<PlayerId>): number;
}

export interface HumanWorkforce {
    count: number;
    averageSalary: number;
    morale: number;                        // 0-100
    productivity: number;                  // 0.5 - 2.0 multiplier
    attritionRate: number;
}

export interface AIEmployeeCounts {
    assistants: number;
    workers: number;
    managers: number;
    executives: number;
}

export interface InvestmentOrder {
    asset: string | { type: 'player_company'; playerId: string };
    type: 'market' | 'limit';
    side: 'buy' | 'sell';
    amount: number;
    limitPrice?: number;
}

export interface Portfolio {
    stock_index: number;
    bond_index: number;
    gold: number;
    bitcoin: number;
    real_estate: number;
    player_companies: Map<string, number>;
}

export interface WeeklyBudget {
    // Discretionary spending (percentages)
    rdPercent: number;                     // 0-100
    marketingPercent: number;
    lobbyingPercent: number;
    maWarChestPercent: number;
    engineeringPercent: number;
    manufacturingPercent: number;
    reservePercent: number;

    // Workforce changes
    hiringPlan: {
        humans: number;                      // Positive = hire, negative = fire
        aiAssistants: number;
        aiWorkers: number;
        aiManagers: number;
        aiExecutives: number;
    };

    // Investment orders
    investmentOrders: InvestmentOrder[];

    // Financing
    loanRequest: number;
    loanRepayment: number;
}

export interface DailyCosts {
    payroll: number;
    aiServices: number;
    infrastructure: number;
    debtService: number;
    rdSpend: number;
    marketingSpend: number;
    lobbyingSpend: number;
    total: number;
}

export interface CompanyFinancials {
    // Cash & Liquidity
    cash: number;
    creditLine: number;
    creditUsed: number;

    // Revenue tracking
    dailyRevenue: number;
    weeklyRevenue: number;
    trailingAnnualRevenue: number;
    revenueGrowthRate: number;

    // Cost tracking
    dailyCosts: DailyCosts;
    weeklyBudget: WeeklyBudget;

    // Valuation
    marketCap: number;
    sharePrice: number;            // marketCap / 1,000,000

    // Performance
    profitMargin: number;
    netWorth: number;
}

export interface CompanyTechState {
    cumulativeRDSpend: number;
    rdEfficiency: number;                  // 0.5 - 2.0
    milestoneProgress: Map<string, number>; // Per-milestone progress
    unlockedMilestones: string[];
    firstMoverBonuses: Map<string, number>;
    rdFocus: string | null;                // Current R&D target
}

export interface HumanityMetrics {
    // Positive
    techAcceleration: number;
    jobsCreatedNet: number;
    ubiContributions: number;
    openResearch: number;
    crisisMitigation: number;
    survivalBonus: number;

    // Negative
    massLayoffs: number;
    workerExploitation: number;
    excessiveLobbying: number;
    crisisProfiteering: number;
}

export interface Company {
    id: string;
    name: string;
    founderId: string;
    industry: Industry;
    location: Location;
    status: 'active' | 'bankrupt' | 'acquired';

    // Financials
    cash: number;
    creditLine: number;
    creditUsed: number;
    totalDebt: number;
    dailyRevenue: number;
    dailyCosts: DailyCosts;
    weeklyRevenue: number;
    trailingAnnualRevenue: number;
    revenueGrowthRate: number;
    valuation: number;
    valuationAtStartOfYear: number;  // Valuation at the start of the most recent year
    sharePrice: number;
    profitMargin: number;
    netWorth: number;

    // Market position
    marketShare: number;
    productQuality: number;
    brandStrength: number;

    // Workforce
    humanEmployees: number;
    aiEmployees: AIEmployeeCounts;
    humanWorkforce: HumanWorkforce;

    // Budget & Investments
    weeklyBudget: WeeklyBudget;
    weeklyBudgetRemaining: number;          // Tracks remaining budget for current week
    portfolio: Portfolio;

    // Tech & Metrics
    techState: CompanyTechState;
    humanityMetrics: HumanityMetrics;

    // Time control
    timeVote: number;
}

export interface MacroHistorySnapshot {
    gdpGrowthRate: number;
    inflationRate: number;
    unemploymentRate: number;
    interestRate: number;
    marketSentiment: number;
    bitcoinAdoption: number;
    fiatConfidence: number;
    btcDeflationRate: number;
    assetPrices: {
        stockIndex: number;
        bondIndex: number;
        gold: number;
        bitcoin: number;
        realEstate: number;
    };
}

export interface MacroHistoryEntry {
    date: Date;
    indicators: MacroHistorySnapshot;
}

export interface MacroState {
    // Economic
    gdpGrowthRate: number;
    inflationRate: number;
    interestRate: number;
    unemploymentRate: number;
    debtToGdp: number;
    laborForce: number;

    // Markets
    assetPrices: Record<string, number>;
    marketSentiment: number;
    fearIndex: number;

    // Monetary
    monetaryStandard: MonetaryStandard;
    fiatConfidence: number;
    bitcoinAdoption: number;
    btcDeflationRate: number;
    cumulativeInflation: number;
    yearsOnBtcStandard: number;

    // Tech
    achievedMilestones: string[];
    globalAIPopulation: any;               // Simplified for Phase 1
    aiProductivityGain: number;
    energyCostMultiplier: number;

    // Social
    globalPopulation: number;
    lifeExpectancy: number;
    ubiAmount: number;
    politicalStability: number;

    // Political (simplified for Phase 1)
    political: any;
    regulatoryEnvironment: Record<Industry, number>;

    // Industry modifiers (from events)
    industryTAMModifiers?: Record<Industry, number>;

    // Events
    activeEvents: ActiveEvent[];
    pendingCascades: PendingCascade[];

    // Game progress
    yearsElapsed: number;
    singularityReached: boolean;

    // Tracking for periodic updates
    lastGdpUpdate?: Date;      // Quarterly (every 3 months)
    lastInflationUpdate?: Date; // Monthly
    lastUnemploymentUpdate?: Date; // Quarterly (every 3 months)
    lastInterestRateUpdate?: Date; // Every 6 weeks (Fed meetings)
    lastBitcoinAdoptionUpdate?: Date; // Slow, continuous but tracked
}

// Multiplayer & Negotiation Types

export type ProposalType =
    | 'acquisition'
    | 'stake_purchase'
    | 'alliance'
    | 'joint_venture'
    | 'trade';

export interface TradeItem {
    type: 'cash' | 'bitcoin' | 'shares' | 'asset';
    amount: number;
    assetName?: string; // For asset type
    playerId?: string; // For shares type
}

export interface ProposalTerms {
    // For acquisitions
    acquisitionPrice?: number;
    stockVsCash?: number;                  // 0 = all cash, 1 = all stock

    // For stake purchases
    sharesRequested?: number;
    pricePerShare?: number;

    // For alliances
    allianceDuration?: number;             // In game-days
    sharedResearch?: boolean;
    nonAggression?: boolean;
    tradeBenefits?: boolean;

    // For joint ventures
    contributionSplit?: [number, number];  // [fromPlayer, toPlayer]
    revenueSplit?: [number, number];

    // For trades
    offering?: TradeItem[];
    requesting?: TradeItem[];
}

export interface Proposal {
    id: string;
    fromPlayerId: string;
    toPlayerId: string;
    type: ProposalType;
    terms: ProposalTerms;
    status: 'pending' | 'accepted' | 'declined' | 'countered' | 'expired';
    createdAt: Date;
    expiresAt: Date;                       // 7 game-days to respond
}

export interface Alliance {
    id: string;
    members: string[];                     // Company IDs
    createdAt: Date;
    expiresAt: Date | null;                // null = indefinite
    sharedResearch: boolean;
    nonAggression: boolean;
    tradeBenefits: boolean;
}

// Player information visibility
export interface PublicCompanyInfo {
    id: string;
    name: string;
    industry: Industry;
    location: Location;
    status: 'active' | 'bankrupt' | 'acquired';
    valuation: number;
    sharePrice: number;
    trailingAnnualRevenue: number;
    humanEmployees: number;
    totalEmployees: number;                // human + AI
    // Tech milestones (major unlocks only)
    majorMilestones: string[];
}

// Game Record for storage
export interface GameRecord {
    gameId: string;
    status: 'PENDING' | 'ACTIVE' | 'COMPLETED';
    players: PlayerRecord[];
    gameState: GameState | null;            // null for PENDING games
    createdAt: number;
    lastUpdated: number;
    startedAt?: number;
    completedAt?: number;
    pendingConfiguration?: PendingGameConfiguration;
    gameType?: 'MULTIPLAYER' | 'AI';
    playerSetups?: Map<number, PlayerSetup>; // Map slotIndex to PlayerSetup for PENDING games
}

export interface PlayerRecord {
    playerId: string;
    companyId?: string;                    // May not exist for PENDING games
    name: string;
    isAI: boolean;
    joinedAt: number;
    slotIndex?: number;                     // Slot index in playerSlots array
}

// WebSocket Message Types
export interface GameStateData {
    config: GameConfiguration;
    macro: MacroState;
    companies: Record<string, Company>;    // Serialized Map
    publicCompanies: Record<string, PublicCompanyInfo>;
    proposals: Record<string, Proposal>;   // Serialized Map
    alliances: Alliance[];
    events: any[];
    eventLog: GameEvent[];
    techMilestones: any[];
    currentDate: string;                    // ISO string
    tickCount: number;
    timeControl: {
        baseRate: number;
        playerVotes: Record<string, number>; // Serialized Map
        actualRate: number;
    };
    macroHistory: Array<{ date: string; indicators: MacroHistorySnapshot }>; // Serialized dates
}

// Event System Types

export type EventDuration =
    | { type: 'instant' }
    | { type: 'days'; count: number }
    | { type: 'weeks'; count: number }
    | { type: 'months'; count: number }
    | { type: 'years'; count: number };

export type EventEffectType =
    | 'stock_change'
    | 'gdp_change'
    | 'unemployment_change'
    | 'inflation_change'
    | 'fiat_confidence_change'
    | 'bitcoin_price_change'
    | 'bitcoin_adoption_change'
    | 'market_sentiment_change'
    | 'fear_index_change'
    | 'industry_tam_multiply'
    | 'industry_tam_collapse'
    | 'political_stability_change'
    | 'regulatory_change'
    | 'ai_adoption_change'
    | 'energy_cost_change';

export interface EventEffect {
    type: EventEffectType;
    target?: string;                        // Industry, asset name, etc.
    factor?: number;                       // Multiplier (e.g., 0.85 = -15%)
    absolute?: number;                     // Absolute change
    description: string;
}

export interface ConditionalEffect {
    probability: number;
    effect: EventEffect;
    description: string;
}

export interface CascadeTrigger {
    targetEvent: string;
    probability: number;
    delay: EventDuration;
}

export interface BlackSwanEvent {
    id: string;
    name: string;
    description: string;
    baseProbability: number;               // Annual probability (0-1)
    prerequisites?: string[];              // Tech milestone IDs or conditions
    severity: 1 | 2 | 3 | 4 | 5;
    duration: EventDuration;
    primaryEffects: EventEffect[];
    secondaryEffects: ConditionalEffect[];
    cascadeTriggers: CascadeTrigger[];
}

export interface ActiveEvent {
    id: string;
    name: string;
    description: string;
    startDate: Date;
    endDate: Date | null;                  // null for instant events
    severity: 1 | 2 | 3 | 4 | 5;
    appliedEffects: EventEffect[];
}

export interface PendingCascade {
    eventId: string;
    triggerDate: Date;
}

export type GameEventType =
    | 'employee_leave'
    | 'employee_join'
    | 'fed_rate_change'
    | 'unemployment_release'
    | 'company_metric_change'
    | 'world_event'
    | 'macro_change'
    | 'tech_unlock'
    | 'black_swan';

export interface GameEvent {
    id: string;
    type: GameEventType;
    timestamp: Date;
    title: string;
    description: string;
    severity?: 1 | 2 | 3 | 4 | 5;
    companyId?: string;
    companyName?: string;
    data?: Record<string, any>;
}

export interface GameState {
    config: GameConfiguration;
    macro: MacroState;
    companies: Map<string, Company>;
    events: BlackSwanEvent[];
    eventLog: GameEvent[];
    proposals: Map<string, Proposal>;
    alliances: Alliance[];
    techMilestones: any[];
    currentDate: Date;
    tickCount: number;
    timeControl: TimeControl;
    macroHistory: MacroHistoryEntry[];
}
