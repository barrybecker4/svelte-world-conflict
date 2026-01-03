<script lang="ts">
    import { goto } from '$app/navigation';
    import { v4 as uuidv4 } from 'uuid';
    import type { Industry, Location, StartingTier, GameConfiguration, PlayerSetup } from '$lib/game/types';
    import { INDUSTRIES, LOCATIONS } from '$lib/game/constants';
    import { createInitialGameState } from '$lib/game/gameStateFactory';
    import { initializeGameState } from '$lib/stores/gameState';

    let companyName = '';
    let selectedIndustry: Industry = 'ai_ml';
    let selectedLocation: Location = 'san_francisco';
    let selectedTier: StartingTier = 'seed';
    let isCreating = false;

    const industries = Object.entries(INDUSTRIES).map(([key, value]) => ({
        key: key as Industry,
        name: value.name,
    }));

    const locations = Object.entries(LOCATIONS).map(([key, value]) => ({
        key: key as Location,
        name: value.name,
    }));

    async function createGame() {
        if (!companyName.trim()) {
            alert('Please enter a company name');
            return;
        }

        isCreating = true;

        try {
            // Create game configuration
            const config: GameConfiguration = {
                gameName: `${companyName}'s Game`,
                maxPlayers: 1, // Single player for Phase 1
                aiPlayerCount: 0,
                aiDifficulty: 'medium',
                startDate: new Date(),
                endCondition: { type: 'any' },
                baseTimeRate: 5,
                startingTier: selectedTier,
                startingCapitalRange: [1_000_000, 5_000_000],
                startingEmployeeRange: [10, 50],
                initialAssetPrices: {
                    stockIndex: 5000,
                    bondIndex: 100,
                    goldPerOz: 2800,
                    bitcoinPrice: 100000,
                    realEstateIndex: 400,
                },
                blackSwanMultiplier: 1.0,
                wealthWeight: 0.7,
                humanityWeight: 0.3,
            };

            // Create player setup
            const playerSetup: PlayerSetup = {
                companyName: companyName.trim(),
                industry: selectedIndustry,
                location: selectedLocation,
            };

            // Create game state
            const playerId = uuidv4();
            const gameState = createInitialGameState(config, playerSetup, playerId);

            // Initialize store
            initializeGameState(gameState);

            // Navigate to game
            const gameId = uuidv4();
            await goto(`/game/${gameId}`);
        } catch (error) {
            console.error('Error creating game:', error);
            alert('Failed to create game. Please try again.');
        } finally {
            isCreating = false;
        }
    }
</script>

<div class="min-h-screen bg-gray-900 text-white flex items-center justify-center p-4">
    <div class="game-panel p-8 max-w-md w-full">
        <h1 class="text-3xl font-bold mb-2">Into the Singularity</h1>
        <p class="text-gray-400 mb-6">Navigate your company through transformative decades</p>

        <form on:submit|preventDefault={createGame} class="space-y-4">
            <div>
                <label for="companyName" class="block text-sm font-medium mb-2">
                    Company Name
                </label>
                <input
                    id="companyName"
                    type="text"
                    bind:value={companyName}
                    placeholder="Enter company name"
                    class="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                />
            </div>

            <div>
                <label for="industry" class="block text-sm font-medium mb-2">
                    Industry
                </label>
                <select
                    id="industry"
                    bind:value={selectedIndustry}
                    class="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                    {#each industries as { key, name }}
                        <option value={key}>{name}</option>
                    {/each}
                </select>
            </div>

            <div>
                <label for="location" class="block text-sm font-medium mb-2">
                    Location
                </label>
                <select
                    id="location"
                    bind:value={selectedLocation}
                    class="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                    {#each locations as { key, name }}
                        <option value={key}>{name}</option>
                    {/each}
                </select>
            </div>

            <div>
                <label for="tier" class="block text-sm font-medium mb-2">
                    Starting Tier
                </label>
                <select
                    id="tier"
                    bind:value={selectedTier}
                    class="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                    <option value="seed">Seed ($1M-$5M, 10-50 employees)</option>
                    <option value="seriesA">Series A ($5M-$20M, 50-200 employees)</option>
                    <option value="established">Established ($20M-$100M, 200-1000 employees)</option>
                </select>
            </div>

            <button
                type="submit"
                class="w-full game-button game-button-primary"
                disabled={isCreating}
            >
                {isCreating ? 'Creating...' : 'Start Game'}
            </button>
        </form>
    </div>
</div>

