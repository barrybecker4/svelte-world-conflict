<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { get } from 'svelte/store';
    import { goto } from '$app/navigation';
    import { gameState, currentCompany, macroState, formatGameDate, updateGameState } from '$lib/stores/gameState';
    import { currencyMode, toggleCurrencyMode } from '$lib/stores/currencyDisplay';
    import { formatCurrency as formatCurrencyUtil } from '$lib/utils/currencyFormatting';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import type { GameStateData, GameState, PlayerRecord, Company, ActiveEvent, Proposal, GameEvent } from '$lib/game/types';
    import { logger } from 'multiplayer-framework/shared';
    import { applyGameStateUpdate } from '$lib/client/applyGameStateUpdate';
    import { resolveGameAndPlayerId, getRequestedTimeRateFromState } from '$lib/client/gameViewInit';
    import { runPeriodicGameChecks } from '$lib/client/runPeriodicGameChecks';
    import { useGameConnection } from '$lib/composables/useGameConnection';
    import { useTimeRate } from '$lib/composables/useTimeRate';
    import {
        formatPolicyCountdown,
        getPendingPolicyQuestion,
        getHasPolicyVotePending,
        getHasDealPending,
        getEarliestPolicyDeadlineAt
    } from '$lib/composables/usePolicyBanner';
    import {
        computeWeWonLastStanding,
        computeWeWon,
        computeShowLeaveActions,
        updateGameEndFromRecord,
        startGameEndPoll
    } from '$lib/composables/useGameEndState';
    import { setupPolicyCountdownTick } from '$lib/composables/usePolicyCountdown';
    import { fetchWithConflictRetry } from '$lib/utils/fetchWithConflictRetry';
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
    import OtherPlayerBankruptcyDialog from './OtherPlayerBankruptcyDialog.svelte';
    import StockPriceWarningModal from './StockPriceWarningModal.svelte';
    import DeclareBankruptcyConfirmModal from './DeclareBankruptcyConfirmModal.svelte';
    import DealModal from './modals/DealModal.svelte';
    import PolicyQuestionModal from './PolicyQuestionModal.svelte';
    import { FeedbackDialog, GameInstructionsModal } from 'shared-ui';
    import { TUTORIAL_CARDS } from '$lib/game/constants/tutorialContent';
    import { VERSION } from '$lib/version';
    import GameTopBar from './layout/GameTopBar.svelte';
    import PolicyBanner from './layout/PolicyBanner.svelte';
    import AwayBanner from './layout/AwayBanner.svelte';
    import GameSidebar from './layout/GameSidebar.svelte';
    import VictoryDialog from './VictoryDialog.svelte';
    import GameOverDialog from './GameOverDialog.svelte';
    import { audioSystem, SOUNDS } from '$lib/client/audio';

    type PageId = 'dashboard' | 'company' | 'allocate' | 'workforce' | 'research' | 'markets' | 'world' | 'events';

    let gameId = $state<string | null>(null);
    let playerId = $state<string | null>(null);
    let requestedTimeRate = $state(1);
    let voteUpdateCounter = $state(0);
    let currentPage = $state<PageId>('dashboard');
    let blackSwanPending = $state<ActiveEvent[]>([]);
    let lastEventCount = -1; // -1 = uninitialized, don't show pre-existing events on join-in-progress
    let lastPolicyDebugLog = 0;
    let policyQuestionsPrompted = $state<Set<string>>(new Set());
    let previousCompanyStatus: 'active' | 'bankrupt' | 'acquired' | null = null;
    let showFeedbackDialog = $state(false);
    let playerName = $state<string | undefined>(undefined);
    let bankruptCompany = $state<Company | null>(null);
    let otherPlayerBankruptEvent = $state<GameEvent | null>(null);
    let stockPriceWarningEvent = $state<GameEvent | null>(null);
    let showDeclareBankruptcyModal = $state(false);
    let isDeclaringBankruptcy = $state(false);
    let hasQuitGame = $state(false);
    let showDealModal = $state(false);
    let seenIncomingProposalIds = $state<Set<string>>(new Set());
    let seenSharePriceWarningIds = $state<Set<string>>(new Set());
    let seenBankruptcyEventIds = $state<Set<string>>(new Set());
    let showPolicyModal = $state(false);
    let showInstructionsModal = $state(false);
    let isSendingBootVote = $state(false);
    let hasSentReconnectThisSession = $state(false);
    let updateInterval: ReturnType<typeof setInterval> | null = null;
    let tickIntervalId: ReturnType<typeof setInterval> | null = null;
    let lastAchievedMilestones: string[] = [];
    let lastUnlockedMilestones: string[] = [];
    let lastUnlockedPatents: string[] = [];

    let gameStateData = $derived($gameState);
    let company = $derived($currentCompany);
    let macro = $derived($macroState);
    let mode = $derived($currencyMode);
    let myPlayerName = $derived(playerName);
    let victoryDialogDismissed = $state(false);
    let gameOverDismissed = $state(false);

    /** From GET /api/game / WebSocket: completion state for victory/game-over UI */
    let gameStatus = $state<string | null>(null);
    let gameWinnerCompanyId = $state<string | undefined>(undefined);
    let gameWinnerCompanyName = $state<string | undefined>(undefined);
    let gameEndReason = $state<string | undefined>(undefined);

    const gameEndSetters = {
        setGameStatus: (v: string | null) => { gameStatus = v; },
        setGameWinnerCompanyId: (v: string | undefined) => { gameWinnerCompanyId = v; },
        setGameWinnerCompanyName: (v: string | undefined) => { gameWinnerCompanyName = v; },
        setGameEndReason: (v: string | undefined) => { gameEndReason = v; }
    };

    let weWonLastStanding = $derived.by(() => computeWeWonLastStanding(gameStateData, playerId));
    let weWon = $derived.by(() =>
        computeWeWon(weWonLastStanding, gameStatus, gameWinnerCompanyId, company?.id)
    );
    /** Game ended from server record (COMPLETED) or from state (e.g. singularity reached) so Leave shows even if status update was missed */
    let gameEnded = $derived(
        gameStatus === 'COMPLETED' || (macro?.singularityReached === true)
    );
    let showLeaveActions = $derived(computeShowLeaveActions(hasQuitGame, company?.status, weWon, gameEnded));

    let gameOverWinnerName = $derived.by(() => {
        if (gameWinnerCompanyName) return gameWinnerCompanyName;
        if (!gameWinnerCompanyId) return null;
        if (gameStateData?.companies) {
            const companiesObj = gameStateData.companies instanceof Map ? Object.fromEntries(gameStateData.companies) : gameStateData.companies;
            const winnerCompany = companiesObj[gameWinnerCompanyId];
            if (winnerCompany?.name) return winnerCompany.name;
        }
        const winnerPlayer = players.find((p) => p.companyId === gameWinnerCompanyId);
        return winnerPlayer?.name ?? null;
    });

    let gameOverWinnerDiagnostic = $state<string | null>(null);
    $effect(() => {
        if (gameStatus !== 'COMPLETED' || !gameWinnerCompanyId || gameOverWinnerName) {
            gameOverWinnerDiagnostic = null;
            return;
        }
        const companies = gameStateData?.companies;
        const companyIds = companies
            ? companies instanceof Map
                ? Array.from(companies.keys())
                : Object.keys(companies as Record<string, unknown>)
            : [];
        const diag = {
            gameWinnerCompanyId,
            gameWinnerCompanyName: gameWinnerCompanyName ?? undefined,
            hasGameStateData: !!gameStateData,
            companyIds,
            players: players.map((p) => ({ playerId: p.playerId, companyId: p.companyId, name: p.name }))
        };
        gameOverWinnerDiagnostic = 'See console (search for "[GameView] Winner name missing")';
        logger.warn(
            '[GameView] Winner name missing for game-over dialog. Fix the code path so server sends winnerCompanyName or client has winner in companies/players.',
            diag
        );
    });

    let awayPlayerId = $derived(macro?.awayPlayerId ?? null);
    let awayPlayerName = $derived(macro?.awayPlayerName ?? null);
    let bootVotes = $derived(macro?.bootVotes ?? new Set<string>());
    let haveIVotedToBoot = $derived(
        !!(playerId && (bootVotes instanceof Set ? bootVotes.has(playerId) : Array.isArray(bootVotes) && (bootVotes as string[]).includes(playerId)))
    );
    let showAwayBanner = $derived(!!(awayPlayerId && awayPlayerName && awayPlayerId !== playerId && company?.status === 'active'));

    let pendingPolicyQuestion = $derived.by(() =>
        getPendingPolicyQuestion(macro, playerId, company?.status === 'active')
    );
    let hasPolicyVotePending = $derived(getHasPolicyVotePending(macro));
    let hasDealPending = $derived(getHasDealPending(gameStateData));
    let earliestPolicyDeadlineAt = $derived(getEarliestPolicyDeadlineAt(macro));
    let policyCountdownNow = $state(0);
    $effect(() => setupPolicyCountdownTick(earliestPolicyDeadlineAt, (n) => (policyCountdownNow = n)));

    $effect(() => {
        const state = gameStateData;
        const comp = company;
        if (!state || !comp || comp.status !== 'active') return;
        if (showDealModal) return;
        const proposals: Map<string, Proposal> =
            state.proposals instanceof Map
                ? state.proposals
                : new Map(Object.entries((state.proposals ?? {}) as Record<string, Proposal>));
        const pendingToMe = Array.from(proposals.values()).filter(
            (p) => p.status === 'pending' && p.toPlayerId === comp.id
        );
        const newIds = pendingToMe
            .map((p) => p.id)
            .filter((id) => !seenIncomingProposalIds.has(id));
        if (newIds.length > 0) {
            showDealModal = true;
            seenIncomingProposalIds = new Set([...seenIncomingProposalIds, ...newIds]);
            audioSystem.playSound(SOUNDS.DEAL_POPUP).catch(() => {});
        }
    });

    let policyCountdownLabel = $derived.by(() => {
        const at = pendingPolicyQuestion?.voteDeadlineAt;
        if (at == null) return null;
        return formatPolicyCountdown(at, policyCountdownNow || Date.now());
    });
    let bannerCountdownLabel = $derived.by(() => {
        const at = earliestPolicyDeadlineAt;
        if (at == null) return null;
        return formatPolicyCountdown(at, policyCountdownNow || Date.now());
    });

    let players = $state<PlayerRecord[]>([]);

    const gameConnection = useGameConnection();
    const timeRateContext = {
        getGameId: () => gameId,
        getPlayerId: () => playerId,
        getGameState: () => gameStateData,
        getPlayers: () => players,
        getRequestedTimeRate: () => requestedTimeRate,
        setRequestedTimeRate: (v: number) => { requestedTimeRate = v; },
        incrementVoteUpdateCounter: () => { voteUpdateCounter++; }
    };
    const timeRate = useTimeRate(timeRateContext);

    let actualTimeRate = $derived.by(() => {
        const _ = voteUpdateCounter;
        return timeRate.computeActualTimeRate();
    });

    $effect(() => {
        const running =
            actualTimeRate > 0 &&
            !hasPolicyVotePending &&
            !hasDealPending &&
            !gameEnded;
        if (!running) {
            if (tickIntervalId) {
                clearInterval(tickIntervalId);
                tickIntervalId = null;
            }
            return;
        }
        const rate = actualTimeRate;
        const delayMs = (1 / rate) * 1000;
        const id = setInterval(() => {
            audioSystem.playSound(SOUNDS.TIME_TICK).catch(() => {});
        }, delayMs);
        tickIntervalId = id;
        return () => {
            clearInterval(id);
            tickIntervalId = null;
        };
    });

    let hasPlayedGameEndSound = false;
    $effect(() => {
        if (gameStatus !== 'COMPLETED' || hasPlayedGameEndSound) return;
        hasPlayedGameEndSound = true;
        const sound =
            gameEndReason === 'tie'
                ? SOUNDS.GAME_ENDED
                : weWon
                  ? SOUNDS.GAME_WON
                  : SOUNDS.GAME_LOST;
        audioSystem.playSound(sound).catch(() => {});
    });

    $effect(() => {
        const gid = gameId;
        const cleanup = startGameEndPoll(gid, (data) => {
            if (data.players) {
                players = data.players;
                if (playerId) {
                    const player = data.players.find((p) => p.playerId === playerId);
                    if (player) playerName = player.name;
                }
            }
            if (data.status !== undefined) gameStatus = data.status;
            if (data.winnerCompanyId !== undefined) gameWinnerCompanyId = data.winnerCompanyId;
            if (data.winnerCompanyName !== undefined) gameWinnerCompanyName = data.winnerCompanyName;
            if (data.endReason !== undefined) gameEndReason = data.endReason;
            if (data.status === 'COMPLETED') clearTickIntervalSync();
        });
        return cleanup;
    });

    function handleCompanyStatusChange(companyAfterUpdate: Company) {
        const currentStatus = companyAfterUpdate.status;
        if (previousCompanyStatus === 'active' && currentStatus === 'bankrupt') {
            bankruptCompany = companyAfterUpdate;
        }
        previousCompanyStatus = currentStatus;
    }

    function playSoundsForMilestonesAndPatents(
        prevState: GameState | null,
        newState: GameState | null,
        prevCompany: Company | null,
        newCompany: Company | null,
        prevAchieved: string[],
        prevMilestones: string[],
        prevPatents: string[]
    ) {
        if (prevState && newState?.macro) {
            const achieved = newState.macro.achievedMilestones ?? [];
            if (achieved.length > prevAchieved.length) {
                audioSystem.playSound(SOUNDS.MILESTONE_UNLOCKED).catch(() => {});
            }
            lastAchievedMilestones = [...achieved];
        } else if (newState?.macro) {
            lastAchievedMilestones = [...(newState.macro.achievedMilestones ?? [])];
        }
        if (prevCompany && newCompany?.techState) {
            const milestones = newCompany.techState.unlockedMilestones ?? [];
            const patents = newCompany.techState.unlockedPatents ?? [];
            if (milestones.length > prevMilestones.length) {
                audioSystem.playSound(SOUNDS.MILESTONE_UNLOCKED).catch(() => {});
            }
            if (patents.length > prevPatents.length) {
                audioSystem.playSound(SOUNDS.PATENT_ISSUED).catch(() => {});
            }
            lastUnlockedMilestones = [...milestones];
            lastUnlockedPatents = [...patents];
        } else if (newCompany?.techState) {
            lastUnlockedMilestones = [...(newCompany.techState.unlockedMilestones ?? [])];
            lastUnlockedPatents = [...(newCompany.techState.unlockedPatents ?? [])];
        }
    }

    function clearTickIntervalSync() {
        if (tickIntervalId) {
            clearInterval(tickIntervalId);
            tickIntervalId = null;
        }
    }

    function handleGameUpdate(
        gameStateDataUpdate: GameStateData,
        gameRecord?: { status?: string; winnerCompanyId?: string; winnerCompanyName?: string; endReason?: string }
    ) {
        if (gameRecord) {
            updateGameEndFromRecord(gameEndSetters, gameRecord);
            if (gameRecord.status === 'COMPLETED') clearTickIntervalSync();
        }
        const prevState = get(gameState);
        const prevCompany = get(currentCompany);
        const prevAchieved = prevState?.macro?.achievedMilestones ?? [];
        const prevUnlockedMilestones = prevCompany?.techState?.unlockedMilestones ?? [];
        const prevUnlockedPatents = prevCompany?.techState?.unlockedPatents ?? [];
        applyGameStateUpdate({
            gameStateData: gameStateDataUpdate,
            playerId,
            gameId,
            getHasSentReconnect: () => hasSentReconnectThisSession,
            setHasSentReconnect: (v) => { hasSentReconnectThisSession = v; },
            requestedTimeRate,
            sendTimeRateVote: timeRate.sendTimeRateVote,
            getCurrentCompany: () => get(currentCompany),
            onApplied(companyAfterUpdate) {
                voteUpdateCounter++;
                if (companyAfterUpdate) handleCompanyStatusChange(companyAfterUpdate);
                const newState = get(gameState);
                const newCompany = get(currentCompany);
                playSoundsForMilestonesAndPatents(
                    prevState,
                    newState,
                    prevCompany,
                    newCompany,
                    prevAchieved,
                    prevUnlockedMilestones,
                    prevUnlockedPatents
                );
            }
        });
    }

    onMount(async () => {
        const resolved = resolveGameAndPlayerId();
        gameId = resolved.gameId;
        playerId = resolved.playerId;

        const state = get(gameState);
        const currentCompanyVal = get(currentCompany);
        requestedTimeRate = getRequestedTimeRateFromState(state, playerId);
        if (currentCompanyVal) previousCompanyStatus = currentCompanyVal.status;

        // Seed seen bankruptcy events from initial log so we don't show popups for events that
        // existed before we joined (e.g. stale or incorrect server state at game start)
        if (state?.eventLog && currentCompanyVal) {
            const existingIds = state.eventLog
                .filter(
                    (e: GameEvent) =>
                        e.type === 'company_bankrupt' &&
                        e.companyId != null &&
                        e.companyId !== currentCompanyVal.id
                )
                .map((e: GameEvent) => e.id);
            if (existingIds.length > 0) {
                seenBankruptcyEventIds = new Set([...seenBankruptcyEventIds, ...existingIds]);
            }
        }

        if (gameId && typeof window !== 'undefined') {
            await gameConnection.connect(gameId, playerId ?? undefined, handleGameUpdate, (record) => {
                updateGameEndFromRecord(gameEndSetters, record);
                if (record.status === 'COMPLETED') clearTickIntervalSync();
            });
        }

        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', onVisibilityChange);
        }

        if (gameId && typeof window !== 'undefined') {
            updateInterval = setInterval(() => {
                const res =                 runPeriodicGameChecks(
                    gameStateData,
                    company,
                    playerId,
                    {
                        lastEventCount,
                        lastPolicyDebugLog,
                        policyQuestionsPrompted,
                        previousCompanyStatus,
                        seenSharePriceWarningIds,
                        seenBankruptcyEventIds
                    }
                );
                lastEventCount = res.lastEventCount;
                lastPolicyDebugLog = res.lastPolicyDebugLog;
                previousCompanyStatus = res.previousCompanyStatus;
                if (res.blackSwanEvents?.length) {
                    const hadNone = blackSwanPending.length === 0;
                    blackSwanPending = [...blackSwanPending, ...res.blackSwanEvents];
                    if (hadNone) audioSystem.playSound(SOUNDS.BLACK_SWAN_ALARM).catch(() => {});
                }
                if (res.bankruptCompany) bankruptCompany = res.bankruptCompany;
                if (res.otherPlayerBankruptEvent) otherPlayerBankruptEvent = res.otherPlayerBankruptEvent;
                if (res.stockPriceWarningEvent) stockPriceWarningEvent = res.stockPriceWarningEvent;
                if (res.showPolicyModal) {
                    showPolicyModal = true;
                    audioSystem.playSound(SOUNDS.POLICY_VOTE).catch(() => {});
                }
            }, 1000);
        }
    });

    onDestroy(() => {
        if (typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', onVisibilityChange);
        }
        if (updateInterval) {
            clearInterval(updateInterval);
            updateInterval = null;
        }
        if (tickIntervalId) {
            clearInterval(tickIntervalId);
            tickIntervalId = null;
        }
        timeRate.cleanup();
        gameConnection.disconnect();
    });

    function onVisibilityChange() {
        if (typeof document === 'undefined' || document.visibilityState !== 'visible') return;
        if (!gameId || !playerId || get(currentCompany)?.status !== 'active') return;
        timeRate.sendTimeRateVote(requestedTimeRate, 0);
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

    async function declareBankruptcy() {
        if (!gameId || !playerId) return;
        try {
            const response = await fetchWithConflictRetry(
                `/api/game/${gameId}/action`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'declare_bankruptcy',
                        playerId,
                        data: {}
                    })
                },
                { maxRetries: 3 }
            );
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

    function playClick() {
        audioSystem.playSound(SOUNDS.CLICK).catch(() => {});
    }

    async function handlePolicyVote(
        questionId: string,
        vote: 'yes' | 'no',
        lobbyDollars: number
    ) {
        if (!gameId || !playerId) return;
        try {
            const response = await fetchWithConflictRetry(
                `/api/game/${gameId}/action`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'policy_vote',
                        playerId,
                        data: { questionId, vote, lobbyDollars }
                    })
                },
                { maxRetries: 3 }
            );
            if (!response.ok) {
                const err = (await response.json().catch(() => ({ error: 'Failed to submit vote' }))) as { error?: string };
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
        <GameTopBar
            gameStateData={gameStateData}
            company={company}
            macro={macro}
            formatGameDate={formatGameDate}
            requestedTimeRate={requestedTimeRate}
            actualTimeRate={actualTimeRate}
            onTimeRateChange={timeRate.handleTimeRateChange}
            formatCurrency={(amount) => (macro ? formatCurrencyUtil(amount ?? 0, macro, mode) : String(amount ?? 0))}
            toggleCurrencyMode={toggleCurrencyMode}
            currencyMode={mode}
            pendingPolicyQuestion={pendingPolicyQuestion}
            policyCountdownLabel={policyCountdownLabel}
            showPolicyModal={showPolicyModal}
            onOpenPolicyModal={() => (showPolicyModal = true)}
            playClick={playClick}
        />

        <PolicyBanner
            hasPolicyVotePending={hasPolicyVotePending}
            hasDealPending={hasDealPending}
            bannerCountdownLabel={bannerCountdownLabel}
            showPolicyModal={showPolicyModal}
            onOpenPolicyModal={() => (showPolicyModal = true)}
            onOpenDeals={() => (showDealModal = true)}
        />

        <AwayBanner
            showAwayBanner={showAwayBanner}
            awayPlayerName={awayPlayerName}
            haveIVotedToBoot={haveIVotedToBoot}
            isSendingBootVote={isSendingBootVote}
            onBootVote={sendBootVote}
        />

        <div class="flex flex-1 overflow-hidden">
            <GameSidebar
                currentPage={currentPage}
                onPageChange={(p) => (currentPage = p)}
                onOpenDeals={() => (showDealModal = true)}
                showLeaveActions={showLeaveActions}
                onLeave={handleLeaveToHome}
                onDeclareBankruptcy={() => (showDeclareBankruptcyModal = true)}
                isDeclaringBankruptcy={isDeclaringBankruptcy}
                onOpenFeedback={() => (showFeedbackDialog = true)}
                onShowInstructions={() => (showInstructionsModal = true)}
                audioSystem={audioSystem}
                playClick={playClick}
            />

            <div class="flex-1 overflow-y-auto p-6 {currentPage === 'allocate' ? 'pb-0' : ''}">
                <div class="{currentPage === 'research' ? 'w-full h-full' : currentPage === 'world' ? 'w-full' : 'max-w-4xl'}">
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

        <BlackSwanEventDialog
            event={blackSwanPending[0] ?? null}
            onClose={() => {
                playClick();
                blackSwanPending = blackSwanPending.slice(1);
            }}
        />

        <BankruptcyDialog company={bankruptCompany} onClose={() => { playClick(); bankruptCompany = null; }} />

        <OtherPlayerBankruptcyDialog event={otherPlayerBankruptEvent} onClose={() => { playClick(); otherPlayerBankruptEvent = null; }} />

        <StockPriceWarningModal event={stockPriceWarningEvent} onClose={() => { playClick(); stockPriceWarningEvent = null; }} />

        <DeclareBankruptcyConfirmModal
            isOpen={showDeclareBankruptcyModal}
            isProcessing={isDeclaringBankruptcy}
            onCancel={() => {
                playClick();
                if (!isDeclaringBankruptcy) showDeclareBankruptcyModal = false;
            }}
            onConfirm={async () => {
                playClick();
                if (!gameId || !playerId) return;
                isDeclaringBankruptcy = true;
                await declareBankruptcy();
                isDeclaringBankruptcy = false;
                showDeclareBankruptcyModal = false;
            }}
        />

        <FeedbackDialog
            isOpen={showFeedbackDialog}
            gameName="Into the Singularity™"
            gameVersion="1.0.0"
            playerName={myPlayerName}
            onclose={() => { playClick(); showFeedbackDialog = false; }}
        />

        {#if showInstructionsModal}
            <GameInstructionsModal
                tutorialCards={TUTORIAL_CARDS}
                gameTitle="Into the Singularity™"
                subtitle="An AI-era economic strategy game"
                userName={myPlayerName}
                version={VERSION}
                oncomplete={() => { playClick(); showInstructionsModal = false; }}
                onclose={() => { playClick(); showInstructionsModal = false; }}
            />
        {/if}

        <PolicyQuestionModal
            pendingQuestion={showPolicyModal ? pendingPolicyQuestion : null}
            companyCash={company?.cash ?? 0}
            playerId={playerId ?? ''}
            macro={macro}
            formatCurrency={(amount) => (macro ? formatCurrencyUtil(amount ?? 0, macro, mode) : String(amount ?? 0))}
            onVote={(id, vote, dollars) => { playClick(); handlePolicyVote(id, vote, dollars); }}
            onClose={() => { playClick(); showPolicyModal = false; }}
        />

        <DealModal
            isOpen={showDealModal}
            gameId={gameId}
            playerId={playerId}
            company={company}
            gameState={$gameState}
            macro={macro}
            currencyMode={mode}
            formatCurrency={(amount) => (macro ? formatCurrencyUtil(amount ?? 0, macro, mode) : String(amount ?? 0))}
            onclose={() => { playClick(); showDealModal = false; }}
            onProposalSent={() => {}}
            onResponseSent={() => {}}
        />

        <VictoryDialog
            isOpen={weWon && !victoryDialogDismissed}
            onClose={() => { playClick(); victoryDialogDismissed = true; }}
            reason={gameEndReason}
            endDate={gameStatus === 'COMPLETED' ? gameStateData?.currentDate : null}
        />

        <GameOverDialog
            isOpen={gameStatus === 'COMPLETED' && !weWon && !gameOverDismissed}
            onClose={() => { playClick(); gameOverDismissed = true; }}
            winnerName={gameOverWinnerName}
            isTie={gameEndReason === 'tie'}
            endReason={gameEndReason}
            endDate={gameStatus === 'COMPLETED' ? gameStateData?.currentDate : null}
            diagnosticMessage={gameOverWinnerDiagnostic}
        />
    </div>
{:else}
    <div class="h-screen flex items-center justify-center bg-gray-900 text-white">
        <div>Loading game...</div>
    </div>
{/if}

