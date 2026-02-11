<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { get } from 'svelte/store';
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
    import DealModal from './modals/DealModal.svelte';
    import PolicyQuestionModal from './PolicyQuestionModal.svelte';
    import { FeedbackButton, FeedbackDialog } from 'shared-ui';
    import CurrencyAmount from '$lib/components/CurrencyAmount.svelte';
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
    let showDealModal = $state(false);
    let showPolicyModal = $state(false);
    let policyQuestionsPrompted = $state<Set<string>>(new Set());
    let lastPolicyDebugLog = 0;
    let isSendingBootVote = $state(false);
    let hasSentReconnectThisSession = $state(false);

    let gameStateData = $derived($gameState);
    let company = $derived($currentCompany);
    let macro = $derived($macroState);
    let mode = $derived($currencyMode);
    let myPlayerName = $derived(playerName);
    let showLeaveActions = $derived(hasQuitGame || company?.status !== 'active');

    // Away player (tab left) and boot vote state from macro
    let awayPlayerId = $derived(macro?.awayPlayerId ?? null);
    let awayPlayerName = $derived(macro?.awayPlayerName ?? null);
    let bootVotes = $derived(macro?.bootVotes ?? new Set<string>());
    let haveIVotedToBoot = $derived(
        !!(playerId && (bootVotes instanceof Set ? bootVotes.has(playerId) : Array.isArray(bootVotes) && (bootVotes as string[]).includes(playerId)))
    );
    let showAwayBanner = $derived(!!(awayPlayerId && awayPlayerName && awayPlayerId !== playerId && company?.status === 'active'));

    // First pending policy question the player hasn't voted on
    let pendingPolicyQuestion = $derived.by(() => {
        const m = macro?.pendingPolicyQuestions;
        if (!m?.length || !playerId || company?.status !== 'active') return null;
        for (const pq of m) {
            if (pq.resolved) continue;
            const voted = pq.votes instanceof Map ? pq.votes.has(playerId) : playerId in (pq.votes || {});
            if (!voted) return pq;
        }
        return null;
    });

    // Policy vote countdown: any unresolved pending has time paused
    let hasPolicyVotePending = $derived(
        (macro?.pendingPolicyQuestions?.some((pq) => !pq.resolved) ?? false)
    );
    // Earliest deadline among all pending (for banner and for driving countdown tick)
    let earliestPolicyDeadlineAt = $derived.by(() => {
        const m = macro?.pendingPolicyQuestions;
        if (!m?.length) return null;
        let earliest: number | null = null;
        for (const pq of m) {
            if (pq.resolved || pq.voteDeadlineAt == null) continue;
            if (earliest == null || pq.voteDeadlineAt < earliest) earliest = pq.voteDeadlineAt;
        }
        return earliest;
    });
    let policyCountdownNow = $state(0);
    $effect(() => {
        const deadline = earliestPolicyDeadlineAt;
        if (deadline == null) return;
        policyCountdownNow = Date.now();
        const id = setInterval(() => {
            policyCountdownNow = Date.now();
        }, 1000);
        return () => clearInterval(id);
    });
    function formatPolicyCountdown(deadlineAt: number | undefined, now: number): string | null {
        if (deadlineAt == null) return null;
        const remainingMs = Math.max(0, deadlineAt - now);
        const s = Math.floor(remainingMs / 1000);
        const m = Math.floor(s / 60);
        return `${m}:${(s % 60).toString().padStart(2, '0')}`;
    }
    let policyCountdownLabel = $derived.by(() => {
        const pq = pendingPolicyQuestion;
        const at = pq?.voteDeadlineAt;
        if (at == null) return null;
        return formatPolicyCountdown(at, policyCountdownNow || Date.now());
    });
    let bannerCountdownLabel = $derived.by(() => {
        const at = earliestPolicyDeadlineAt;
        if (at == null) return null;
        return formatPolicyCountdown(at, policyCountdownNow || Date.now());
    });

    // Store players for calculating actual time rate
    let players = $state<PlayerRecord[]>([]);

    // Track a counter that increments when votes change to force reactivity
    let voteUpdateCounter = $state(0);

    // Calculate actual time rate from gameStateData, filtering by human players only
    let actualTimeRate = $derived.by(() => {
        // Access voteUpdateCounter to ensure this recalculates when votes change
        const _ = voteUpdateCounter;

        if (!gameStateData) return 1;

        // Start with all players who have votes (assume human unless proven otherwise)
        const humanPlayerIds = new Set<string>();
        for (const [voterId] of gameStateData.timeControl.playerVotes.entries()) {
            humanPlayerIds.add(voterId);
        }

        // Remove known AI players if we have the players array loaded
        if (players.length > 0) {
            const aiPlayerIds = new Set(players.filter(p => p.isAI).map(p => p.playerId));
            for (const aiId of aiPlayerIds) {
                humanPlayerIds.delete(aiId);
            }
        }

        // Read all votes to ensure reactivity
        const allVotes = Array.from(gameStateData.timeControl.playerVotes.entries());
        const votesSize = gameStateData.timeControl.playerVotes.size;

        //logger.info(`[ActualTimeRate] playerId=${playerId}, players=${players.length}, humanPlayerIds=[${Array.from(humanPlayerIds)}], allVotes=${JSON.stringify(allVotes)}, votesSize=${votesSize}`);

        const rate = gameStateData.timeControl.calculateActualRate(humanPlayerIds.size > 0 ? humanPlayerIds : undefined);
        //logger.info(`[ActualTimeRate] Calculated rate=${rate}`);
        return rate;
    });

    // Fetch players when we have gameId (for player name and time rate calculation)
    $effect(() => {
        if (gameId && typeof window !== 'undefined') {
            fetch(`/api/game/${gameId}`)
                .then(async res => {
                    if (!res.ok) {
                        logger.warn(`Failed to fetch game data: ${res.status} ${res.statusText}`);
                        return null;
                    }
                    return (await res.json()) as { players?: PlayerRecord[] };
                })
                .then((data) => {
                    logger.info(`[GameView] Fetched game data: ${JSON.stringify(data)}`);
                    if (data?.players) {
                        players = data.players;
                        logger.info(`[GameView] Set players array: ${players.length} players, IDs: [${players.map(p => p.playerId)}]`);
                        if (playerId) {
                            const player = data.players.find(p => p.playerId === playerId);
                            if (player) {
                                playerName = player.name;
                            }
                        }
                    } else {
                        logger.warn('[GameView] No players in fetched data');
                    }
                })
                .catch(err => logger.warn('Failed to fetch players:', err));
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
                        // Preserve current player's local vote if it hasn't been sent to server yet
                        // Note: gameStateData has serialized Record, $gameState has deserialized Map
                        const localVote = playerId && $gameState?.timeControl.playerVotes.get(playerId);
                        const serverVote = playerId && gameStateData.timeControl.playerVotes[playerId];
                        const shouldPreserveLocalVote = localVote !== undefined && localVote !== serverVote;

                        const pendingInState = gameStateData?.macro?.pendingPolicyQuestions;
                        if (pendingInState?.length) {
                            logger.info(
                                `[GameView] WebSocket update has ${pendingInState.length} pending policy question(s): [${pendingInState.map((pq: any) => pq.question?.id).join(', ')}]`
                            );
                        }
                        updateGameState(gameStateData, playerId);

                        // After refresh/reconnect: tell server we are present so "vote to boot" clears for others
                        if (playerId && gameId && !hasSentReconnectThisSession) {
                            const companiesObj = gameStateData.companies;
                            const companiesList = companiesObj instanceof Map
                                ? Array.from(companiesObj.values())
                                : Object.values(companiesObj || {});
                            const myCompany = companiesList.find((c: { founderId?: string }) => c.founderId === playerId);
                            if (myCompany?.status === 'active') {
                                hasSentReconnectThisSession = true;
                                fetch(`/api/game/${gameId}/player-event`, {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ type: 'reconnect', playerId, timestamp: Date.now() })
                                }).catch(() => {});
                                const votes = gameStateData.timeControl?.playerVotes;
                                const rate = votes
                                    ? (votes instanceof Map ? votes.get(playerId) : votes[playerId])
                                    : requestedTimeRate;
                                sendTimeRateVote(typeof rate === 'number' ? rate : requestedTimeRate, 0);
                            }
                        }

                        // Restore local vote if it was more recent than server's (optimistic update)
                        if (shouldPreserveLocalVote && playerId && typeof localVote === 'number') {
                            const updatedState = $gameState;
                            if (updatedState) {
                                updatedState.timeControl.playerVotes.set(playerId, localVote);
                            }
                        }

                        // Increment counter to force reactivity when votes change from server
                        voteUpdateCounter++;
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

                await wsClient.connect(gameId);
                logger.info(`[GameView] Connected to game ${gameId}`);
            } catch (error) {
                logger.error(`[GameView] Failed to connect websocket:`, error);
            }
        }

        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', onVisibilityChange);
        }

        // Tick polling and update interval run regardless of WebSocket (set up when we have gameId)
        if (gameId && typeof window !== 'undefined') {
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
                                // Preserve current player's local vote if it hasn't been sent to server yet
                                // Note: result.gameState has serialized Record, $gameState has deserialized Map
                                const localVote = playerId && $gameState?.timeControl.playerVotes.get(playerId);
                                const serverVote = playerId && result.gameState.timeControl.playerVotes[playerId];
                                const shouldPreserveLocalVote = localVote !== undefined && localVote !== serverVote;

                                const pendingInState = result.gameState?.macro?.pendingPolicyQuestions;
                                if (pendingInState?.length) {
                                    logger.info(
                                        `[GameView] Tick response has ${pendingInState.length} pending policy question(s): [${pendingInState.map((pq: any) => pq.question?.id).join(', ')}]`
                                    );
                                }
                                updateGameState(result.gameState);

                                // After refresh/reconnect: tell server we are present so "vote to boot" clears for others
                                if (playerId && gameId && !hasSentReconnectThisSession && result.gameState) {
                                    const gs = result.gameState;
                                    const companiesObj = gs.companies;
                                    const companiesList = companiesObj instanceof Map
                                        ? Array.from(companiesObj.values())
                                        : Object.values(companiesObj || {});
                                    const myCompany = companiesList.find((c: { founderId?: string }) => c.founderId === playerId);
                                    if (myCompany?.status === 'active') {
                                        hasSentReconnectThisSession = true;
                                        fetch(`/api/game/${gameId}/player-event`, {
                                            method: 'POST',
                                            headers: { 'Content-Type': 'application/json' },
                                            body: JSON.stringify({ type: 'reconnect', playerId, timestamp: Date.now() })
                                        }).catch(() => {});
                                        const votes = gs.timeControl?.playerVotes;
                                        const rate = votes
                                            ? (votes instanceof Map ? votes.get(playerId) : votes[playerId])
                                            : requestedTimeRate;
                                        sendTimeRateVote(typeof rate === 'number' ? rate : requestedTimeRate, 0);
                                    }
                                }

                                // Restore local vote if it was more recent than server's (optimistic update)
                                if (shouldPreserveLocalVote && playerId && typeof localVote === 'number') {
                                    const updatedState = $gameState;
                                    if (updatedState) {
                                        updatedState.timeControl.playerVotes.set(playerId, localVote);
                                    }
                                }

                                voteUpdateCounter++;
                            }
                        } catch (error) {
                            // Silently fail - server may not be processing ticks yet
                        }
                    }
                }, 1000);

                // Start periodic UI updates (every 1 second) to ensure metrics refresh
                updateInterval = setInterval(() => {
                    const now = Date.now();
                    const shouldLogPolicy = now - lastPolicyDebugLog > 30000;
                    if (gameStateData && company) {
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

                        // Auto-show policy modal when new pending question appears (once per question)
                        const pending = gameStateData.macro.pendingPolicyQuestions;
                        if (pending?.length || shouldLogPolicy) {
                            lastPolicyDebugLog = now;
                            const unresolved = pending?.filter((pq: any) => !pq.resolved) ?? [];
                            const firstUnvoted = unresolved.find((pq: any) =>
                                pq.votes instanceof Map ? !pq.votes.has(playerId) : !(playerId != null && playerId in (pq.votes || {}))
                            );
                            logger.info(
                                `[GameView] Policy check: pending=${pending?.length ?? 0}, unresolved=${unresolved.length}, ` +
                                    `playerId=${playerId ?? 'null'}, companyStatus=${company?.status ?? 'n/a'}, ` +
                                    `firstUnvoted=${firstUnvoted?.question?.id ?? 'none'}`
                            );
                        }
                        if (pending?.length && playerId && company.status === 'active') {
                            const firstUnvoted = pending.find((pq: any) => {
                                if (pq.resolved) return false;
                                return pq.votes instanceof Map ? !pq.votes.has(playerId) : !(playerId != null && playerId in (pq.votes || {}));
                            });
                            if (firstUnvoted && !policyQuestionsPrompted.has(firstUnvoted.question.id)) {
                                policyQuestionsPrompted.add(firstUnvoted.question.id);
                                showPolicyModal = true;
                                logger.info(`[GameView] Opening policy modal for question "${firstUnvoted.question.id}"`);
                            }
                        }
                    } else if (shouldLogPolicy) {
                        lastPolicyDebugLog = now;
                        logger.info(
                            `[GameView] Policy check (waiting for state): gameStateData=${!!gameStateData}, company=${!!company}`
                        );
                    }
                }, 1000);
        }
    });

    onDestroy(() => {
        if (typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', onVisibilityChange);
        }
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

    function onVisibilityChange() {
        if (typeof document === 'undefined' || document.visibilityState !== 'visible') return;
        if (!gameId || !playerId || get(currentCompany)?.status !== 'active') return;
        sendTimeRateVote(requestedTimeRate);
        fetch(`/api/game/${gameId}/player-event`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'reconnect', playerId, timestamp: Date.now() })
        }).catch(() => {});
    }

    async function sendBootVote() {
        if (!gameId || !playerId || isSendingBootVote) return;
        isSendingBootVote = true;
        try {
            const response = await fetch(`/api/game/${gameId}/action`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'boot_vote', playerId, data: {} })
            });
            if (!response.ok) {
                const err = await response.json().catch(() => ({ error: 'Failed' }));
                logger.warn('[GameView] Boot vote failed:', err);
            }
        } finally {
            isSendingBootVote = false;
        }
    }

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

            // Use Map.set directly since TimeControl interface exposes playerVotes
            gameStateData.timeControl.playerVotes.set(playerId, clampedRate);

            // Increment counter to force reactivity
            voteUpdateCounter++;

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

                                // Restore the vote we're trying to send (since we're about to retry)
                                if (playerId) {
                                    const updatedState = $gameState;
                                    if (updatedState) {
                                        const clampedRate = Math.max(0, Math.min(10, rate));
                                        updatedState.timeControl.playerVotes.set(playerId, clampedRate);
                                        voteUpdateCounter++;
                                    }
                                }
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

    async function handlePolicyVote(
        questionId: string,
        vote: 'yes' | 'no',
        lobbyDollars: number,
        retryCount: number = 0
    ) {
        if (!gameId || !playerId) return;
        try {
            const response = await fetch(`/api/game/${gameId}/action`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'policy_vote',
                    playerId,
                    data: { questionId, vote, lobbyDollars }
                })
            });
            if (response.status === 409 && retryCount < 3) {
                const delay = 50 * Math.pow(2, retryCount);
                await new Promise((resolve) => setTimeout(resolve, delay));
                return await handlePolicyVote(questionId, vote, lobbyDollars, retryCount + 1);
            }
            if (!response.ok) {
                const err = (await response.json().catch(() => ({ error: 'Failed to submit vote' }))) as {
                    error?: string;
                };
                alert(err.error || 'Failed to submit vote');
            }
            showPolicyModal = false;
        } catch (err: unknown) {
            logger.error('[GameView] Failed to submit policy vote:', err);
            alert(err instanceof Error ? err.message : 'Failed to submit vote');
        }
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
                        <div class="text-lg font-semibold"><CurrencyAmount value={formatCurrencyUtil(company?.cash || 0, macro, mode)} /></div>
                    </div>
                    <div>
                        <div class="text-sm text-gray-400">Net Worth</div>
                        <div class="text-lg font-semibold"><CurrencyAmount value={formatCurrencyUtil(company?.netWorth || 0, macro, mode)} /></div>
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
                    {#if pendingPolicyQuestion && !showPolicyModal}
                        <button
                            onclick={() => showPolicyModal = true}
                            class="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 rounded font-medium"
                        >
                            Policy Decision Pending
                            {#if policyCountdownLabel}
                                ({policyCountdownLabel})
                            {/if}
                        </button>
                    {/if}
                </div>
            </div>
        </div>

        <!-- Policy vote: time paused pending decision -->
        {#if hasPolicyVotePending}
            <div class="bg-cyan-900/80 border-b border-cyan-600/50 px-4 py-2 flex items-center justify-between gap-4 flex-wrap">
                <p class="text-cyan-100 text-sm">
                    Time is paused pending the policy decision vote.
                    {#if bannerCountdownLabel}
                        Time resumes in <strong>{bannerCountdownLabel}</strong>.
                    {/if}
                </p>
                {#if pendingPolicyQuestion && !showPolicyModal}
                    <button
                        type="button"
                        class="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded font-medium text-sm"
                        onclick={() => showPolicyModal = true}
                    >
                        Vote now
                    </button>
                {/if}
            </div>
        {/if}

        <!-- Away player banner: time stopped, vote to boot -->
        {#if showAwayBanner}
            <div class="bg-amber-900/80 border-b border-amber-600/50 px-4 py-3 flex items-center justify-between gap-4 flex-wrap">
                <p class="text-amber-100 text-sm">
                    Time stopped because <strong>{awayPlayerName}</strong> left. Do you want to vote to boot them?
                </p>
                {#if haveIVotedToBoot}
                    <span class="text-amber-200 text-sm">You voted to boot. Waiting for others.</span>
                {:else}
                    <button
                        type="button"
                        class="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded font-medium text-sm disabled:opacity-50"
                        disabled={isSendingBootVote}
                        onclick={sendBootVote}
                    >
                        {isSendingBootVote ? 'Sending...' : 'Vote to boot'}
                    </button>
                {/if}
            </div>
        {/if}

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
                    <button
                        onclick={() => showDealModal = true}
                        class="w-full text-left block px-3 py-2 rounded hover:bg-gray-700"
                    >
                        Deals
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
            gameName="Into the Singularity™"
            gameVersion="1.0.0"
            playerName={myPlayerName}
            onclose={() => showFeedbackDialog = false}
        />

        <!-- Policy Question Modal -->
        <PolicyQuestionModal
            pendingQuestion={showPolicyModal ? pendingPolicyQuestion : null}
            companyCash={company?.cash ?? 0}
            playerId={playerId ?? ''}
            onVote={handlePolicyVote}
            onClose={() => showPolicyModal = false}
        />

        <!-- Deal Modal -->
        <DealModal
            isOpen={showDealModal}
            gameId={gameId}
            playerId={playerId}
            company={company}
            gameState={$gameState}
            macro={macro}
            currencyMode={mode}
            formatCurrency={(amount) => (macro ? formatCurrencyUtil(amount ?? 0, macro, mode) : String(amount ?? 0))}
            onclose={() => showDealModal = false}
            onProposalSent={() => { /* state will refresh via websocket */ }}
            onResponseSent={() => { /* state will refresh via websocket */ }}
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
