import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { GameConfiguration, PlayerSetup, PlayerSlot } from '#lib/game/types.js';
import { handleCreateNewGame } from '../newGameRouteHandler';

const fetchBtcAndGoldForDateMock = vi.fn();

vi.mock('#lib/server/market/fetchInitialAssetPrices.js', () => ({
    fetchBtcAndGoldForDate: (date: Date) => fetchBtcAndGoldForDateMock(date)
}));

const saveGameMock = vi.fn().mockResolvedValue(undefined);
const lobbyGameCreatedMock = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));

vi.mock('#lib/server/storage/GameStorage.js', () => ({
    GameStorage: {
        create: () => ({ saveGame: saveGameMock })
    }
}));
vi.mock('#lib/server/game/room/gameRoomClient.js', () => ({
    tryStartGameRoom: vi.fn().mockResolvedValue(true)
}));
vi.mock('#lib/server/websocket/WebSocketNotifications.js', () => ({
    WebSocketNotifications: { lobbyGameCreated: (...args: unknown[]) => lobbyGameCreatedMock(...args) }
}));
vi.mock('#lib/server/storage/GameStatsService.js', () => ({
    GameStatsService: { create: () => ({ recordGameStarted: vi.fn().mockResolvedValue(undefined) }) }
}));
vi.mock('multiplayer-framework/shared', async importOriginal => {
    const actual = await importOriginal<typeof import('multiplayer-framework/shared')>();
    return {
        ...actual,
        logger: { info: vi.fn(), warn: vi.fn() },
        findDuplicatePlayerName: () => null
    };
});

function minimalBody(): {
    playerName: string;
    playerSetup: PlayerSetup;
    config: GameConfiguration;
    playerSlots: PlayerSlot[];
} {
    const startDate = new Date('2030-01-15');
    return {
        playerName: 'Creator',
        playerSetup: {
            companyName: 'Test Co',
            industry: 'ai_ml',
            location: 'san_francisco',
            startingTier: 'small'
        },
        config: {
            maxPlayers: 2,
            aiPlayerCount: 0,
            aiDifficulty: 'medium',
            startDate,
            endCondition: { type: 'endYear', year: 2035 },
            baseTimeRate: 1,
            startingTier: 'small',
            startingCapitalRange: [0, 0],
            startingEmployeeRange: [0, 0],
            initialAssetPrices: {
                stockIndex: 5000,
                bondIndex: 100,
                goldPerOz: 2000,
                bitcoinPrice: 50000,
                realEstateIndex: 400
            },
            blackSwanMultiplier: 1,
            inflationVolatilityMultiplier: 1,
            btcPassiveAdoptionDailyK: 0.00042,
            wealthWeight: 0.7,
            humanityWeight: 0.3
        } as GameConfiguration,
        playerSlots: [
            { slotIndex: 0, type: 'Set', name: 'Creator' },
            { slotIndex: 1, type: 'Set', name: 'Other' }
        ]
    };
}

function minimalPlatform(env?: Record<string, string>): App.Platform {
    return {
        env: (env ?? {}) as unknown as App.Platform['env'],
        context: { waitUntil: vi.fn() },
        caches: {} as App.Platform['caches']
    };
}

function minimalPendingBody() {
    const base = minimalBody();
    return {
        ...base,
        playerSlots: [
            { slotIndex: 0, type: 'Set' as const, name: 'Creator' },
            { slotIndex: 1, type: 'Open' as const }
        ]
    };
}

describe('handleCreateNewGame - initial asset prices from API', () => {
    beforeEach(() => {
        fetchBtcAndGoldForDateMock.mockReset();
        saveGameMock.mockClear();
        lobbyGameCreatedMock.mockReset();
        lobbyGameCreatedMock.mockResolvedValue(undefined);
    });

    it('overwrites initialAssetPrices.bitcoinPrice and goldPerOz when fetcher returns data', async () => {
        fetchBtcAndGoldForDateMock.mockResolvedValue({
            bitcoinPrice: 95000,
            goldPerOz: 2650
        });
        const body = minimalBody();
        const platform = minimalPlatform();

        await handleCreateNewGame(body, platform);

        expect(body.config.initialAssetPrices.bitcoinPrice).toBe(95000);
        expect(body.config.initialAssetPrices.goldPerOz).toBe(2650);
        expect(body.config.initialAssetPrices.stockIndex).toBe(5000);
    });

    it('applies BTC-only partial fetch and keeps default gold', async () => {
        fetchBtcAndGoldForDateMock.mockResolvedValue({ bitcoinPrice: 47653 });
        const body = minimalBody();
        const platform = minimalPlatform();

        await handleCreateNewGame(body, platform);

        expect(body.config.initialAssetPrices.bitcoinPrice).toBe(47653);
        expect(body.config.initialAssetPrices.goldPerOz).toBe(2000);
    });

    it('applies gold-only partial fetch and keeps default bitcoin', async () => {
        fetchBtcAndGoldForDateMock.mockResolvedValue({ goldPerOz: 5050 });
        const body = minimalBody();
        const platform = minimalPlatform();

        await handleCreateNewGame(body, platform);

        expect(body.config.initialAssetPrices.bitcoinPrice).toBe(50000);
        expect(body.config.initialAssetPrices.goldPerOz).toBe(5050);
    });

    it('leaves initialAssetPrices unchanged when fetcher returns null', async () => {
        fetchBtcAndGoldForDateMock.mockResolvedValue(null);
        const body = minimalBody();
        const platform = minimalPlatform();

        await handleCreateNewGame(body, platform);

        expect(body.config.initialAssetPrices.bitcoinPrice).toBe(50000);
        expect(body.config.initialAssetPrices.goldPerOz).toBe(2000);
    });

    it('does not call fetcher when FETCH_INITIAL_ASSET_PRICES is false', async () => {
        fetchBtcAndGoldForDateMock.mockResolvedValue({ bitcoinPrice: 1, goldPerOz: 1 });
        const body = minimalBody();
        const platform = minimalPlatform({ FETCH_INITIAL_ASSET_PRICES: 'false' });

        await handleCreateNewGame(body, platform);

        expect(fetchBtcAndGoldForDateMock).not.toHaveBeenCalled();
        expect(body.config.initialAssetPrices.bitcoinPrice).toBe(50000);
        expect(body.config.initialAssetPrices.goldPerOz).toBe(2000);
    });
});

describe('handleCreateNewGame - lobby notify', () => {
    beforeEach(() => {
        fetchBtcAndGoldForDateMock.mockReset();
        saveGameMock.mockClear();
        lobbyGameCreatedMock.mockReset();
        lobbyGameCreatedMock.mockResolvedValue(undefined);
    });

    it('propagates when lobbyGameCreated rejects for pending games', async () => {
        lobbyGameCreatedMock.mockRejectedValue(new Error('websocket unavailable'));
        const body = minimalPendingBody();
        const platform = minimalPlatform({ FETCH_INITIAL_ASSET_PRICES: 'false' });

        await expect(handleCreateNewGame(body, platform)).rejects.toThrow('websocket unavailable');
        expect(saveGameMock).toHaveBeenCalled();
        expect(lobbyGameCreatedMock).toHaveBeenCalledTimes(1);
    });
});
