import {
    AI_COMPANY_PRESET_STANCES,
    DEFAULT_BTC_PASSIVE_ADOPTION_DAILY_K,
    DEFAULT_BLACK_SWAN_MULTIPLIER,
    DEFAULT_INFLATION_VOLATILITY_MULTIPLIER,
    DEFAULT_NEGATIVE_OUTCOME_BIAS,
    INDUSTRY_IDS,
    LOCATION_IDS,
    POLICY_VOTE_TIMEOUT_MS,
    MAX_CONFIGURATION_PLAYER_SLOTS
} from '#lib/game/constants/index.js';
import { getDefaultPlayerName } from '#lib/game/constants/playerDefaults.js';
import type {
    AiCompanyPreset,
    AiDifficulty,
    AiStance,
    Industry,
    Location,
    PlayerSlot,
    StartingTier
} from '#lib/game/types.js';
import type { PolicyScenarioId } from '#lib/game/types/policy.js';
import { getUniquePresetCompanyName } from './aiTypeSelection';

export type ScenarioId =
    | 'standard_easy'
    | 'standard_hard'
    | 'slow_technology'
    | 'fast_technology'
    | 'anti_crypto'
    | 'pro_crypto'
    | 'volatile_dangerous_world'
    | 'dystopian_nightmare';

export type HumanPlayerCount = 1 | 2 | 3 | 4 | 5;

type AiBlueprint =
    | { kind: 'standard'; difficulty: AiDifficulty; stance: AiStance }
    | { kind: 'preset'; preset: AiCompanyPreset; difficulty: AiDifficulty };

interface ScenarioDefinition {
    id: ScenarioId;
    label: string;
    description: string;
    imagePath: string;
    startingTier?: StartingTier;
    policyVoteTimeoutMs?: number;
    policyScenario?: PolicyScenarioId;
    blackSwanMultiplier?: number;
    btcPassiveAdoptionDailyK?: number;
    inflationVolatilityMultiplier?: number;
    negativeOutcomeBias?: number;
    locationMode?: 'default' | 'random' | 'shenzhen' | 'random_excluding_shenzhen';
    aiRoster: readonly AiBlueprint[];
}

export interface ScenarioOption {
    id: ScenarioId;
    label: string;
    description: string;
    imagePath: string;
}

export interface AppliedScenarioSetup {
    selectedIndustry: Industry;
    selectedLocation: Location;
    selectedTier: StartingTier;
    policyScenario?: PolicyScenarioId;
    policyVoteTimeoutMs: number;
    blackSwanMultiplier: number;
    btcPassiveAdoptionDailyK: number;
    inflationVolatilityMultiplier: number;
    negativeOutcomeBias: number;
    playerSlots: PlayerSlot[];
}

const PRESET_COMPANIES_WITHOUT_GOOGLE: readonly AiCompanyPreset[] = ['meta', 'amazon', 'strategy', 'nvidia', 'tesla'];
const PRESET_COMPANIES_WITHOUT_STRATEGY_OR_GOOGLE: readonly AiCompanyPreset[] = ['meta', 'amazon', 'nvidia', 'tesla'];

const HARD_STANDARD_ROSTER: readonly AiBlueprint[] = [
    { kind: 'standard', difficulty: 'hard', stance: 'diversified' },
    { kind: 'standard', difficulty: 'hard', stance: 'rd_racer' },
    { kind: 'standard', difficulty: 'hard', stance: 'maximalist' }
];

const EASY_MEDIUM_STANDARD_ROSTER: readonly AiBlueprint[] = [
    { kind: 'standard', difficulty: 'easy', stance: 'diversified' },
    { kind: 'standard', difficulty: 'easy', stance: 'rd_racer' },
    { kind: 'standard', difficulty: 'easy', stance: 'maximalist' },
    { kind: 'standard', difficulty: 'medium', stance: 'diversified' },
    { kind: 'standard', difficulty: 'medium', stance: 'rd_racer' },
    { kind: 'standard', difficulty: 'medium', stance: 'maximalist' }
];

const PRESET_COMPANY_ROSTER_WITHOUT_GOOGLE: readonly AiBlueprint[] = PRESET_COMPANIES_WITHOUT_GOOGLE.map(preset => ({
    kind: 'preset',
    preset,
    difficulty: 'medium'
}));
const PRESET_COMPANY_ROSTER_WITHOUT_STRATEGY_OR_GOOGLE: readonly AiBlueprint[] =
    PRESET_COMPANIES_WITHOUT_STRATEGY_OR_GOOGLE.map(preset => ({
        kind: 'preset',
        preset,
        difficulty: 'medium'
    }));
const AI_INDUSTRY_ANCHOR_HARD: AiBlueprint = { kind: 'preset', preset: 'google', difficulty: 'hard' };
const AI_INDUSTRY_ANCHOR_MEDIUM: AiBlueprint = { kind: 'preset', preset: 'google', difficulty: 'medium' };

const SCENARIO_DEFINITIONS: readonly ScenarioDefinition[] = [
    {
        id: 'standard_easy',
        label: 'Standard game - easy',
        description: 'Smoother world with medium start and manageable shocks.',
        imagePath: '/events/bitcoin_standard.jpg',
        startingTier: 'medium',
        policyVoteTimeoutMs: 5 * 60 * 1000,
        blackSwanMultiplier: 0.8,
        btcPassiveAdoptionDailyK: 0.0003,
        aiRoster: [...EASY_MEDIUM_STANDARD_ROSTER, AI_INDUSTRY_ANCHOR_MEDIUM]
    },
    {
        id: 'standard_hard',
        label: 'Standard game - hard',
        description: 'Defaults plus harder opponents, mixed geographies, and custom AI companies.',
        imagePath: '/events/flash_crash_stocks.jpg',
        locationMode: 'random',
        aiRoster: [...PRESET_COMPANY_ROSTER_WITHOUT_GOOGLE, ...HARD_STANDARD_ROSTER, AI_INDUSTRY_ANCHOR_HARD]
    },
    {
        id: 'slow_technology',
        label: 'Slow technology',
        description: 'Policy world slows technology with a hard AI field.',
        imagePath: '/events/lost_generation_dark_age.jpg',
        policyScenario: 'slow-tech',
        aiRoster: [...PRESET_COMPANY_ROSTER_WITHOUT_GOOGLE, ...HARD_STANDARD_ROSTER, AI_INDUSTRY_ANCHOR_HARD]
    },
    {
        id: 'fast_technology',
        label: 'Fast technology',
        description: 'Policy world accelerates technology with a hard AI field.',
        imagePath: '/events/tech/asi.jpg',
        policyScenario: 'fast-tech',
        aiRoster: [...PRESET_COMPANY_ROSTER_WITHOUT_GOOGLE, ...HARD_STANDARD_ROSTER, AI_INDUSTRY_ANCHOR_HARD]
    },
    {
        id: 'anti_crypto',
        label: 'Anti crypto',
        description: 'Shenzhen base with anti-crypto policy pressure and slower passive adoption.',
        imagePath: '/policy/debank_crypto.jpg',
        locationMode: 'shenzhen',
        policyScenario: 'anti-crypto',
        btcPassiveAdoptionDailyK: 0.0001,
        aiRoster: [
            ...PRESET_COMPANY_ROSTER_WITHOUT_STRATEGY_OR_GOOGLE,
            ...HARD_STANDARD_ROSTER,
            AI_INDUSTRY_ANCHOR_HARD
        ]
    },
    {
        id: 'pro_crypto',
        label: 'Pro-crypto',
        description: 'Pro-crypto policy momentum and fast passive adoption.',
        imagePath: '/events/bitcoin_standard_approaching.jpg',
        locationMode: 'random_excluding_shenzhen',
        policyScenario: 'pro-crypto',
        btcPassiveAdoptionDailyK: 0.005,
        aiRoster: [...PRESET_COMPANY_ROSTER_WITHOUT_GOOGLE, ...HARD_STANDARD_ROSTER, AI_INDUSTRY_ANCHOR_HARD]
    },
    {
        id: 'volatile_dangerous_world',
        label: 'A volatile dangerous world',
        description: 'High volatility, harsher cascades, and frequent black swans.',
        imagePath: '/events/major_pandemic.jpg',
        locationMode: 'random',
        blackSwanMultiplier: 1.7,
        negativeOutcomeBias: 2.0,
        inflationVolatilityMultiplier: 1.6,
        aiRoster: [...PRESET_COMPANY_ROSTER_WITHOUT_GOOGLE, ...HARD_STANDARD_ROSTER, AI_INDUSTRY_ANCHOR_HARD]
    },
    {
        id: 'dystopian_nightmare',
        label: 'Dystopian nightmare',
        description: 'Brutal time pressure and extreme systemic downside risk.',
        imagePath: '/events/ai_emergency_powers.jpg',
        locationMode: 'random',
        policyVoteTimeoutMs: 30 * 1000,
        blackSwanMultiplier: 5.0,
        negativeOutcomeBias: 10.0,
        inflationVolatilityMultiplier: 2.0,
        btcPassiveAdoptionDailyK: 0.0001,
        aiRoster: [
            ...PRESET_COMPANY_ROSTER_WITHOUT_GOOGLE,
            ...HARD_STANDARD_ROSTER,
            ...HARD_STANDARD_ROSTER,
            AI_INDUSTRY_ANCHOR_HARD
        ]
    }
];

const SCENARIO_MAP = new Map<ScenarioId, ScenarioDefinition>(
    SCENARIO_DEFINITIONS.map(scenario => [scenario.id, scenario])
);

function randomChoice<T>(items: readonly T[], random: () => number): T {
    const index = Math.floor(random() * items.length);
    return items[Math.max(0, Math.min(items.length - 1, index))];
}

function resolveLocation(
    defaultLocation: Location,
    locationMode: ScenarioDefinition['locationMode'],
    random: () => number
): Location {
    if (locationMode === 'random') return randomChoice(LOCATION_IDS, random);
    if (locationMode === 'shenzhen') return 'shenzhen';
    if (locationMode === 'random_excluding_shenzhen') {
        const nonShenzhenLocations = LOCATION_IDS.filter(location => location !== 'shenzhen');
        return randomChoice(nonShenzhenLocations, random);
    }
    return defaultLocation;
}

function appendAiSlots(initialSlots: PlayerSlot[], aiRoster: readonly AiBlueprint[]): PlayerSlot[] {
    let slots = [...initialSlots];
    let slotIndex = initialSlots.length;
    for (const entry of aiRoster) {
        if (slots.length >= MAX_CONFIGURATION_PLAYER_SLOTS) break;
        if (entry.kind === 'standard') {
            slots = [
                ...slots,
                {
                    slotIndex,
                    type: 'AI',
                    name: getDefaultPlayerName(slotIndex),
                    difficulty: entry.difficulty,
                    stance: entry.stance
                }
            ];
        } else {
            slots = [
                ...slots,
                {
                    slotIndex,
                    type: 'AI',
                    name: getUniquePresetCompanyName(entry.preset, slots, slotIndex),
                    difficulty: entry.difficulty,
                    stance: AI_COMPANY_PRESET_STANCES[entry.preset],
                    aiCompanyPreset: entry.preset
                }
            ];
        }
        slotIndex += 1;
    }
    return slots;
}

export const SCENARIO_OPTIONS: readonly ScenarioOption[] = SCENARIO_DEFINITIONS.map(scenario => ({
    id: scenario.id,
    label: scenario.label,
    description: scenario.description,
    imagePath: scenario.imagePath
}));

export function applyScenarioPreset({
    scenarioId,
    humanPlayerCount,
    companyName,
    defaultLocation,
    random = Math.random
}: {
    scenarioId: ScenarioId;
    humanPlayerCount: HumanPlayerCount;
    companyName: string;
    defaultLocation: Location;
    random?: () => number;
}): AppliedScenarioSetup {
    const scenario = SCENARIO_MAP.get(scenarioId);
    if (!scenario) {
        throw new Error(`Unknown scenario preset: ${scenarioId}`);
    }

    let playerSlots: PlayerSlot[] = [
        {
            slotIndex: 0,
            type: 'Set',
            name: companyName
        }
    ];
    for (
        let slotIndex = 1;
        slotIndex < humanPlayerCount && playerSlots.length < MAX_CONFIGURATION_PLAYER_SLOTS;
        slotIndex += 1
    ) {
        playerSlots = [
            ...playerSlots,
            {
                slotIndex,
                type: 'Open'
            }
        ];
    }

    playerSlots = appendAiSlots(playerSlots, scenario.aiRoster);

    return {
        selectedIndustry: randomChoice(INDUSTRY_IDS, random),
        selectedLocation: resolveLocation(defaultLocation, scenario.locationMode, random),
        selectedTier: scenario.startingTier ?? 'small',
        policyScenario: scenario.policyScenario,
        policyVoteTimeoutMs: scenario.policyVoteTimeoutMs ?? POLICY_VOTE_TIMEOUT_MS,
        blackSwanMultiplier: scenario.blackSwanMultiplier ?? DEFAULT_BLACK_SWAN_MULTIPLIER,
        btcPassiveAdoptionDailyK: scenario.btcPassiveAdoptionDailyK ?? DEFAULT_BTC_PASSIVE_ADOPTION_DAILY_K,
        inflationVolatilityMultiplier:
            scenario.inflationVolatilityMultiplier ?? DEFAULT_INFLATION_VOLATILITY_MULTIPLIER,
        negativeOutcomeBias: scenario.negativeOutcomeBias ?? DEFAULT_NEGATIVE_OUTCOME_BIAS,
        playerSlots
    };
}
