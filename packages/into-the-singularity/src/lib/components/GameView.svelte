<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { get } from 'svelte/store';
    import { goto } from '$app/navigation';
    import { gameState, currentCompany, macroState, formatGameDate, updateGameState } from '$lib/stores/gameState';
    import { currencyMode, toggleCurrencyMode } from '$lib/stores/currencyDisplay';
    import { formatCurrency as formatCurrencyUtil } from '$lib/utils/currencyFormatting';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import type { GameStateData, PlayerRecord, Company, ActiveEvent, Proposal } from '$lib/game/types';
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
        getEarliestPolicyDeadlineAt
    } from '$lib/composables/usePolicyBanner';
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
    import DeclareBankruptcyConfirmModal from './DeclareBankruptcyConfirmModal.svelte';
    import DealModal from './modals/DealModal.svelte';
    import PolicyQuestionModal from './PolicyQuestionModal.svelte';
    import { FeedbackDialog } from 'shared-ui';
    import GameTopBar from './layout/GameTopBar.svelte';
    import PolicyBanner from './layout/PolicyBanner.svelte';
    import AwayBanner from './layout/AwayBanner.svelte';
    import GameSidebar from './layout/GameSidebar.svelte';
    import VictoryDialog from './VictoryDialog.svelte';
    import { audioSystem, SOUNDS } from '$lib/client/audio';

    type PageId = 'dashboard' | 'company' | 'allocate' | 'workforce' | 'research' | 'markets' | 'world' | 'events';

    let gameId = $state<string | null>(null);
    let playerId = $state<string | null>(null);
    let requestedTimeRate = $state(1);
    let voteUpdateCounter = $state(0);
    let currentPage = $state<PageId>('dashboard');
    let blackSwanEvent = $state<ActiveEvent | null>(null);
    let lastEventCount = 0;
    let lastPolicyDebugLog = 0;
    let policyQuestionsPrompted = $state<Set<string>>(new Set());
    let previousCompanyStatus: 'active' | 'bankrupt' | 'acquired' | null = null;
    let showFeedbackDialog = $state(false);
    let playerName = $state<string | undefined>(undefined);
    let bankruptCompany = $state<Company | null>(null);
    let showDeclareBankruptcyModal = $state(false);
    let isDeclaringBankruptcy = $state(false);
    let hasQuitGame = $state(false);
    let showDealModal = $state(false);
    let seenIncomingProposalIds = $state<Set<string>>(new Set());
    let showPolicyModal = $state(false);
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

    /** From GET /api/game: completion state for victory/game-over UI */
    let gameStatus = $state<string | null>(null);
    let gameWinnerCompanyId = $state<string | undefined>(undefined);
    let gameEndReason = $state<string | undefined>(undefined);

    /** True when we are the only non-bankrupt company (last player standing). */
    let weWonLastStanding = $derived.by(() => {
        const state = gameStateData;
        if (!state?.companies || !playerId) return false;
        const companies = state.companies instanceof Map
            ? Array.from(state.companies.values())
            : Object.values(state.companies as Record<string, { status?: string; founderId?: string }>);
        const nonBankrupt = companies.filter((c) => c?.status !== 'bankrupt');
        return nonBankrupt.length === 1 && nonBankrupt[0]?.founderId === playerId;
    });

    /** True when we won (last standing or most assets at end year). */
    let weWon = $derived.by(() => {
        if (weWonLastStanding) return true;
        if (gameStatus === 'COMPLETED' && gameWinnerCompanyId && company?.id === gameWinnerCompanyId) return true;
        return false;
    });

    let showLeaveActions = $derived(hasQuitGame || company?.status !== 'active' || weWon);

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
    let earliestPolicyDeadlineAt = $derived(getEarliestPolicyDeadlineAt(macro));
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
        const running = actualTimeRate > 0 && !hasPolicyVotePending;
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

    $effect(() => {
        if (gameId && typeof window !== 'undefined') {
            fetch(`/api/game/${gameId}`)
                .then(async (res) => {
                    if (!res.ok) {
                        logger.warn(`Failed to fetch game data: ${res.status} ${res.statusText}`);
                        return null;
                    }
                    return (await res.json()) as {
                        players?: PlayerRecord[];
                        status?: string;
                        winnerCompanyId?: string;
                        endReason?: string;
                    };
                })
                .then((data) => {
                    if (data?.players) {
                        players = data.players;
                        if (playerId) {
                            const player = data.players.find((p) => p.playerId === playerId);
                            if (player) playerName = player.name;
                        }
                    }
                    if (data?.status) gameStatus = data.status;
                    if (data?.winnerCompanyId !== undefined) gameWinnerCompanyId = data.winnerCompanyId;
                    if (data?.endReason !== undefined) gameEndReason = data.endReason;
                })
                .catch((err) => logger.warn('Failed to fetch players:', err));
        }
    });

    function handleGameUpdate(
        gameStateDataUpdate: GameStateData,
        gameRecord?: { status?: string; winnerCompanyId?: string; endReason?: string }
    ) {
        if (gameRecord) {
            if (gameRecord.status !== undefined) gameStatus = gameRecord.status;
            if (gameRecord.winnerCompanyId !== undefined) gameWinnerCompanyId = gameRecord.winnerCompanyId;
            if (gameRecord.endReason !== undefined) gameEndReason = gameRecord.endReason;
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
                if (companyAfterUpdate) {
                    const currentStatus = companyAfterUpdate.status;
                    if (previousCompanyStatus === 'active' && currentStatus === 'bankrupt') {
                        bankruptCompany = companyAfterUpdate;
                    }
                    previousCompanyStatus = currentStatus;
                }
                const newState = get(gameState);
                const newCompany = get(currentCompany);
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
                    if (milestones.length > prevUnlockedMilestones.length) {
                        audioSystem.playSound(SOUNDS.MILESTONE_UNLOCKED).catch(() => {});
                    }
                    if (patents.length > prevUnlockedPatents.length) {
                        audioSystem.playSound(SOUNDS.PATENT_ISSUED).catch(() => {});
                    }
                    lastUnlockedMilestones = [...milestones];
                    lastUnlockedPatents = [...patents];
                } else if (newCompany?.techState) {
                    lastUnlockedMilestones = [...(newCompany.techState.unlockedMilestones ?? [])];
                    lastUnlockedPatents = [...(newCompany.techState.unlockedPatents ?? [])];
                }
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

        if (gameId && typeof window !== 'undefined') {
            await gameConnection.connect(gameId, playerId ?? undefined, handleGameUpdate);
        }

        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', onVisibilityChange);
        }

        if (gameId && typeof window !== 'undefined') {
            updateInterval = setInterval(() => {
                const res = runPeriodicGameChecks(
                    gameStateData,
                    company,
                    playerId,
                    {
                        lastEventCount,
                        lastPolicyDebugLog,
                        policyQuestionsPrompted,
                        previousCompanyStatus
                    }
                );
                lastEventCount = res.lastEventCount;
                lastPolicyDebugLog = res.lastPolicyDebugLog;
                previousCompanyStatus = res.previousCompanyStatus;
                if (res.blackSwanEvent) {
                    blackSwanEvent = res.blackSwanEvent;
                    audioSystem.playSound(SOUNDS.BLACK_SWAN_ALARM).catch(() => {});
                }
                if (res.bankruptCompany) bankruptCompany = res.bankruptCompany;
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
            audioSystem={audioSystem}
            testSound={SOUNDS.CLICK}
            playClick={playClick}
        />

        <PolicyBanner
            hasPolicyVotePending={hasPolicyVotePending}
            bannerCountdownLabel={bannerCountdownLabel}
            showPolicyModal={showPolicyModal}
            onOpenPolicyModal={() => (showPolicyModal = true)}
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
                audioSystem={audioSystem}
                playClick={playClick}
            />

            <div class="flex-1 overflow-y-auto p-6">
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

        <BlackSwanEventDialog event={blackSwanEvent} onClose={() => { playClick(); blackSwanEvent = null; }} />

        <BankruptcyDialog company={bankruptCompany} onClose={() => { playClick(); bankruptCompany = null; }} />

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

        <PolicyQuestionModal
            pendingQuestion={showPolicyModal ? pendingPolicyQuestion : null}
            companyCash={company?.cash ?? 0}
            playerId={playerId ?? ''}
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
            reason={gameEndReason === 'end_year' ? 'end_year' : 'last_standing'}
        />

        {#if gameStatus === 'COMPLETED' && !weWon && !gameOverDismissed}
            <div class="game-over-banner" role="status">
                {#if gameEndReason === 'tie'}
                    <p>Tie – all players went bankrupt.</p>
                {:else if gameWinnerCompanyId && gameStateData?.companies}
                    {@const companiesObj = gameStateData.companies instanceof Map ? Object.fromEntries(gameStateData.companies) : gameStateData.companies}
                    {@const winnerCompany = companiesObj[gameWinnerCompanyId]}
                    <p>Game over – {winnerCompany?.name ?? 'Winner'} won.</p>
                {:else}
                    <p>Game over.</p>
                {/if}
                <button type="button" class="dismiss-btn" onclick={() => { playClick(); gameOverDismissed = true; }}>Dismiss</button>
            </div>
        {/if}
    </div>
{:else}
    <div class="h-screen flex items-center justify-center bg-gray-900 text-white">
        <div>Loading game...</div>
    </div>
{/if}

<style>
    .game-over-banner {
        position: fixed;
        bottom: 1.5rem;
        left: 50%;
        transform: translateX(-50%);
        display: flex;
        align-items: center;
        gap: 1rem;
        padding: 0.75rem 1.25rem;
        background: rgba(30, 30, 30, 0.95);
        border: 1px solid #4b5563;
        border-radius: 8px;
        color: #e5e7eb;
        z-index: 100;
    }
    .game-over-banner p {
        margin: 0;
        font-size: 0.95rem;
    }
    .game-over-banner .dismiss-btn {
        padding: 0.35rem 0.75rem;
        background: #4b5563;
        border: none;
        border-radius: 6px;
        color: #e5e7eb;
        cursor: pointer;
        font-size: 0.875rem;
    }
    .game-over-banner .dismiss-btn:hover {
        background: #6b7280;
    }
</style>
