export { TEST_PLAYERS, TIMEOUTS } from 'e2e-shared/constants/test-players';

export const MINIMAL_PLAYER_SETUP = {
    companyName: 'Test Co',
    industry: 'ai_ml' as const,
    location: 'san_francisco' as const,
    startingTier: 'small' as const
};

export const MINIMAL_GAME_CONFIG = {
    maxPlayers: 4,
    aiPlayerCount: 1,
    baseTimeRate: 1,
    maxTimeRate: 10,
    endCondition: { type: 'endYear' as const, year: 2035 },
    startDate: '2030-01-01T00:00:00.000Z',
    aiDifficulty: 'medium' as const,
    startingTier: 'small' as const,
    startingCapitalRange: [0, 0],
    startingEmployeeRange: [0, 0],
    initialAssetPrices: {
        stockIndex: 100,
        bondIndex: 100,
        goldPerOz: 2000,
        bitcoinPrice: 50000,
        realEstateIndex: 100
    },
    blackSwanMultiplier: 1,
    inflationVolatilityMultiplier: 1,
    btcPassiveAdoptionDailyK: 0.00042,
    wealthWeight: 0.7,
    humanityWeight: 0.3
};
