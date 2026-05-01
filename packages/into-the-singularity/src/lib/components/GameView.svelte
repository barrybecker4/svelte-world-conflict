<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { get } from 'svelte/store';
    import { browser } from '$app/environment';
    import { goto } from '$app/navigation';
    import {
        gameState,
        currentCompany,
        macroState,
        formatGameDate,
        updateGameState,
        clearGameState,
        setCurrentPlayerId
    } from '$lib/stores/gameState';
    import { registerLocalPolicyVoteAck, clearLocalPolicyVoteAck } from '$lib/stores/mergePendingPolicyVotes';
    import { currencyMode, toggleCurrencyMode } from '$lib/stores/currencyDisplay';
    import { formatCurrency as formatCurrencyUtil, formatSharePrice as formatSharePriceUtil } from '$lib/utils/currencyFormatting';
    import { formatCompactCurrency } from '$lib/utils/compactNumberFormatting';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import type {
        GameStateData,
        GameState,
        PlayerRecord,
        Company,
        ActiveEvent,
        Proposal,
        GameEvent,
        AcquisitionImpactReport,
        PendingPolicyQuestion
    } from '$lib/game/types';
    import { logger } from 'multiplayer-framework/shared';
    import { objectToMap } from '$lib/game/utils/serializationUtils';
    import { applyGameStateUpdate } from '$lib/client/applyGameStateUpdate';
    import { resolveGameAndPlayerId, getRequestedTimeRateFromState, getExistingBankruptcyEventIds } from '$lib/client/gameViewInit';
    import { runPeriodicGameChecks } from '$lib/client/periodic/runPeriodicGameChecks';
    import { applyPeriodicChecksResult } from '$lib/client/gameViewUpdateHandler';
    import { getGameOverWinnerName } from '$lib/client/gameOverWinner';
    import {
        parsePolicyVoteResponse,
        getNextUnvotedPolicyQuestion as getNextUnvotedPolicyQuestionFromLib
    } from '$lib/client/policyVoteHandler';
    import { useGameConnection } from '$lib/composables/useGameConnection';
    import { useTimeRate } from '$lib/composables/useTimeRate';
    import { formatOtherPlayersTimeRateTooltip } from '$lib/composables/timeRateHelpers';
    import {
        formatPolicyCountdown,
        getPendingPolicyQuestion,
        getFirstUnresolvedPendingPolicyQuestion,
        hasPendingPolicyAwaitingActiveHumanVote,
        getHasDealPending,
        getEarliestPolicyDeadlineAt
    } from '$lib/composables/usePolicyBanner';
    import {
        computeWeWonLastStanding,
        computeWeWon,
        computeShowLeaveActions,
        computeShowBankruptcyButton,
        updateGameEndFromRecord,
        startGameEndPoll
    } from '$lib/composables/useGameEndState';
    import { getEndGameStandings, getMyEndStats } from '$lib/composables/game-end/endGameSummary';
    import { setupPolicyCountdownTick } from '$lib/composables/usePolicyCountdown';
    import { fetchWithConflictRetry } from '$lib/utils/fetchWithConflictRetry';
    import DashboardPage from './pages/DashboardPage.svelte';
    import CompanyPage from './pages/CompanyPage.svelte';
    import AllocatePage from './pages/AllocatePage.svelte';
    import WorkforcePage from './pages/WorkforcePage.svelte';
    import ResearchPage from './pages/ResearchPage.svelte';
    import MarketsPage from './pages/MarketsPage.svelte';
    import WorldPage from './pages/WorldPage.svelte';
    import MapPage from './pages/MapPage.svelte';
    import EventsPage from './pages/EventsPage.svelte';
    import BlackSwanEventDialog from './BlackSwanEventDialog.svelte';
    import BankruptcyDialog from './BankruptcyDialog.svelte';
    import OtherPlayerBankruptcyDialog from './OtherPlayerBankruptcyDialog.svelte';
    import StockPriceWarningModal from './StockPriceWarningModal.svelte';
    import DeclareBankruptcyConfirmModal from './DeclareBankruptcyConfirmModal.svelte';
    import DealModal from './modals/DealModal.svelte';
    import AcquisitionImpactModal from './modals/AcquisitionImpactModal.svelte';
    import PolicyQuestionModal from './PolicyQuestionModal.svelte';
    import { FeedbackDialog, GameInstructionsModal, ToastContainer, toast } from 'shared-ui';
    import { getEventsToToast } from '$lib/client/toastEvents';
    import { findNextUnseenAcquisitionImpactForAcquirer } from '$lib/client/acquisitionImpactFromEventLog';
    import { computeMilestonePatentSoundDelta } from '$lib/client/gameView/milestonePatentSoundDelta';
    import { buildGameEventToastPlan } from '$lib/client/gameView/buildGameEventToastPlan';
    import { bumpEngagementMetric } from '$lib/client/engagementMetrics';
    import { TUTORIAL_CARDS } from '$lib/game/constants/tutorialContent';
    import { VERSION } from '$lib/version';
    import GameTopBar from './layout/GameTopBar.svelte';
    import PolicyBanner from './layout/PolicyBanner.svelte';
    import AwayBanner from './layout/AwayBanner.svelte';
    import GameSidebar from './layout/GameSidebar.svelte';
    import VictoryDialog from './VictoryDialog.svelte';
    import GameOverDialog from './GameOverDialog.svelte';
    import GameRecapScreen from './game-end/GameRecapScreen.svelte';
    import type { RecapMacroFromState } from './game-end/recapTypes';
    import MilestoneHeadlineBanner from './MilestoneHeadlineBanner.svelte';
    import HeadlineFloatingText from './HeadlineFloatingText.svelte';
    import TutorialTipBanner from './TutorialTipBanner.svelte';
    import SuggestedActions from './SuggestedActions.svelte';
    import { TutorialCoordinator } from '$lib/client/feedback/TutorialCoordinator';
    import {
        getOnboardingProgress,
        setOnboardingProgress,
        onboardingProgressVersion as onboardingProgressVersionStore
    } from '$lib/client/feedback/onboardingProgress';
    import { audioSystem, SOUNDS, playSoundSafe } from '$lib/client/audio';
    import {
        captureMacroMultiplierSnapshot,
        formatMultiplierFloatingText,
        getMultiplierDeltas,
        getMultiplierDeltaDedupeKey,
        inferMultiplierReasonFromEventTypes
    } from '$lib/game/macro/multiplierFeedback';

    type PageId =
        | 'dashboard'
        | 'company'
        | 'allocate'
        | 'workforce'
        | 'research'
        | 'markets'
        | 'world'
        | 'map'
        | 'events';

    const PAGE_CONFIG: { id: PageId; component: typeof DashboardPage }[] = [
        { id: 'dashboard', component: DashboardPage },
        { id: 'company', component: CompanyPage },
        { id: 'allocate', component: AllocatePage },
        { id: 'workforce', component: WorkforcePage },
        { id: 'research', component: ResearchPage },
        { id: 'markets', component: MarketsPage },
        { id: 'world', component: WorldPage },
        { id: 'map', component: MapPage },
        { id: 'events', component: EventsPage }
    ];

    let gameId = $state<string | null>(null);
    let playerId = $state<string | null>(null);
    let isSpectator = $state(false);
    let completedAtFromApi = $state<number | null>(null);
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
    /** When both warning and bankruptcy arrive, show warning first; after dismiss, promote to bankruptCompany. */
    let pendingBankruptCompany = $state<Company | null>(null);
    let otherPlayerBankruptEvent = $state<GameEvent | null>(null);
    let stockPriceWarningEvent = $state<GameEvent | null>(null);
    let showDeclareBankruptcyModal = $state(false);
    let isDeclaringBankruptcy = $state(false);
    let hasQuitGame = $state(false);
    let showDealModal = $state(false);
    let seenIncomingProposalIds = $state<Set<string>>(new Set());
    let seenSharePriceWarningIds = $state<Set<string>>(new Set());
    let lastAcknowledgedSharePriceWarningYear = $state<number | null>(null);
    let seenBankruptcyEventIds = $state<Set<string>>(new Set());
    let seenWorldEventDialogIds = $state<Set<string>>(new Set());
    let seenBlackSwanDialogEventIds = $state<Set<string>>(new Set());
    let seenToastEventIds = $state<Set<string>>(new Set());
    let seenAcquisitionImpactEventIds = $state<Set<string>>(new Set());
    let showGlobalAcquisitionImpact = $state(false);
    let globalAcquisitionImpactReport = $state<AcquisitionImpactReport | null>(null);
    let showPolicyModal = $state(false);
    let showInstructionsModal = $state(false);
    let isSendingBootVote = $state(false);
    let hasSentReconnectThisSession = $state(false);
    let updateInterval: ReturnType<typeof setInterval> | null = null;
    let tickIntervalId: ReturnType<typeof setInterval> | null = null;
    let lastAchievedMilestones: string[] = [];
    const tutorialCoordinator = new TutorialCoordinator();
    let tutorialTips = $state<{ id: string; text: string }[]>([]);
    let tutorialTipsUnsub: (() => void) | null = null;
    let lastUnlockedMilestones: string[] = [];
    let lastUnlockedPatents: string[] = [];
    /** Tracks onboarding progress store so derived re-runs when progress is updated from AllocatePage or here */
    let onboardingProgressVersion = $state(0);

    let gameStateData = $derived($gameState);
    let company = $derived($currentCompany);
    let macro = $derived($macroState);

    let players = $state<PlayerRecord[]>([]);
    let humanPlayerIdsSet = $derived(new Set(players.filter((p) => !p.isAI).map((p) => p.playerId)));
    /**
     * Cyan policy strip + suggested-actions row: must match "is any active human still required to vote?"
     * (`hasPendingPolicyAwaitingActiveHumanVote`). Do not prefer `macro.policyPauseForHumanVotes` alone —
     * it can lag behind merged client state, so the banner stayed up while the Go button and modal row disappeared.
     */
    let hasPolicyVotePending = $derived.by(() =>
        hasPendingPolicyAwaitingActiveHumanVote(macro, gameStateData, humanPlayerIdsSet)
    );
    let mode = $derived($currencyMode);
    let myPlayerName = $derived(playerName);
    let victoryDialogDismissed = $state(false);
    let gameOverDismissed = $state(false);
    let showGameRecap = $state(false);
    /** Major tech milestone headline (AGI / Singularity) shown briefly over the game. */
    let milestoneHeadline = $state<{ headline: string; subline?: string } | null>(null);
    /** Short floating headline (e.g. "Patent acquired!") at center screen. */
    let floatingHeadline = $state<{ text: string; color?: string } | null>(null);
    let floatingHeadlineQueue = $state<{ text: string; color?: string }[]>([]);
    const recentMultiplierFeedbackAt = new Map<string, number>();
    const MULTIPLIER_FEEDBACK_DEDUPE_MS = 4500;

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

    const periodicChecksSetters = {
        setLastEventCount: (v: number) => { lastEventCount = v; },
        setLastPolicyDebugLog: (v: number) => { lastPolicyDebugLog = v; },
        setPreviousCompanyStatus: (v: 'active' | 'bankrupt' | 'acquired' | null) => {
            previousCompanyStatus = v;
        },
        appendBlackSwanPending: (events: ActiveEvent[]) => {
            blackSwanPending = [...blackSwanPending, ...events];
        },
        setStockPriceWarningEvent: (e: GameEvent | null) => {
            stockPriceWarningEvent = e;
        },
        setBankruptCompany: (c: Company | null) => { bankruptCompany = c; },
        setPendingBankruptCompany: (c: Company | null) => { pendingBankruptCompany = c; },
        setOtherPlayerBankruptEvent: (e: GameEvent | null) => {
            otherPlayerBankruptEvent = e;
        }
    };

    let weWonLastStanding = $derived.by(() => computeWeWonLastStanding(gameStateData, playerId));
    let weWon = $derived.by(() =>
        computeWeWon(weWonLastStanding, gameStatus, gameWinnerCompanyId, company?.id)
    );
    /** Game ended from server record (COMPLETED) or from state (singularity/extinction) so Leave shows even if status update was missed */
    let gameEnded = $derived(
        gameStatus === 'COMPLETED' ||
            (macro?.singularityReached === true) ||
            (macro?.extinctionReached === true)
    );
    let showLeaveActions = $derived(computeShowLeaveActions(hasQuitGame, company?.status, weWon, gameEnded));
    let showBankruptcyButton = $derived(
        !isSpectator && computeShowBankruptcyButton(company?.status, hasQuitGame)
    );

    let gameOverWinnerName = $derived.by(() =>
        getGameOverWinnerName(
            gameStateData,
            gameWinnerCompanyId,
            gameWinnerCompanyName,
            players
        )
    );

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
    let showAwayBanner = $derived(
        !isSpectator &&
            !!(awayPlayerId && awayPlayerName && awayPlayerId !== playerId && company?.status === 'active')
    );

    let pendingPolicyQuestion = $derived.by(() => {
        if (!macro || !playerId || company?.status !== 'active') return null;
        return getPendingPolicyQuestion(macro, playerId, true);
    });

    /**
     * Which policy row drives the banner / modal:
     * - If this player must vote, always that row.
     * - Else only while some active human still owes a vote: first unresolved row (multiplayer "view policy").
     * - If nobody owes a vote (solo after voting, or everyone voted), null — avoids a read-only modal
     *   stuck on "You have already voted" until the pending row is removed from the snapshot.
     */
    let displayPolicyQuestion = $derived.by(() => {
        const needYourVote = pendingPolicyQuestion;
        if (needYourVote) {
            return needYourVote;
        }
        if (!hasPendingPolicyAwaitingActiveHumanVote(macro, gameStateData, humanPlayerIdsSet)) {
            return null;
        }
        return getFirstUnresolvedPendingPolicyQuestion(macro, playerId, company?.status === 'active');
    });

    /**
     * While a policy_vote request is in flight, a WebSocket tick can replace macro state and briefly
     * clear `displayPolicyQuestion`, which unmounts the modal before the HTTP response applies.
     * Latch the row we are voting on so the dialog stays up until the handler finishes.
     */
    let policyVoteModalQuestion = $state<PendingPolicyQuestion | null>(null);
    let policyVoteInFlight = $state(false);

    let policyModalDisplayQuestion = $derived.by(() => {
        if (policyVoteInFlight && policyVoteModalQuestion) {
            return policyVoteModalQuestion;
        }
        return displayPolicyQuestion;
    });

    /** Close the policy dialog as soon as there is nothing to show (solo after vote, tick catch-up). */
    $effect(() => {
        if (showPolicyModal && !policyVoteInFlight && !policyModalDisplayQuestion) {
            showPolicyModal = false;
        }
    });

    let showPolicyActionButton = $derived(!isSpectator && !!displayPolicyQuestion);

    function markPolicyQuestionPrompted(questionId: string) {
        policyQuestionsPrompted = new Set(policyQuestionsPrompted).add(questionId);
    }

    let hasDealPending = $derived(getHasDealPending(gameStateData));

    $effect(() => {
        const unsub = onboardingProgressVersionStore.subscribe((v) => {
            onboardingProgressVersion = v;
        });
        return unsub;
    });

    let onboardingProgress = $derived.by(() => {
        onboardingProgressVersion;
        return getOnboardingProgress(gameId);
    });
    let showSuggestedActions = $derived(
        !isSpectator &&
            company?.status === 'active' &&
            !onboardingProgress.hasCompletedOnboarding
    );
    let tickCount = $derived(gameStateData?.tickCount ?? 0);
    let earliestPolicyDeadlineAt = $derived(getEarliestPolicyDeadlineAt(macro));
    let policyCountdownNow = $state(0);
    $effect(() => setupPolicyCountdownTick(earliestPolicyDeadlineAt, (n) => (policyCountdownNow = n)));

    $effect(() => {
        const state = gameStateData;
        const comp = company;
        if (isSpectator) return;
        if (!state || !comp || comp.status !== 'active') return;
        if (showDealModal) return;
        const proposals: Map<string, Proposal> =
            state.proposals instanceof Map
                ? state.proposals
                : new Map(Object.entries((state.proposals ?? {}) as Record<string, Proposal>));
        const pendingToMe = Array.from(proposals.values()).filter(
            (p) => p.status === 'pending' && p.toCompanyId === comp.id
        );
        const newIds = pendingToMe
            .map((p) => p.id)
            .filter((id) => !seenIncomingProposalIds.has(id));
        if (newIds.length > 0) {
            showDealModal = true;
            seenIncomingProposalIds = new Set([...seenIncomingProposalIds, ...newIds]);
            playSoundSafe(audioSystem, SOUNDS.DEAL_POPUP);
        }
    });

    let bannerCountdownLabel = $derived.by(() => {
        const at = earliestPolicyDeadlineAt;
        if (at == null) return null;
        return formatPolicyCountdown(at, policyCountdownNow || Date.now());
    });

    let policyForecastHumanPlayerIds = $derived(players.filter((p) => !p.isAI).map((p) => p.playerId));

    let endGameStandings = $derived(
        gameStatus === 'COMPLETED'
            ? getEndGameStandings(gameStateData, players, isSpectator ? null : company?.id ?? null)
            : []
    );
    let endGameMyStats = $derived(isSpectator ? null : getMyEndStats(company));

    let shareGameUrl = $derived(
        browser && gameId && typeof window !== 'undefined' ? `${window.location.origin}/game/${gameId}` : ''
    );

    let recapMacroFromState = $derived.by((): RecapMacroFromState | null => {
        const m = gameStateData?.macro;
        if (!m) return null;
        return {
            achievedMilestones: m.achievedMilestones ?? [],
            singularityReached: !!m.singularityReached,
            extinctionReached: !!m.extinctionReached,
            occurredEventIds: m.occurredEventIds ?? [],
            monetaryStandard: m.monetaryStandard
        };
    });
    let recapEventLog = $derived(
        gameStateData?.eventLog && Array.isArray(gameStateData.eventLog) ? gameStateData.eventLog : []
    );

    $effect(() => {
        if (floatingHeadline || floatingHeadlineQueue.length === 0) return;
        const [next, ...rest] = floatingHeadlineQueue;
        floatingHeadline = next;
        floatingHeadlineQueue = rest;
    });

    const gameConnection = useGameConnection();

    /** Pull latest macro from server before opening — avoids showing a stale “repeat” question after vote/tick races. */
    async function openPolicyModal() {
        await gameConnection.requestImmediateRefresh();
        const macroNow = get(macroState);
        const comp = get(currentCompany);
        const state = get(gameState);
        const pid = playerId;
        const humanIds = new Set(players.filter((p) => !p.isAI).map((p) => p.playerId));
        if (!macroNow || !pid || comp?.status !== 'active') {
            showPolicyModal = false;
            return;
        }
        const q =
            getPendingPolicyQuestion(macroNow, pid, true) ??
            (hasPendingPolicyAwaitingActiveHumanVote(macroNow, state, humanIds)
                ? getFirstUnresolvedPendingPolicyQuestion(macroNow, pid, true)
                : null);
        if (q?.question?.id && !policyQuestionsPrompted.has(q.question.id)) {
            markPolicyQuestionPrompted(q.question.id);
        }
        if (!q) {
            showPolicyModal = false;
            return;
        }
        showPolicyModal = true;
    }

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

    let timeRatePeersTooltipText = $derived.by(() => {
        void voteUpdateCounter;
        return formatOtherPlayersTimeRateTooltip(gameStateData, players, playerId);
    });

    // Modal open with no question object: macro tick can replace pending questions before the UI catches up.
    // Short delay then re-read stores; avoids flashing a blank modal while staying event-driven.
    $effect(() => {
        if (!showPolicyModal) return;
        if (!policyModalDisplayQuestion) {
            if (!hasPolicyVotePending) {
                showPolicyModal = false;
                return;
            }
            const timeoutId = setTimeout(() => {
                const state = get(gameState);
                const comp = get(currentCompany);
                const macroNow = state?.macro ?? null;
                const humanIds = new Set(players.filter((p) => !p.isAI).map((p) => p.playerId));
                const hasPending = hasPendingPolicyAwaitingActiveHumanVote(macroNow, state, humanIds);
                if (!hasPending) {
                    showPolicyModal = false;
                    return;
                }
                const q =
                    getPendingPolicyQuestion(macroNow, playerId, comp?.status === 'active') ??
                    getFirstUnresolvedPendingPolicyQuestion(macroNow, playerId, comp?.status === 'active');
                const stillNoQuestion = !q;
                if (stillNoQuestion) showPolicyModal = false;
            }, 600);
            return () => clearTimeout(timeoutId);
        }
        return undefined;
    });

    $effect(() => {
        const running =
            actualTimeRate > 0 &&
            pendingPolicyQuestion == null &&
            !hasDealPending &&
            !gameEnded;
        const gid = gameId;
        if (!running) {
            if (tickIntervalId) {
                clearInterval(tickIntervalId);
                tickIntervalId = null;
            }
            return;
        }
        const rate = actualTimeRate;
        const delayMs = (1 / rate) * 1000;
        let lastSimMarker: { gameId: string; tick: number; dateMs: number } | null = null;
        const id = setInterval(() => {
            const s = get(gameState);
            if (!s?.currentDate || !gid) return;
            let dateMs: number;
            try {
                const d = s.currentDate;
                dateMs = d instanceof Date ? d.getTime() : new Date(d as string).getTime();
                if (Number.isNaN(dateMs)) return;
            } catch {
                return;
            }
            const tick = s.tickCount ?? 0;
            if (!lastSimMarker || lastSimMarker.gameId !== gid) {
                lastSimMarker = { gameId: gid, tick, dateMs };
                return;
            }
            if (tick > lastSimMarker.tick || dateMs > lastSimMarker.dateMs) {
                playSoundSafe(audioSystem, SOUNDS.TIME_TICK);
                lastSimMarker = { gameId: gid, tick, dateMs };
            }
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
        playSoundSafe(audioSystem, sound);
    });

    $effect(() => {
        if (gameId && tickCount > 0 && !onboardingProgress.hasSeenFirstTick) {
            setOnboardingProgress(gameId, { hasSeenFirstTick: true });
        }
    });

    $effect(() => {
        if (!gameId) return;
        const progress = onboardingProgress;
        if (
            !progress.hasCompletedOnboarding &&
            progress.hasSetFirstBudget &&
            progress.hasSeenFirstTick
        ) {
            setOnboardingProgress(gameId, { hasCompletedOnboarding: true });
        }
    });

    $effect(() => {
        if (gameStateData && company?.status === 'active') {
            const isFirstPolicyVote = !!pendingPolicyQuestion && !onboardingProgress.hasCompletedFirstPolicyVote;
            const hasBlackSwanPending = blackSwanPending.length > 0;
            const isFirstBlackSwan =
                hasBlackSwanPending && !onboardingProgress.hasSeenFirstBlackSwan;
            tutorialCoordinator.updateTooltips(currentPage, hasPolicyVotePending, hasDealPending, {
                isFirstPolicyVote,
                hasBlackSwanPending,
                isFirstBlackSwan
            });
        }
    });

    $effect(() => {
        if (isSpectator) {
            showPolicyModal = false;
            showDealModal = false;
        }
    });

    $effect(() => {
        const gid = gameId;
        const cleanup = startGameEndPoll(
            gid,
            (data) => {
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
                if (data.completedAt !== undefined) completedAtFromApi = data.completedAt;
                if (data.status === 'COMPLETED') clearTickIntervalSync();
            },
            { shouldAbortPoll: () => gameStatus === 'COMPLETED' }
        );
        return cleanup;
    });

    function handleCompanyStatusChange(companyAfterUpdate: Company) {
        const currentStatus = companyAfterUpdate.status;
        if (previousCompanyStatus === 'active' && currentStatus === 'bankrupt') {
            bankruptCompany = companyAfterUpdate;
        }
        previousCompanyStatus = currentStatus;
    }

    function clearTickIntervalSync() {
        if (tickIntervalId) {
            clearInterval(tickIntervalId);
            tickIntervalId = null;
        }
    }

    function handleGameUpdate(
        gameStateDataUpdate: GameStateData,
        gameRecord?: { status?: string; winnerCompanyId?: string; winnerCompanyName?: string; endReason?: string },
        syncMeta?: { lastUpdateAt?: number; forceApply?: boolean; players?: PlayerRecord[] }
    ) {
        if (syncMeta?.players?.length) {
            players = syncMeta.players;
        }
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
            gameStateLastUpdateAt: syncMeta?.lastUpdateAt,
            gameStateForceApply: syncMeta?.forceApply || gameRecord?.status === 'COMPLETED',
            getHasSentReconnect: () => hasSentReconnectThisSession,
            setHasSentReconnect: (v) => { hasSentReconnectThisSession = v; },
            requestedTimeRate,
            sendTimeRateVote: timeRate.sendTimeRateVote,
            getCurrentCompany: () => get(currentCompany),
            onApplied(companyAfterUpdate) {
                const newState = get(gameState);
                if (newState) {
                    requestedTimeRate = getRequestedTimeRateFromState(newState, playerId);
                }
                voteUpdateCounter++;
                if (companyAfterUpdate) handleCompanyStatusChange(companyAfterUpdate);
                if (newState?.macro?.extinctionReached) clearTickIntervalSync();
                const newCompany = get(currentCompany);
                const soundDelta = computeMilestonePatentSoundDelta(
                    prevState,
                    newState,
                    prevCompany,
                    newCompany,
                    prevAchieved,
                    prevUnlockedMilestones,
                    prevUnlockedPatents
                );
                if (soundDelta.playMacroMilestoneUnlock) {
                    playSoundSafe(audioSystem, SOUNDS.MILESTONE_UNLOCKED);
                }
                if (soundDelta.playPatentFromTechState) {
                    playSoundSafe(audioSystem, SOUNDS.PATENT_ISSUED);
                }
                if (soundDelta.achievedMilestones) {
                    lastAchievedMilestones = soundDelta.achievedMilestones;
                }
                if (soundDelta.unlockedMilestones && soundDelta.unlockedPatents) {
                    lastUnlockedMilestones = soundDelta.unlockedMilestones;
                    lastUnlockedPatents = soundDelta.unlockedPatents;
                }
                const multiplierDeltas = getMultiplierDeltas(
                    captureMacroMultiplierSnapshot(prevState?.macro ?? null),
                    captureMacroMultiplierSnapshot(newState?.macro ?? null)
                );
                if (multiplierDeltas.length > 0) {
                    const reason = inferMultiplierReasonFromEventTypes(getNewEventTypes(prevState, newState));
                    const now = Date.now();
                    for (const delta of multiplierDeltas) {
                        const shouldShowOnMarkets = currentPage === 'markets' && delta.kind === 'tam';
                        // Research page multiplier callouts are intentionally disabled to reduce noise.
                        if (!shouldShowOnMarkets) continue;
                        const dedupeKey = getMultiplierDeltaDedupeKey(delta);
                        const lastShownAt = recentMultiplierFeedbackAt.get(dedupeKey) ?? 0;
                        if (now - lastShownAt < MULTIPLIER_FEEDBACK_DEDUPE_MS) continue;
                        recentMultiplierFeedbackAt.set(dedupeKey, now);
                        enqueueFloatingHeadline({
                            text: formatMultiplierFloatingText(delta, reason),
                            color: delta.signedPercent >= 0 ? '#22c55e' : '#ef4444'
                        });
                    }
                }
                const policyRes = runPeriodicGameChecks(newState, newCompany, {
                    lastEventCount,
                    lastPolicyDebugLog,
                    previousCompanyStatus,
                    seenSharePriceWarningIds,
                    lastAcknowledgedSharePriceWarningYear,
                    seenBankruptcyEventIds,
                    seenWorldEventDialogIds,
                    seenBlackSwanDialogEventIds
                });
                applyPeriodicChecksResult(policyRes, periodicChecksSetters);
                showToastsForNewEvents(newState);
                checkAcquisitionImpactModal(newState);
            }
        });
    }

    function onAcquisitionImpactShownFromDeal(eventId: string | null) {
        if (eventId) {
            seenAcquisitionImpactEventIds = new Set([...seenAcquisitionImpactEventIds, eventId]);
        }
    }

    function closeGlobalAcquisitionImpact() {
        showGlobalAcquisitionImpact = false;
        globalAcquisitionImpactReport = null;
        queueMicrotask(() => checkAcquisitionImpactModal(get(gameState)));
    }

    function checkAcquisitionImpactModal(state: GameState | null) {
        if (isSpectator || !state?.eventLog?.length || showGlobalAcquisitionImpact) return;
        const comp = get(currentCompany);
        if (!comp) return;
        const startDate = state.config?.startDate;
        const gameStartDate =
            startDate == null ? null : typeof startDate === 'string' ? new Date(startDate) : startDate;
        const next = findNextUnseenAcquisitionImpactForAcquirer(
            state.eventLog,
            gameStartDate,
            seenAcquisitionImpactEventIds,
            comp.id
        );
        if (!next) return;
        seenAcquisitionImpactEventIds = new Set([...seenAcquisitionImpactEventIds, next.eventId]);
        globalAcquisitionImpactReport = next.impact;
        showGlobalAcquisitionImpact = true;
    }

    function showToastsForNewEvents(state: GameState | null) {
        if (!state?.eventLog?.length) return;
        const startDate = state.config?.startDate;
        const gameStartDate =
            startDate == null ? null : typeof startDate === 'string' ? new Date(startDate) : startDate;
        const currentCompanyVal = get(currentCompany);
        const toShow = getEventsToToast(
            state.eventLog,
            gameStartDate,
            seenToastEventIds,
            currentCompanyVal?.id ?? null
        );
        const companiesById =
            state.companies instanceof Map
                ? state.companies
                : new Map(Object.entries(state.companies as Record<string, Company>));
        const plan = buildGameEventToastPlan(toShow, {
            currentCompany: currentCompanyVal ?? null,
            companiesById
        });
        for (const item of plan) {
            seenToastEventIds.add(item.eventId);
        }
        for (const item of plan) {
            if (item.sound) playSoundSafe(audioSystem, item.sound);
            if (item.milestoneHeadline) milestoneHeadline = item.milestoneHeadline;
            if (item.floatingHeadline) enqueueFloatingHeadline(item.floatingHeadline);
            if (item.toast.message.includes('Industry rival')) {
                bumpEngagementMetric('industry_rival_toast_seen');
            }
            toast(item.toast);
        }
    }

    function enqueueFloatingHeadline(entry: { text: string; color?: string }) {
        if (!entry.text) return;
        floatingHeadlineQueue = [...floatingHeadlineQueue, entry];
    }

    function getNewEventTypes(previousState: GameState | null, nextState: GameState | null): string[] {
        const prevLog = previousState?.eventLog ?? [];
        const nextLog = nextState?.eventLog ?? [];
        if (nextLog.length === 0) return [];
        const previousIds = new Set(prevLog.map((event) => event.id));
        return nextLog.filter((event) => !previousIds.has(event.id)).map((event) => event.type);
    }

    function clearStaleGameState() {
        const stateBeforeClear = get(gameState);
        const currentCompanyVal = get(currentCompany);
        clearGameState();
        lastEventCount = -1;
        seenWorldEventDialogIds = new Set();
        seenBlackSwanDialogEventIds = new Set();
        seenToastEventIds = new Set();
        seenAcquisitionImpactEventIds = new Set();
        showGlobalAcquisitionImpact = false;
        globalAcquisitionImpactReport = null;
        lastAcknowledgedSharePriceWarningYear = null;
        pendingBankruptCompany = null;
        requestedTimeRate = getRequestedTimeRateFromState(stateBeforeClear, playerId);
        if (currentCompanyVal) previousCompanyStatus = currentCompanyVal.status;
        const existingIds = getExistingBankruptcyEventIds(stateBeforeClear, currentCompanyVal);
        if (existingIds.length > 0) {
            seenBankruptcyEventIds = new Set([...seenBankruptcyEventIds, ...existingIds]);
        }
    }

    function setupVisibilityListener() {
        if (typeof document === 'undefined') return;
        document.addEventListener('visibilitychange', onVisibilityChange);
    }

    function startPeriodicChecksInterval() {
        if (!gameId || typeof window === 'undefined') return;
        // `applyGameStateUpdate` runs `runPeriodicGameChecks` on every snapshot. This 3s interval is
        // a cheap safety net if a path skips `onApplied` (e.g. rare client-only transitions). Remove
        // only after confidence that all state entry points call the same checks.
        updateInterval = setInterval(() => {
            if (isSpectator) return;
            const state = get(gameState);
            const comp = get(currentCompany);
            const res = runPeriodicGameChecks(state, comp, {
                lastEventCount,
                lastPolicyDebugLog,
                previousCompanyStatus,
                seenSharePriceWarningIds,
                lastAcknowledgedSharePriceWarningYear,
                seenBankruptcyEventIds,
                seenWorldEventDialogIds,
                seenBlackSwanDialogEventIds
            });
            applyPeriodicChecksResult(res, periodicChecksSetters);
            showToastsForNewEvents(state);
            checkAcquisitionImpactModal(state);
        }, 3000);
    }

    onMount(async () => {
        tutorialTipsUnsub = tutorialCoordinator.getTipsStore().subscribe((v) => {
            tutorialTips = v;
        });
        const resolved = resolveGameAndPlayerId();
        gameId = resolved.gameId;
        playerId = resolved.playerId;
        isSpectator = resolved.spectateMode;

        if (!isSpectator) {
            clearStaleGameState();
        } else {
            lastEventCount = -1;
            seenWorldEventDialogIds = new Set();
            seenBlackSwanDialogEventIds = new Set();
            seenToastEventIds = new Set();
            lastAcknowledgedSharePriceWarningYear = null;
            pendingBankruptCompany = null;
            requestedTimeRate = getRequestedTimeRateFromState(get(gameState), null);
            setCurrentPlayerId(null);
            if (gameId) {
                try {
                    const r = await fetch(`/api/game/${gameId}`);
                    if (r.ok) {
                        const j = (await r.json()) as {
                            status?: string;
                            winnerCompanyId?: string;
                            winnerCompanyName?: string;
                            endReason?: string;
                            completedAt?: number;
                            players?: PlayerRecord[];
                        };
                        updateGameEndFromRecord(gameEndSetters, j);
                        if (typeof j.completedAt === 'number') completedAtFromApi = j.completedAt;
                        if (Array.isArray(j.players)) players = j.players;
                    }
                } catch {
                    /* ignore */
                }
            }
        }

        if (gameId && typeof window !== 'undefined' && !isSpectator) {
            await gameConnection.connect(gameId, playerId ?? undefined, handleGameUpdate, (record) => {
                updateGameEndFromRecord(gameEndSetters, record);
                if (record.status === 'COMPLETED') clearTickIntervalSync();
            });
        }
        setupVisibilityListener();
        startPeriodicChecksInterval();
    });

    onDestroy(() => {
        if (tutorialTipsUnsub) {
            tutorialTipsUnsub();
            tutorialTipsUnsub = null;
        }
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
        if (isSpectator) return;
        if (!gameId || !playerId || get(currentCompany)?.status !== 'active') return;
        timeRate.sendTimeRateVote(requestedTimeRate);
        fetch(`/api/game/${gameId}/player-event`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'reconnect', playerId, timestamp: Date.now() })
        }).catch(() => {});
    }

    async function sendBootVote() {
        if (isSpectator || !gameId || !playerId || isSendingBootVote) return;
        isSendingBootVote = true;
        try {
            const response = await fetch(`/api/game/${gameId}/action`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'boot_vote', playerId, data: {} })
            });
            if (!response.ok) {
                const jsonPromise = response.json();
                const errorPayload = await jsonPromise.catch(() => ({ error: 'Failed' }));
                logger.warn('[GameView] Boot vote failed:', errorPayload);
            }
        } finally {
            isSendingBootVote = false;
        }
    }

    async function declareBankruptcy() {
        if (isSpectator || !gameId || !playerId) return;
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
                const textPromise = response.text();
                const errorText = await textPromise.catch(() => '');
                throw new Error(errorText || 'Failed to declare bankruptcy');
            }
            hasQuitGame = true;
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            logger.error('[GameView] Failed to declare bankruptcy:', error);
            alert(`Failed to declare bankruptcy: ${message}`);
        }
    }

    async function handleLeaveToHome() {
        if (isSpectator) {
            goto('/');
            return;
        }
        if (gameId && playerId) {
            try {
                await fetch(`/api/game/${gameId}/leave`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ playerId })
                });
            } catch (e) {
                logger.warn('[GameView] Leave API failed (navigating anyway):', e);
            }
        }
        goto('/');
    }

    function playClick() {
        playSoundSafe(audioSystem, SOUNDS.CLICK);
    }

    function openGameRecap() {
        playClick();
        victoryDialogDismissed = true;
        gameOverDismissed = true;
        showGameRecap = true;
    }

    function applyOptimisticPolicyVote(
        questionId: string,
        pid: string,
        vote: 'yes' | 'no',
        lobbyDollars: number
    ) {
        const state = get(gameState);
        if (!state?.macro?.pendingPolicyQuestions) return;
        const pq = state.macro.pendingPolicyQuestions.find(
            (p) => p.question.id === questionId && !p.resolved
        );
        if (!pq) return;
        if (!(pq.votes instanceof Map)) {
            pq.votes = objectToMap(
                (pq.votes ?? {}) as Record<string, { vote: 'yes' | 'no'; lobbyDollars: number }>
            );
        }
        pq.votes.set(pid, { vote, lobbyDollars });
        updateGameState(state, pid, gameId ?? undefined);
    }

    function getNextUnvotedPolicyQuestion(): import('$lib/game/types').PendingPolicyQuestion | null {
        const state = get(gameState);
        const comp = get(currentCompany);
        return getNextUnvotedPolicyQuestionFromLib(
            state?.macro?.pendingPolicyQuestions,
            playerId,
            comp?.status,
            state?.macro?.policyDecisions
        );
    }

    function markPolicyQuestionResolvedOptimistically(questionId: string) {
        const state = get(gameState);
        if (!state?.macro?.pendingPolicyQuestions) return;
        const pq = state.macro.pendingPolicyQuestions.find((p) => p.question.id === questionId);
        if (!pq) return;
        pq.resolved = true;
        updateGameState(state, playerId ?? undefined, gameId ?? undefined);
    }

    async function handlePolicyVote(
        questionId: string,
        vote: 'yes' | 'no',
        lobbyDollars: number
    ) {
        if (isSpectator || !gameId || !playerId || policyVoteInFlight) return;
        registerLocalPolicyVoteAck(gameId, playerId, questionId, vote, lobbyDollars);
        const macroAtVote = get(macroState);
        policyVoteModalQuestion =
            macroAtVote?.pendingPolicyQuestions?.find((p) => p.question.id === questionId && !p.resolved) ??
            null;
        policyVoteInFlight = true;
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
            const jsonPayload = (await response.json().catch(() => ({}))) as {
                error?: string;
                gameState?: import('$lib/game/types').GameStateData;
                lastUpdateAt?: number;
                players?: PlayerRecord[];
            };
            const parsed = parsePolicyVoteResponse(response, jsonPayload);
            if (parsed.kind === 'already_voted' || parsed.kind === 'not_found_resolved') {
                showPolicyModal = false;
                markPolicyQuestionPrompted(questionId);
                if (gameId) setOnboardingProgress(gameId, { hasCompletedFirstPolicyVote: true });
                if (parsed.kind === 'already_voted') {
                    applyOptimisticPolicyVote(questionId, playerId, vote, lobbyDollars);
                } else {
                    markPolicyQuestionResolvedOptimistically(questionId);
                }
                playSoundSafe(audioSystem, SOUNDS.POLICY_VOTE);
                gameConnection.requestImmediateRefresh();
                return;
            }
            if (parsed.kind === 'error') {
                clearLocalPolicyVoteAck(gameId, playerId, questionId);
                gameConnection.requestImmediateRefresh();
                alert(parsed.message ?? 'Failed to submit vote');
                return;
            }
            showPolicyModal = false;
            markPolicyQuestionPrompted(questionId);
            if (gameId) setOnboardingProgress(gameId, { hasCompletedFirstPolicyVote: true });
            applyOptimisticPolicyVote(questionId, playerId, vote, lobbyDollars);
            // Before handleGameUpdate so feedback runs even if store merge throws.
            playSoundSafe(audioSystem, SOUNDS.POLICY_VOTE);
            if (parsed.gameState) {
                handleGameUpdate(parsed.gameState, undefined, {
                    lastUpdateAt: parsed.lastUpdateAt,
                    forceApply: true,
                    players: parsed.players
                });
            } else {
                gameConnection.requestImmediateRefresh();
            }
            const next = getNextUnvotedPolicyQuestion();
            if (next && next.question.id !== questionId) {
                showPolicyModal = true;
            }
        } catch (error: unknown) {
            if (gameId && playerId) {
                clearLocalPolicyVoteAck(gameId, playerId, questionId);
            }
            logger.error('[GameView] Failed to submit policy vote:', error);
            alert(error instanceof Error ? error.message : 'Failed to submit vote');
        } finally {
            policyVoteInFlight = false;
            policyVoteModalQuestion = null;
        }
    }
</script>

{#if gameStateData && company}
    <div class="h-screen flex flex-col bg-gray-900 text-white">
        {#if isSpectator && gameStatus === 'COMPLETED'}
            <div
                class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-amber-600/35 bg-amber-950/40 px-4 py-2 text-sm text-amber-100"
                data-testid="spectator-completed-banner"
            >
                <span>Spectator view — read-only. Browse the world state or open the recap.</span>
                <button
                    type="button"
                    class="rounded bg-amber-700/80 px-3 py-1 text-xs font-medium text-white hover:bg-amber-600"
                    onclick={() => {
                        playClick();
                        openGameRecap();
                    }}
                >
                    View recap
                </button>
            </div>
        {/if}
        <GameTopBar
            gameStateData={gameStateData}
            company={company}
            macro={macro}
            formatGameDate={formatGameDate}
            requestedTimeRate={requestedTimeRate}
            actualTimeRate={actualTimeRate}
            timeRatePeersTooltipText={timeRatePeersTooltipText}
            onTimeRateChange={timeRate.handleTimeRateChange}
            timeRateReadOnly={isSpectator || gameStatus === 'COMPLETED'}
            formatCurrency={(amount) => (macro ? formatCurrencyUtil(amount ?? 0, macro, mode) : String(amount ?? 0))}
            toggleCurrencyMode={toggleCurrencyMode}
            currencyMode={mode}
            playClick={playClick}
        />

        {#if !isSpectator}
            <PolicyBanner
                hasPolicyVotePending={hasPolicyVotePending}
                hasPolicyQuestionToVoteOn={!!pendingPolicyQuestion}
                canViewPolicy={showPolicyActionButton}
                hasDealPending={hasDealPending}
                bannerCountdownLabel={bannerCountdownLabel}
                showPolicyModal={showPolicyModal}
                onOpenPolicyModal={openPolicyModal}
                onOpenDeals={() => (showDealModal = true)}
            />
        {/if}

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
                onOpenDeals={() => {
                    if (!isSpectator) showDealModal = true;
                }}
                showLeaveActions={showLeaveActions}
                showBankruptcyButton={showBankruptcyButton}
                onLeave={handleLeaveToHome}
                onDeclareBankruptcy={() => (showDeclareBankruptcyModal = true)}
                isDeclaringBankruptcy={isDeclaringBankruptcy}
                onOpenFeedback={() => (showFeedbackDialog = true)}
                onShowInstructions={() => (showInstructionsModal = true)}
                audioSystem={audioSystem}
                playClick={playClick}
                showRecapLink={gameStatus === 'COMPLETED'}
                onOpenRecap={openGameRecap}
            />

            <div
                class="min-h-0 flex-1 px-4 pb-4 {currentPage === 'map'
                    ? 'flex flex-col overflow-visible pt-2'
                    : currentPage === 'research' || currentPage === 'events'
                      ? 'flex flex-col overflow-hidden pt-2'
                    : currentPage === 'allocate'
                      ? 'overflow-y-auto pt-0'
                      : 'overflow-y-auto pt-2'}"
            >
                <div
                    class="{currentPage === 'map' || currentPage === 'research' ? 'shrink-0 space-y-2' : 'contents'}"
                >
                    {#if tutorialTips.length > 0}
                        <TutorialTipBanner
                            tips={tutorialTips}
                            onDismiss={(id) => tutorialCoordinator.dismissTooltip(id)}
                        />
                    {/if}
                    {#if showSuggestedActions}
                        <SuggestedActions
                            progress={onboardingProgress}
                            hasPolicyVotePending={hasPolicyVotePending}
                            policyNeedsYourVote={!!pendingPolicyQuestion}
                            policyModalAvailable={showPolicyActionButton}
                            hasBlackSwanPending={blackSwanPending.length > 0}
                            currentPage={currentPage}
                            tickCount={tickCount}
                            onNavigate={(p) => (currentPage = p)}
                            onOpenPolicyModal={openPolicyModal}
                        />
                    {/if}
                </div>
                <div
                    class="{currentPage === 'research'
                        ? 'flex min-h-0 w-full flex-1 flex-col'
                        : currentPage === 'events'
                          ? 'flex min-h-0 w-full max-w-4xl flex-1 flex-col'
                        : currentPage === 'map'
                          ? 'flex min-h-0 w-full min-w-0 flex-1 flex-col'
                          : currentPage === 'world'
                            ? 'w-full'
                            : 'max-w-4xl'}"
                >
                    {#each PAGE_CONFIG as pageConfig (pageConfig.id)}
                        {#if currentPage === pageConfig.id}
                            {@const PageComponent = pageConfig.component}
                            <PageComponent />
                        {/if}
                    {/each}
                </div>
            </div>
        </div>

        <BlackSwanEventDialog
            event={blackSwanPending[0] ?? null}
            onClose={() => {
                playClick();
                if (gameId) setOnboardingProgress(gameId, { hasSeenFirstBlackSwan: true });
                blackSwanPending = blackSwanPending.slice(1);
            }}
        />

        <BankruptcyDialog
            company={bankruptCompany}
            formatCurrency={(amount) => (macro ? formatCurrencyUtil(amount ?? 0, macro, mode) : formatCompactCurrency(amount))}
            formatSharePrice={(amount) => (macro ? formatSharePriceUtil(amount, macro, mode) : '$0.00')}
            currencyTooltipMode={macro ? 'usdFiat' : 'compact'}
            onClose={() => { playClick(); bankruptCompany = null; }}
        />

        <OtherPlayerBankruptcyDialog
            event={otherPlayerBankruptEvent}
            macro={macro}
            formatCurrency={macro ? (amount: number) => formatCurrencyUtil(amount ?? 0, macro, mode) : null}
            onClose={() => { playClick(); otherPlayerBankruptEvent = null; }}
        />

        <StockPriceWarningModal
            event={stockPriceWarningEvent}
            isBitcoinStandard={$gameState?.macro?.monetaryStandard === 'bitcoin'}
            onClose={() => {
                playClick();
                const state = get(gameState);
                const currentDate = state?.currentDate;
                if (currentDate != null) {
                    lastAcknowledgedSharePriceWarningYear =
                        currentDate instanceof Date
                            ? currentDate.getFullYear()
                            : new Date(currentDate).getFullYear();
                }
                stockPriceWarningEvent = null;
                if (pendingBankruptCompany) {
                    bankruptCompany = pendingBankruptCompany;
                    pendingBankruptCompany = null;
                }
            }}
        />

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
            pendingQuestion={showPolicyModal ? policyModalDisplayQuestion : null}
            effectVoteDeadlineAt={showPolicyModal ? policyModalDisplayQuestion?.voteDeadlineAt ?? null : null}
            effectQuestionId={showPolicyModal ? policyModalDisplayQuestion?.question?.id : undefined}
            effectQuestionSpeakText={showPolicyModal ? policyModalDisplayQuestion?.question?.questionText : undefined}
            voteSubmitting={policyVoteInFlight}
            companyCash={company?.cash ?? 0}
            playerId={playerId ?? ''}
            macro={macro}
            formatCurrency={(amount) => (macro ? formatCurrencyUtil(amount ?? 0, macro, mode) : String(amount ?? 0))}
            forecastGameState={showPolicyModal ? gameStateData : null}
            forecastHumanPlayerIds={showPolicyModal ? policyForecastHumanPlayerIds : []}
            onVote={(id, vote, dollars) => { playClick(); handlePolicyVote(id, vote, dollars); }}
            onDismissReadOnly={() => {
                playClick();
                showPolicyModal = false;
            }}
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
            onAcquisitionImpactShown={onAcquisitionImpactShownFromDeal}
        />

        <AcquisitionImpactModal
            isOpen={showGlobalAcquisitionImpact && globalAcquisitionImpactReport !== null}
            report={globalAcquisitionImpactReport}
            macro={macro}
            currencyMode={mode}
            onclose={() => {
                playClick();
                closeGlobalAcquisitionImpact();
            }}
        />

        <VictoryDialog
            isOpen={weWon && !victoryDialogDismissed && !isSpectator}
            onClose={() => { playClick(); victoryDialogDismissed = true; }}
            reason={gameEndReason}
            endDate={gameStatus === 'COMPLETED' ? gameStateData?.currentDate : null}
            standings={endGameStandings}
            myStats={endGameMyStats}
            formatCurrency={(amount) => (macro ? formatCurrencyUtil(amount ?? 0, macro, mode) : String(amount ?? 0))}
            onViewRecap={openGameRecap}
            onPlayAgain={() => { playClick(); victoryDialogDismissed = true; goto('/'); }}
        />

        <GameOverDialog
            isOpen={gameStatus === 'COMPLETED' && !weWon && !gameOverDismissed && !isSpectator}
            onClose={() => { playClick(); gameOverDismissed = true; }}
            winnerName={gameOverWinnerName}
            isTie={gameEndReason === 'tie'}
            endReason={gameEndReason}
            endDate={gameStatus === 'COMPLETED' ? gameStateData?.currentDate : null}
            diagnosticMessage={gameOverWinnerDiagnostic}
            standings={endGameStandings}
            myStats={endGameMyStats}
            formatCurrency={(amount) => (macro ? formatCurrencyUtil(amount ?? 0, macro, mode) : String(amount ?? 0))}
            onViewRecap={openGameRecap}
            onPlayAgain={() => { playClick(); gameOverDismissed = true; goto('/'); }}
            eventLog={recapEventLog}
            occurredEventIds={gameStateData?.macro?.occurredEventIds}
            explanationVariantSalt={gameId ?? undefined}
        />

        <GameRecapScreen
            isOpen={showGameRecap && gameStatus === 'COMPLETED'}
            onClose={() => { playClick(); showGameRecap = false; }}
            weWon={weWon}
            gameEndReason={gameEndReason}
            endDate={gameStateData?.currentDate ?? null}
            winnerName={gameOverWinnerName}
            isTie={gameEndReason === 'tie'}
            diagnosticMessage={gameOverWinnerDiagnostic}
            standings={endGameStandings}
            myStats={endGameMyStats}
            eventLog={recapEventLog}
            formatCurrency={(amount) => (macro ? formatCurrencyUtil(amount ?? 0, macro, mode) : String(amount ?? 0))}
            formatGameDate={formatGameDate}
            onPlayAgain={() => { playClick(); showGameRecap = false; goto('/'); }}
            gameId={gameId}
            recapMacroFromState={recapMacroFromState}
            spectateMode={isSpectator}
            shareGameUrl={shareGameUrl}
            completedAt={completedAtFromApi}
        />

        {#if milestoneHeadline}
            <MilestoneHeadlineBanner
                headline={milestoneHeadline.headline}
                subline={milestoneHeadline.subline}
                onDismiss={() => (milestoneHeadline = null)}
            />
        {/if}

        {#if floatingHeadline}
            <HeadlineFloatingText
                text={floatingHeadline.text}
                color={floatingHeadline.color}
                onDone={() => (floatingHeadline = null)}
            />
        {/if}

        <ToastContainer />
    </div>
{:else}
    <div class="h-screen flex items-center justify-center bg-gray-900 text-white">
        <div>Loading game...</div>
    </div>
{/if}

