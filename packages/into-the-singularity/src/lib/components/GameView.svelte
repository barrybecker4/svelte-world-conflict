<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { page } from '$app/stores';
    import { gameState, currentCompany, macroState, formatGameDate, updateGameState } from '$lib/stores/gameState';
    import { currencyMode, toggleCurrencyMode } from '$lib/stores/currencyDisplay';
    import { CurrencyDisplay } from '$lib/game/currencyDisplay';
    import { calculateLoanCost, calculateCreditAvailability } from '$lib/game/loans';
    import { GameWebSocketClient } from '$lib/client/websocket/GameWebSocketClient';
    import type { GameState, Company, GameStateData } from '$lib/game/types';
    import { logger } from 'multiplayer-framework/shared';
    import DashboardPage from './pages/DashboardPage.svelte';
    import CompanyPage from './pages/CompanyPage.svelte';
    import AllocatePage from './pages/AllocatePage.svelte';
    import WorkforcePage from './pages/WorkforcePage.svelte';
    import ResearchPage from './pages/ResearchPage.svelte';
    import MarketsPage from './pages/MarketsPage.svelte';
    import WorldPage from './pages/WorldPage.svelte';

    let wsClient: GameWebSocketClient | null = null;
    let timeRate = 5;
    let gameId: string | null = null;
    let playerId: string | null = null;
    let tickInterval: ReturnType<typeof setInterval> | null = null;
    let currentPage: 'dashboard' | 'company' | 'allocate' | 'workforce' | 'research' | 'markets' | 'world' = 'dashboard';

    $: state = $gameState;
    $: company = $currentCompany;
    $: macro = $macroState;
    $: mode = $currencyMode;
    
    // Create reactive currency display instance
    $: currencyDisplay = new CurrencyDisplay(mode);
    
    // Pre-compute formatted values for top bar (ensures reactivity)
    $: formattedCash = macro ? currencyDisplay.format(company?.cash || 0, currencyDisplay.getBtcPrice(macro)) : `$${(company?.cash || 0).toFixed(2)}`;
    $: formattedNetWorth = macro ? currencyDisplay.format(company?.netWorth || 0, currencyDisplay.getBtcPrice(macro)) : `$${(company?.netWorth || 0).toFixed(2)}`;

    onMount(async () => {
        // Get gameId from route
        gameId = $page.params.gameId;
        
        // Get playerId from localStorage or game state
        if (typeof window !== 'undefined') {
            const stored = localStorage.getItem(`its_player_${gameId}`);
            if (stored) {
                const data = JSON.parse(stored);
                playerId = data.playerId;
            }
        }
        
        // If no playerId, try to get from first company
        if (!playerId && state) {
            const firstCompany = Array.from(state.companies.values())[0];
            if (firstCompany) {
                playerId = firstCompany.founderId;
            }
        }

        // Update time rate from state
        if (state) {
            timeRate = state.timeControl.calculateActualRate();
        }

        // Connect websocket if we have gameId
        if (gameId && typeof window !== 'undefined') {
            try {
                wsClient = new GameWebSocketClient(playerId || undefined);
                
                // Handle game state updates
                wsClient.onGameUpdate((gameStateData: GameStateData) => {
                    if (gameStateData) {
                        updateGameState(gameStateData);
                        // Update time rate
                        if (gameStateData.timeControl) {
                            timeRate = gameStateData.timeControl.actualRate || gameStateData.timeControl.baseRate;
                        }
                    }
                });

                // Handle connection events
                wsClient.onConnected(() => {
                    logger.info('[GameView] WebSocket connected');
                });

                wsClient.onDisconnected(() => {
                    logger.warn('[GameView] WebSocket disconnected');
                });

                wsClient.onError((error) => {
                    logger.error('[GameView] WebSocket error:', error);
                });

                // Connect to game
                await wsClient.connect(gameId);
                logger.info(`[GameView] Connected to game ${gameId}`);
                
                // Start periodic tick processing (every 100ms to match server loop)
                // This ensures the server-side game loop processes time
                tickInterval = setInterval(async () => {
                    if (gameId) {
                        try {
                            await fetch(`/api/game/${gameId}/tick`, {
                                method: 'POST'
                            });
                        } catch (error) {
                            // Silently fail - server may not be processing ticks yet
                        }
                    }
                }, 100);
            } catch (error) {
                logger.error(`[GameView] Failed to connect websocket:`, error);
                // Continue without websocket - game will work but won't receive real-time updates
            }
        }
    });

    onDestroy(() => {
        if (tickInterval) {
            clearInterval(tickInterval);
            tickInterval = null;
        }
        if (wsClient) {
            wsClient.disconnect();
            wsClient = null;
        }
    });

    async function handleTimeRateChange(event: Event) {
        const target = event.target as HTMLInputElement;
        const newRate = parseFloat(target.value);
        timeRate = newRate;
        
        if (state && company && gameId && playerId) {
            // Update player's time vote locally
            state.timeControl.setPlayerVote(playerId, newRate);
            
            // Send vote to server
            try {
                const response = await fetch(`/api/game/${gameId}/action`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'time_vote',
                        playerId: playerId,
                        data: { rate: newRate }
                    })
                });
                
                if (!response.ok) {
                    logger.error(`Failed to send time vote: ${await response.text()}`);
                }
            } catch (error) {
                logger.error('Error sending time vote:', error);
            }
        }
    }

    // Currency formatter - must be called with mode in the expression for reactivity
    // Svelte needs to see mode referenced in the template to track changes
    function formatCurrencyReactive(amount: number): string {
        if (!macro) return `$${amount.toFixed(2)}`;
        const display = new CurrencyDisplay(mode);
        const btcPrice = display.getBtcPrice(macro);
        return display.format(amount, btcPrice);
    }
</script>

{#if state && company}
    <div class="h-screen flex flex-col bg-gray-900 text-white">
        <!-- Top Bar -->
        <div class="bg-gray-800 border-b border-gray-700 p-4">
            <div class="flex items-center justify-between">
                <div class="flex items-center gap-6">
                    <div>
                        <div class="text-sm text-gray-400">Date</div>
                        <div class="text-lg font-semibold">{formatGameDate(state.currentDate)}</div>
                    </div>
                    <div>
                        <div class="text-sm text-gray-400">Time Rate</div>
                        <div class="flex items-center gap-2">
                            <input
                                type="range"
                                min="0"
                                max="10"
                                step="0.1"
                                value={timeRate}
                                on:input={handleTimeRateChange}
                                class="w-32"
                            />
                            <span class="text-sm">{timeRate.toFixed(1)} days/sec</span>
                        </div>
                    </div>
                </div>
                <div class="flex items-center gap-6">
                    <div>
                        <div class="text-sm text-gray-400">Cash</div>
                        <div class="text-lg font-semibold">{formattedCash}</div>
                    </div>
                    <div>
                        <div class="text-sm text-gray-400">Net Worth</div>
                        <div class="text-lg font-semibold">{formattedNetWorth}</div>
                    </div>
                    <div>
                        <button
                            on:click={toggleCurrencyMode}
                            class="px-3 py-1 bg-gray-700 hover:bg-gray-600 rounded text-sm font-medium transition-colors"
                            title="Toggle currency display"
                        >
                            {mode === 'fiat' ? '$ USD' : '₿ BTC'}
                        </button>
                    </div>
                </div>
            </div>
        </div>

        <!-- Main Content -->
        <div class="flex flex-1 overflow-hidden">
            <!-- Left Sidebar -->
            <div class="w-64 bg-gray-800 border-r border-gray-700 p-4">
                <nav class="space-y-2">
                    <div class="text-xs uppercase text-gray-500 font-semibold mb-2">Navigation</div>
                    <button
                        on:click={() => currentPage = 'dashboard'}
                        class="w-full text-left block px-3 py-2 rounded {currentPage === 'dashboard' ? 'bg-gray-700 text-blue-400' : 'hover:bg-gray-700'}"
                    >
                        Dashboard
                    </button>
                    <button
                        on:click={() => currentPage = 'company'}
                        class="w-full text-left block px-3 py-2 rounded {currentPage === 'company' ? 'bg-gray-700 text-blue-400' : 'hover:bg-gray-700'}"
                    >
                        Company
                    </button>
                    <button
                        on:click={() => currentPage = 'allocate'}
                        class="w-full text-left block px-3 py-2 rounded {currentPage === 'allocate' ? 'bg-gray-700 text-blue-400' : 'hover:bg-gray-700'}"
                    >
                        Allocate
                    </button>
                    <button
                        on:click={() => currentPage = 'workforce'}
                        class="w-full text-left block px-3 py-2 rounded {currentPage === 'workforce' ? 'bg-gray-700 text-blue-400' : 'hover:bg-gray-700'}"
                    >
                        Workforce
                    </button>
                    <button
                        on:click={() => currentPage = 'research'}
                        class="w-full text-left block px-3 py-2 rounded {currentPage === 'research' ? 'bg-gray-700 text-blue-400' : 'hover:bg-gray-700'}"
                    >
                        Research
                    </button>
                    <button
                        on:click={() => currentPage = 'markets'}
                        class="w-full text-left block px-3 py-2 rounded {currentPage === 'markets' ? 'bg-gray-700 text-blue-400' : 'hover:bg-gray-700'}"
                    >
                        Markets
                    </button>
                    <button
                        on:click={() => currentPage = 'world'}
                        class="w-full text-left block px-3 py-2 rounded {currentPage === 'world' ? 'bg-gray-700 text-blue-400' : 'hover:bg-gray-700'}"
                    >
                        World
                    </button>
                </nav>
            </div>

            <!-- Main Panel -->
            <div class="flex-1 overflow-y-auto p-6">
                <div class="max-w-4xl mx-auto">
                    {#if currentPage === 'dashboard'}
                        <DashboardPage />
                    {:else if currentPage === 'company'}
                        <CompanyPage />
                    {:else if currentPage === 'allocate'}
                        <AllocatePage />
                    {:else if currentPage === 'workforce'}
                        <WorkforcePage />
                    {:else if currentPage === 'research'}
                        <ResearchPage />
                    {:else if currentPage === 'markets'}
                        <MarketsPage />
                    {:else if currentPage === 'world'}
                        <WorldPage />
                    {/if}
                </div>
            </div>
        </div>
    </div>
{:else}
    <div class="h-screen flex items-center justify-center bg-gray-900 text-white">
        <div>Loading game...</div>
    </div>
{/if}

