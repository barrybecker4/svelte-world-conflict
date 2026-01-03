<script lang="ts">
    import { goto } from '$app/navigation';
    import { onMount } from 'svelte';
    import type { Industry, Location, StartingTier, GameConfiguration, PlayerSetup } from '$lib/game/types';
    import { 
        INDUSTRIES, 
        LOCATIONS, 
        STARTING_TIERS,
        DEFAULT_MAX_PLAYERS,
        DEFAULT_MIN_PLAYERS,
        DEFAULT_MAX_PLAYERS_LIMIT,
        DEFAULT_AI_DIFFICULTY,
        DEFAULT_BASE_TIME_RATE,
        DEFAULT_INITIAL_ASSET_PRICES,
        DEFAULT_BLACK_SWAN_MULTIPLIER,
        DEFAULT_WEALTH_WEIGHT,
        DEFAULT_HUMANITY_WEIGHT
    } from '$lib/game/constants';
    import { initializeGameState } from '$lib/stores/gameState';

    let companyName = '';
    let selectedIndustry: Industry = 'ai_ml';
    let selectedLocation: Location = 'san_francisco';
    let selectedTier: StartingTier = 'seed';
    let isCreating = false;
    let isJoining = false;
    let showJoinForm = false;
    let openGames: any[] = [];
    let loadingGames = false;
    let selectedGameId: string | null = null;
    let maxPlayers = DEFAULT_MAX_PLAYERS;
    let gameName = '';

    const industries = Object.entries(INDUSTRIES).map(([key, value]) => ({
        key: key as Industry,
        name: value.name,
    }));

    const locations = Object.entries(LOCATIONS).map(([key, value]) => ({
        key: key as Location,
        name: value.name,
    }));

    onMount(async () => {
        await loadOpenGames();
    });

    async function loadOpenGames() {
        loadingGames = true;
        try {
            const response = await fetch('/api/game/list');
            const data = await response.json();
            openGames = data.games || [];
        } catch (error) {
            console.error('Error loading games:', error);
        } finally {
            loadingGames = false;
        }
    }

    async function createGame() {
        if (!companyName.trim()) {
            alert('Please enter a company name');
            return;
        }

        if (!gameName.trim()) {
            alert('Please enter a game name');
            return;
        }

        isCreating = true;

        try {
            // Create game configuration
            const tierConfig = STARTING_TIERS[selectedTier];
            const config: GameConfiguration = {
                gameName: gameName.trim(),
                maxPlayers,
                aiPlayerCount: 0,
                aiDifficulty: DEFAULT_AI_DIFFICULTY,
                startDate: new Date(),
                endCondition: { type: 'any' },
                baseTimeRate: DEFAULT_BASE_TIME_RATE,
                startingTier: selectedTier,
                startingCapitalRange: tierConfig.capitalRange,
                startingEmployeeRange: tierConfig.employeeRange,
                initialAssetPrices: {
                    stockIndex: DEFAULT_INITIAL_ASSET_PRICES.stockIndex,
                    bondIndex: DEFAULT_INITIAL_ASSET_PRICES.bondIndex,
                    goldPerOz: DEFAULT_INITIAL_ASSET_PRICES.goldPerOz,
                    bitcoinPrice: DEFAULT_INITIAL_ASSET_PRICES.bitcoinPrice,
                    realEstateIndex: DEFAULT_INITIAL_ASSET_PRICES.realEstateIndex,
                },
                blackSwanMultiplier: DEFAULT_BLACK_SWAN_MULTIPLIER,
                wealthWeight: DEFAULT_WEALTH_WEIGHT,
                humanityWeight: DEFAULT_HUMANITY_WEIGHT,
            };

            // Create player setup
            const playerSetup: PlayerSetup = {
                companyName: companyName.trim(),
                industry: selectedIndustry,
                location: selectedLocation,
            };

            // Create game via API
            const response = await fetch('/api/game/new', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    playerName: companyName.trim(),
                    playerSetup,
                    config
                })
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || 'Failed to create game');
            }

            const data = await response.json();

            // Store playerId for later use
            if (typeof window !== 'undefined' && data.playerId) {
                localStorage.setItem(`its_player_${data.gameId}`, JSON.stringify({
                    playerId: data.playerId,
                    gameId: data.gameId
                }));
            }

            // Initialize store with game state
            initializeGameState(data.gameState);

            // Navigate to game
            await goto(`/game/${data.gameId}`);
        } catch (error) {
            console.error('Error creating game:', error);
            alert(error instanceof Error ? error.message : 'Failed to create game. Please try again.');
        } finally {
            isCreating = false;
        }
    }

    async function joinGame() {
        if (!selectedGameId) {
            alert('Please select a game to join');
            return;
        }

        if (!companyName.trim()) {
            alert('Please enter a company name');
            return;
        }

        isJoining = true;

        try {
            const playerSetup: PlayerSetup = {
                companyName: companyName.trim(),
                industry: selectedIndustry,
                location: selectedLocation,
            };

            const response = await fetch(`/api/game/${selectedGameId}/join`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    playerName: companyName.trim(),
                    playerSetup
                })
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || 'Failed to join game');
            }

            const data = await response.json();

            // Store playerId for later use
            if (typeof window !== 'undefined' && data.playerId) {
                localStorage.setItem(`its_player_${data.gameId}`, JSON.stringify({
                    playerId: data.playerId,
                    gameId: data.gameId
                }));
            }

            // Initialize store with game state
            initializeGameState(data.gameState);

            // Navigate to game
            await goto(`/game/${data.gameId}`);
        } catch (error) {
            console.error('Error joining game:', error);
            alert(error instanceof Error ? error.message : 'Failed to join game. Please try again.');
        } finally {
            isJoining = false;
        }
    }
</script>

<div class="min-h-screen bg-gray-900 text-white flex items-center justify-center p-4">
    <div class="game-panel p-8 max-w-2xl w-full">
        <h1 class="text-3xl font-bold mb-2">Into the Singularity</h1>
        <p class="text-gray-400 mb-6">Navigate your company through transformative decades</p>

        <div class="flex gap-4 mb-6">
            <button
                class="px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg hover:bg-gray-700 {!showJoinForm ? 'ring-2 ring-blue-500' : ''}"
                onclick={() => showJoinForm = false}
            >
                Create Game
            </button>
            <button
                class="px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg hover:bg-gray-700 {showJoinForm ? 'ring-2 ring-blue-500' : ''}"
                onclick={() => { showJoinForm = true; loadOpenGames(); }}
            >
                Join Game
            </button>
        </div>

        {#if !showJoinForm}
            <!-- Create Game Form -->
            <form onsubmit={(e) => { e.preventDefault(); createGame(); }} class="space-y-4">
                <div>
                    <label for="gameName" class="block text-sm font-medium mb-2">
                        Game Name
                    </label>
                    <input
                        id="gameName"
                        type="text"
                        bind:value={gameName}
                        placeholder="Enter game name"
                        class="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        required
                    />
                </div>

                <div>
                    <label for="maxPlayers" class="block text-sm font-medium mb-2">
                        Max Players
                    </label>
                    <input
                        id="maxPlayers"
                        type="number"
                        bind:value={maxPlayers}
                        min={DEFAULT_MIN_PLAYERS}
                        max={DEFAULT_MAX_PLAYERS_LIMIT}
                        class="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        required
                    />
                </div>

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
                    {isCreating ? 'Creating...' : 'Create Game'}
                </button>
            </form>
        {:else}
            <!-- Join Game Form -->
            <div class="space-y-4">
                <div>
                    <label for="companyNameJoin" class="block text-sm font-medium mb-2">
                        Company Name
                    </label>
                    <input
                        id="companyNameJoin"
                        type="text"
                        bind:value={companyName}
                        placeholder="Enter company name"
                        class="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        required
                    />
                </div>

                <div>
                    <label for="industryJoin" class="block text-sm font-medium mb-2">
                        Industry
                    </label>
                    <select
                        id="industryJoin"
                        bind:value={selectedIndustry}
                        class="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                        {#each industries as { key, name }}
                            <option value={key}>{name}</option>
                        {/each}
                    </select>
                </div>

                <div>
                    <label for="locationJoin" class="block text-sm font-medium mb-2">
                        Location
                    </label>
                    <select
                        id="locationJoin"
                        bind:value={selectedLocation}
                        class="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                        {#each locations as { key, name }}
                            <option value={key}>{name}</option>
                        {/each}
                    </select>
                </div>

                <div>
                    <div class="block text-sm font-medium mb-2">
                        Open Games
                    </div>
                    {#if loadingGames}
                        <div class="text-gray-400">Loading games...</div>
                    {:else if openGames.length === 0}
                        <div class="text-gray-400">No open games available</div>
                    {:else}
                        <div class="space-y-2 max-h-64 overflow-y-auto">
                            {#each openGames as game}
                                <button
                                    type="button"
                                    class="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg hover:bg-gray-700 text-left {selectedGameId === game.gameId ? 'ring-2 ring-blue-500' : ''}"
                                    onclick={() => selectedGameId = game.gameId}
                                >
                                    <div class="font-medium">{game.gameName}</div>
                                    <div class="text-sm text-gray-400">
                                        {game.playerCount} / {game.maxPlayers} players
                                    </div>
                                </button>
                            {/each}
                        </div>
                    {/if}
                </div>

                <button
                    type="button"
                    class="w-full game-button game-button-primary"
                    disabled={isJoining || !selectedGameId}
                    onclick={joinGame}
                >
                    {isJoining ? 'Joining...' : 'Join Game'}
                </button>
            </div>
        {/if}
    </div>
</div>
