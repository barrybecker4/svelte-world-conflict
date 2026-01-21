<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { page } from '$app/stores';
    import { goto } from '$app/navigation';
    import { gameState, currentCompany, macroState, formatGameDate, updateGameState, setCurrentPlayerId } from '$lib/stores/gameState';
    import { currencyMode, toggleCurrencyMode } from '$lib/stores/currencyDisplay';
    import { formatCurrency as formatCurrencyUtil } from '$lib/utils/currencyFormatting';
    import { GameWebSocketClient } from '$lib/client/websocket/GameWebSocketClient';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import type { GameStateData, PlayerRecord } from '$lib/game/types';
    import { logger } from 'multiplayer-framework/shared';
    import DashboardPage from './pages/DashboardPage.svelte';
    import CompanyPage from './pages/CompanyPage.svelte';
    import AllocatePage from './pages/AllocatePage.svelte';
    import WorkforcePage from './pages/WorkforcePage.svelte';
    import ResearchPage from './pages/ResearchPage.svelte';
    import MarketsPage from './pages/MarketsPage.svelte';
    import WorldPage from './pages/WorldPage.svelte';
    import EventsPage from './pages/EventsPage.svelte';
    import BlackSwanEventDialog from './BlackSwanEventDialog.svelte';
    import BankruptcyDialog from './BankruptcyDialog.svelte';
    import DeclareBankruptcyConfirmModal from './DeclareBankruptcyConfirmModal.svelte';
    import { FeedbackButton, FeedbackDialog } from 'shared-ui';
    import type { ActiveEvent } from '$lib/game/types';
    import BankruptcyIcon from './icons/BankruptcyIcon.svg?raw';

    let wsClient: GameWebSocketClient | null = null;
    let requestedTimeRate = $state(1);
    let gameId: string | null = null;
    let playerId: string | null = null;
    let tickInterval: ReturnType<typeof setInterval> | null = null;
    let updateInterval: ReturnType<typeof setInterval> | null = null;
    let currentPage: 'dashboard' | 'company' | 'allocate' | 'workforce' | 'research' | 'markets' | 'world' | 'events' = $state('dashboard');
    let blackSwanEvent = $state<ActiveEvent | null>(null);
    let lastEventCount = 0;
    let showFeedbackDialog = $state(false);
    let playerName = $state<string | undefined>(undefined);
    let bankruptCompany = $state<import('$lib/game/types').Company | null>(null);
    let previousCompanyStatus: 'active' | 'bankrupt' | 'acquired' | null = null;
    let showDeclareBankruptcyModal = $state(false);
    let isDeclaringBankruptcy = $state(false);
    let hasQuitGame = $state(false);

    let gameStateData = $derived($gameState);
    let company = $derived($currentCompany);
    let macro = $derived($macroState);
    let mode = $derived($currencyMode);
    let myPlayerName = $derived(playerName);
    let showLeaveActions = $derived(hasQuitGame || company?.status !== 'active');

    // Calculate actual time rate from gameStateData
    // Note: We pass undefined for humanPlayerIds on client-side since we don't have direct access to players array.
    // This is fine because we've fixed the factory to not set AI votes, so all votes should be from human players.
    let actualTimeRate = $derived(gameStateData ? gameStateData.timeControl.calculateActualRate() : 1);

    // Pre-compute formatted values for top bar (ensures reactivity)
    let formattedCash = $derived(formatCurrencyUtil(company?.cash || 0, macro, mode));
    let formattedNetWorth = $derived(formatCurrencyUtil(company?.netWorth || 0, macro, mode));

    // Fetch player name when we have gameId and playerId
    $effect(() => {
        if (gameId && playerId && typeof window !== 'undefined') {
            fetch(`/api/game/${gameId}`)
                .then(async res => res.ok ? (await res.json()) as { players?: PlayerRecord[] } : null)
                .then((data) => {
                    if (data?.players) {
                        const player = data.players.find(p => p.playerId === playerId);
                        if (player) {
                            playerName = player.name;
                        }
                    }
                })
                .catch(err => logger.warn('Failed to fetch player name:', err));
        }
    });

    onMount(async () => {
        // Get gameId from route
        gameId = $page.params.gameId || null;

        // Get playerId from localStorage or game state
        if (typeof window !== 'undefined' && gameId) {
            const creatorInfo = loadGameCreator(gameId);
            if (creatorInfo?.playerId) {
                playerId = creatorInfo.playerId;
                // Set playerId in the store so currentCompany updates correctly
                setCurrentPlayerId(playerId);
            }
        }

        // If no playerId, try to get from first company
        if (!playerId && gameStateData) {
            const firstCompany = Array.from(gameStateData.companies.values())[0];
            if (firstCompany) {
                playerId = firstCompany.founderId;
                setCurrentPlayerId(playerId);
            }
        }

        // Update requested time rate from gameStateData
        if (gameStateData && playerId) {
            const playerVote = gameStateData.timeControl.playerVotes.get(playerId);
            if (playerVote !== undefined) {
                requestedTimeRate = playerVote;
            }
        }

        // Initialize previous company status
        if (company) {
            previousCompanyStatus = company.status;
        }

        // Connect websocket if we have gameId
        if (gameId && typeof window !== 'undefined') {
            try {
                wsClient = new GameWebSocketClient(playerId || undefined);

                // Handle game state updates
                wsClient.onGameUpdate((gameStateData: GameStateData) => {
                    if (gameStateData) {
                        updateGameState(gameStateData, playerId);
                        // Check for bankruptcy after state update
                        if (company) {
                            const currentStatus = company.status;
                            if (previousCompanyStatus === 'active' && currentStatus === 'bankrupt') {
                                bankruptCompany = company;
                            }
                            previousCompanyStatus = currentStatus;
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

                // Start periodic tick processing (every 1 second)
                // The server can process multiple days per tick, so 1 second is sufficient
                // even at high time rates (e.g., 10 days/sec will process 10 days in one tick)
                // When time rate is 0, the server efficiently skips processing, so no need to skip ticks
                tickInterval = setInterval(async () => {
                    if (gameId) {
                        try {
                            const response = await fetch(`/api/game/${gameId}/tick`, {
                                method: 'POST'
                            });
                            const result = await response.json() as { gameState?: GameStateData };
                            if (result?.gameState) {
                                updateGameState(result.gameState);
                            }
                        } catch (error) {
                            // Silently fail - server may not be processing ticks yet
                        }
                    }
                }, 1000);

                // Start periodic UI updates (every 1 second) to ensure metrics refresh
                updateInterval = setInterval(() => {
                    // Trigger reactivity by accessing gameStateData
                    if (gameStateData && company) {
                        // Force reactivity by reading gameStateData properties
                        const _ = gameStateData.currentDate;
                        
                        // Check for new black swan events
                        const currentEventCount = gameStateData.macro.activeEvents.length;
                        if (currentEventCount > lastEventCount) {
                            // New black swan event detected
                            const newEvents = gameStateData.macro.activeEvents.slice(lastEventCount);
                            if (newEvents.length > 0) {
                                blackSwanEvent = newEvents[0];
                            }
                        }
                        lastEventCount = currentEventCount;

                        // Check for bankruptcy
                        const currentStatus = company.status;
                        if (previousCompanyStatus === 'active' && currentStatus === 'bankrupt') {
                            // Company just went bankrupt - show dialog
                            bankruptCompany = company;
                        }
                        previousCompanyStatus = currentStatus;
                    }
                }, 1000);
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
        if (updateInterval) {
            clearInterval(updateInterval);
            updateInterval = null;
        }
        if (timeRateDebounceTimer) {
            clearTimeout(timeRateDebounceTimer);
            timeRateDebounceTimer = null;
        }
        if (pendingTimeRateRequest) {
            pendingTimeRateRequest.abort();
            pendingTimeRateRequest = null;
        }
        if (wsClient) {
            wsClient.disconnect();
            wsClient = null;
        }
    });

    // Debounce timer for time rate changes
    let timeRateDebounceTimer: ReturnType<typeof setTimeout> | null = null;
    let pendingTimeRateRequest: AbortController | null = null;

    async function handleTimeRateChange(event: Event) {
        const target = event.target as HTMLInputElement;
        const newRate = parseFloat(target.value);
        requestedTimeRate = newRate;

        if (gameStateData && company && gameId && playerId) {
            // Update player's time vote locally (optimistic update)
            const clampedRate = Math.max(0, Math.min(10, newRate));
            gameStateData.timeControl.playerVotes.set(playerId, clampedRate);

            // Cancel any pending request
            if (pendingTimeRateRequest) {
                pendingTimeRateRequest.abort();
            }

            // Clear existing debounce timer
            if (timeRateDebounceTimer) {
                clearTimeout(timeRateDebounceTimer);
            }

            // Debounce: wait 300ms after user stops moving slider before sending
            timeRateDebounceTimer = setTimeout(async () => {
                await sendTimeRateVote(newRate, 0);
            }, 300);
        }
    }

    async function sendTimeRateVote(rate: number, retryCount: number = 0): Promise<void> {
        if (!gameId || !playerId) return;

        // Cancel any existing request
        if (pendingTimeRateRequest) {
            pendingTimeRateRequest.abort();
        }

        const controller = new AbortController();
        pendingTimeRateRequest = controller;

        try {
            const response = await fetch(`/api/game/${gameId}/action`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'time_vote',
                    playerId: playerId,
                    data: { rate: rate }
                }),
                signal: controller.signal
            });

            if (response.status === 409) {
                // Version conflict - retry with exponential backoff
                const errorData = await response.json() as { 
                    expectedLastUpdateAt?: number; 
                    actualLastUpdateAt?: number;
                };
                
                if (retryCount < 3) {
                    // Wait a bit before retrying (exponential backoff: 50ms, 100ms, 200ms)
                    const delay = 50 * Math.pow(2, retryCount);
                    await new Promise(resolve => setTimeout(resolve, delay));
                    
                    // Reload game state to get latest lastUpdateAt
                    try {
                        const gameResponse = await fetch(`/api/game/${gameId}`);
                        if (gameResponse.ok) {
                            const gameData = await gameResponse.json() as { gameState?: any };
                            if (gameData.gameState) {
                                // Update local state with latest
                                updateGameState(gameData.gameState, playerId);
                            }
                        }
                    } catch (e) {
                        // Ignore errors loading game state
                    }
                    
                    // Retry with same rate
                    return await sendTimeRateVote(rate, retryCount + 1);
                } else {
                    logger.warn(`Time rate vote failed after ${retryCount} retries: version conflict`);
                }
            } else if (!response.ok) {
                const errorText = await response.text();
                logger.error(`Failed to send time vote: ${errorText}`);
            }
        } catch (error) {
            // Ignore abort errors (cancelled requests)
            if (error instanceof Error && error.name === 'AbortError') {
                return;
            }
            logger.error('Error sending time vote:', error);
        } finally {
            if (pendingTimeRateRequest === controller) {
                pendingTimeRateRequest = null;
            }
        }
    }

    async function declareBankruptcy(retryCount: number = 0): Promise<void> {
        if (!gameId || !playerId) return;

        try {
            const response = await fetch(`/api/game/${gameId}/action`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'declare_bankruptcy',
                    playerId,
                    data: {}
                })
            });

            if (response.status === 409 && retryCount < 3) {
                const delay = 50 * Math.pow(2, retryCount);
                await new Promise(resolve => setTimeout(resolve, delay));
                return await declareBankruptcy(retryCount + 1);
            }

            if (!response.ok) {
                const errorText = await response.text().catch(() => '');
                throw new Error(errorText || 'Failed to declare bankruptcy');
            }

            hasQuitGame = true;
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            logger.error('[GameView] Failed to declare bankruptcy:', err);
            alert(`Failed to declare bankruptcy: ${message}`);
        }
    }

    function handleLeaveToHome() {
        goto('/');
    }
</script>

{#if gameStateData && company}
    <div class="h-screen flex flex-col bg-gray-900 text-white">
        <!-- Top Bar -->
        <div class="bg-gray-800 border-b border-gray-700 p-4">
            <div class="flex items-center justify-between">
                <div class="flex items-center gap-6">
                    <div>
                        <div class="text-sm text-gray-400">Date</div>
                        <div class="text-lg font-semibold">{formatGameDate(gameStateData.currentDate)}</div>
                    </div>
                    <div>
                        <div class="text-sm text-gray-400">Time Rate</div>
                        <div class="flex flex-col gap-1">
                            <div class="flex items-center gap-2">
                                <input
                                    type="range"
                                    min="0"
                                    max="10"
                                    step="0.1"
                                    value={requestedTimeRate}
                                    oninput={handleTimeRateChange}
                                    class="w-32"
                                />
                                <span class="text-sm">Requested: {requestedTimeRate.toFixed(1)} days/sec</span>
                            </div>
                            <div class="text-xs text-gray-500 ml-36">
                                Actual: {actualTimeRate.toFixed(1)} days/sec
                            </div>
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
                            onclick={toggleCurrencyMode}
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
                        onclick={() => currentPage = 'dashboard'}
                        class="w-full text-left block px-3 py-2 rounded {currentPage === 'dashboard' ? 'bg-gray-700 text-blue-400' : 'hover:bg-gray-700'}"
                    >
                        Dashboard
                    </button>
                    <button
                        onclick={() => currentPage = 'company'}
                        class="w-full text-left block px-3 py-2 rounded {currentPage === 'company' ? 'bg-gray-700 text-blue-400' : 'hover:bg-gray-700'}"
                    >
                        Company
                    </button>
                    <button
                        onclick={() => currentPage = 'allocate'}
                        class="w-full text-left block px-3 py-2 rounded {currentPage === 'allocate' ? 'bg-gray-700 text-blue-400' : 'hover:bg-gray-700'}"
                    >
                        Allocate
                    </button>
                    <button
                        onclick={() => currentPage = 'workforce'}
                        class="w-full text-left block px-3 py-2 rounded {currentPage === 'workforce' ? 'bg-gray-700 text-blue-400' : 'hover:bg-gray-700'}"
                    >
                        Workforce
                    </button>
                    <button
                        onclick={() => currentPage = 'research'}
                        class="w-full text-left block px-3 py-2 rounded {currentPage === 'research' ? 'bg-gray-700 text-blue-400' : 'hover:bg-gray-700'}"
                    >
                        Research
                    </button>
                    <button
                        onclick={() => currentPage = 'markets'}
                        class="w-full text-left block px-3 py-2 rounded {currentPage === 'markets' ? 'bg-gray-700 text-blue-400' : 'hover:bg-gray-700'}"
                    >
                        Markets
                    </button>
                    <button
                        onclick={() => currentPage = 'world'}
                        class="w-full text-left block px-3 py-2 rounded {currentPage === 'world' ? 'bg-gray-700 text-blue-400' : 'hover:bg-gray-700'}"
                    >
                        World
                    </button>
                    <button
                        onclick={() => currentPage = 'events'}
                        class="w-full text-left block px-3 py-2 rounded {currentPage === 'events' ? 'bg-gray-700 text-blue-400' : 'hover:bg-gray-700'}"
                    >
                        Events
                    </button>

                    <div class="mt-4 pt-4 border-t border-gray-700 nav-actions-row">
                        {#if showLeaveActions}
                            <button
                                class="flex-1 game-button game-button-primary"
                                onclick={handleLeaveToHome}
                            >
                                Leave
                            </button>
                        {:else}
                            <button
                                class="bankrupt-button"
                                title="Declare bankruptcy (quit playing)"
                                onclick={() => showDeclareBankruptcyModal = true}
                                disabled={isDeclaringBankruptcy}
                                aria-label="Declare bankruptcy"
                            >
                                <span class="bankruptcy-icon" aria-hidden="true">{@html BankruptcyIcon}</span>
                            </button>
                        {/if}

                        <div class="shrink-0">
                            <FeedbackButton onclick={() => showFeedbackDialog = true} />
                        </div>
                    </div>
                </nav>
            </div>

            <!-- Main Panel -->
            <div class="flex-1 overflow-y-auto p-6">
                <div class="{currentPage === 'research' || currentPage === 'world' ? 'w-full h-full' : 'max-w-4xl'}">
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
                    {:else if currentPage === 'events'}
                        <EventsPage />
                    {/if}
                </div>
            </div>
        </div>

        <!-- Black Swan Event Dialog -->
        <BlackSwanEventDialog event={blackSwanEvent} onClose={() => blackSwanEvent = null} />

        <!-- Bankruptcy Dialog -->
        <BankruptcyDialog company={bankruptCompany} onClose={() => bankruptCompany = null} />

        <DeclareBankruptcyConfirmModal
            isOpen={showDeclareBankruptcyModal}
            isProcessing={isDeclaringBankruptcy}
            onCancel={() => { if (!isDeclaringBankruptcy) showDeclareBankruptcyModal = false; }}
            onConfirm={async () => {
                if (!gameId || !playerId) return;
                isDeclaringBankruptcy = true;
                await declareBankruptcy();
                isDeclaringBankruptcy = false;
                showDeclareBankruptcyModal = false;
            }}
        />

        <!-- Feedback Dialog -->
        <FeedbackDialog
            isOpen={showFeedbackDialog}
            gameName="Into the Singularity"
            gameVersion="1.0.0"
            playerName={myPlayerName}
            onclose={() => showFeedbackDialog = false}
        />
    </div>
{:else}
    <div class="h-screen flex items-center justify-center bg-gray-900 text-white">
        <div>Loading game...</div>
    </div>
{/if}

<style>
    .bankrupt-button {
        padding: 0.25rem;
        border-radius: 0.375rem;
        background-color: #dc2626;
        color: white;
        border: none;
        cursor: pointer;
        transition: all 0.2s;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 2rem;
        height: 2rem;
        flex: 0 0 auto;
    }

    .bankrupt-button:hover {
        background-color: #b91c1c;
        transform: translateY(-1px);
        box-shadow: 0 4px 8px rgba(220, 38, 38, 0.35);
    }

    .bankrupt-button:active {
        transform: translateY(0);
    }

    .bankrupt-button:disabled {
        background-color: #475569;
        color: #94a3b8;
        cursor: not-allowed;
        opacity: 0.6;
        transform: none;
        box-shadow: none;
    }

    .bankruptcy-icon {
        display: inline-flex;
        width: 100%;
        height: 100%;
    }

    .bankruptcy-icon :global(svg) {
        width: 100%;
        height: 100%;
        display: block;
    }

    .nav-actions-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }

    .shrink-0 {
        flex: 0 0 auto;
    }
</style>
