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
        setCurrentPlayerId
    } from '#lib/stores/gameState.js';
    import { currencyMode, toggleCurrencyMode } from '#lib/stores/currencyDisplay.js';
    import {
        formatCurrency as formatCurrencyUtil,
        formatSharePrice as formatSharePriceUtil
    } from '#lib/utils/currencyFormatting.js';
    import { formatBitcoinAmountOrThrow } from '#lib/game/utils/currencyDisplay.js';
    import { formatCompactCurrency } from '#lib/utils/compactNumberFormatting.js';
    import { loadGameCreator, saveGameCreator } from '#lib/client/stores/clientStorage.js';
    import { requestRematch } from '#lib/client/rematchApi.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import type {
        GameStateData,
        GameState,
        PlayerRecord,
        Company,
        ActiveEvent,
        Proposal,
        GameEvent,
        AcquisitionImpactReport
    } from '#lib/game/types.js';
    import { logger } from 'multiplayer-framework/shared';
    import { asMap, keysOf } from '#lib/game/utils/mapOrRecord.js';
    import { findCompanyById } from '#lib/game/utils/companyUtils.js';
    import { createPolicyModalState } from '#lib/composables/policy/usePolicyModalState.svelte';
    import { usePolicyVoteActions } from '#lib/composables/policy/usePolicyVoteActions.js';
    import { useGameLeaveActions } from '#lib/composables/useGameLeaveActions.js';
    import { applyGameStateUpdate } from '#lib/client/applyGameStateUpdate.js';
    import {
        resolveGameAndPlayerId,
        getRequestedTimeRateFromState,
        getExistingBankruptcyEventIds
    } from '#lib/client/gameViewInit.js';
    import { runPeriodicGameChecks } from '#lib/client/periodic/runPeriodicGameChecks.js';
    import { applyPeriodicChecksResult } from '#lib/client/gameViewUpdateHandler.js';
    import { getGameOverWinnerName } from '#lib/client/gameOverWinner.js';
    import { useGameConnection } from '#lib/composables/useGameConnection.js';
    import { SingularitySyncClient } from '#lib/client/sync/SingularitySyncClient.js';
    import { useTimeRate } from '#lib/composables/useTimeRate.js';
    import { formatOtherPlayersTimeRateTooltip } from '#lib/composables/timeRateHelpers.js';
    import { getHasDealPending, getEarliestDealRespondDeadlineAt, formatPolicyCountdown } from '#lib/composables/usePolicyBanner.js';
    import { setupPolicyCountdownTick } from '#lib/composables/policy/policyCountdown.js';
    import {
        computeWeWonLastStanding,
        computeWeWon,
        computeShowLeaveActions,
        computeShowBankruptcyButton,
        updateGameEndFromRecord,
        startGameEndPoll
    } from '#lib/composables/useGameEndState.js';
    import { getEndGameStandings, getMyEndStats } from '#lib/composables/game-end/endGameSummary.js';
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
    import {
        CollapsibleSidePanel,
        FeedbackDialog,
        GameInstructionsModal,
        ToastContainer,
        toast,
        RematchActions,
        useWaitingRoomSync,
        playPath
    } from 'shared-ui';
    import { getEventsToToast } from '#lib/client/toastEvents.js';
    import { findNextUnseenAcquisitionImpactForAcquirer } from '#lib/client/acquisitionImpactFromEventLog.js';
    import { computeMilestonePatentSoundDelta } from '#lib/client/gameView/milestonePatentSoundDelta.js';
    import { buildGameEventToastPlan } from '#lib/client/gameView/buildGameEventToastPlan.js';
    import { bumpEngagementMetric } from '#lib/client/engagementMetrics.js';
    import { TUTORIAL_CARDS } from '#lib/game/constants/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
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
    import { TutorialCoordinator } from '#lib/client/feedback/TutorialCoordinator.js';
    import {
        getOnboardingProgress,
        setOnboardingProgress,
        onboardingProgressVersion as onboardingProgressVersionStore
    } from '#lib/client/feedback/onboardingProgress.js';
    import { audioSystem, SOUNDS, playSoundSafe } from '#lib/client/audio/index.js';
    import {
        captureMacroMultiplierSnapshot,
        formatMultiplierFloatingText,
        getMultiplierDeltas,
        getMultiplierDeltaDedupeKey,
        inferMultiplierReasonFromEventTypes
    } from '#lib/game/macro/multiplierFeedback.js';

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
    let sidePanelOpen = $state(false);
    let blackSwanPending = $state<ActiveEvent[]>([]);
    let lastEventCount = -1; // -1 = uninitialized, don't show pre-existing events on join-in-progress
    let lastPolicyDebugLog = 0;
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

    let gameStateData = $derived($gameState);
    let company = $derived($currentCompany);
    let macro = $derived($macroState);

    let players = $state<PlayerRecord[]>([]);
    let humanPlayerIdsSet = $derived(new Set(players.filter(p => !p.isAI).map(p => p.playerId)));
    let mode = $derived($currencyMode);

    /** End-game standings only show net worth; under Bitcoin standard that can exceed the allocable-coins pool (equity is not literal supply). */
    function formatEndGameStandingCurrency(amount: number | null | undefined): string {
        const v = amount ?? 0;
        const m = macro;
        if (!m) return String(v);
        if (m.monetaryStandard === 'bitcoin') {
            return formatBitcoinAmountOrThrow(v, m, 'Net worth', 'none');
        }
        return formatCurrencyUtil(v, m, mode);
    }

    const endGameCurrencyScaleTooltipMode = $derived(
        macro?.monetaryStandard === 'bitcoin' ? ('compact' as const) : ('usdFiat' as const)
    );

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
    let rematchGameId = $state<string | undefined>(undefined);
    let rematchBusy = $state(false);
    let rematchError = $state<string | null>(null);
    let gameWinnerCompanyId = $state<string | undefined>(undefined);
    let gameWinnerCompanyName = $state<string | undefined>(undefined);
    let gameEndReason = $state<string | undefined>(undefined);

    function myRematchSlot(): number | null {
        if (!gameId) return null;
        const creator = loadGameCreator(gameId);
        if (typeof creator?.playerSlotIndex === 'number') return creator.playerSlotIndex;
        const seat = players.find(p => p.playerId === playerId);
        return typeof seat?.slotIndex === 'number' ? seat.slotIndex : null;
    }

    function persistSeatForRematch(rematchId: string) {
        if (!gameId) return;
        const creator = loadGameCreator(gameId);
        const slot = myRematchSlot();
        const seat = players.find(p => p.slotIndex === slot) ?? players.find(p => p.playerId === playerId);
        if (!seat || slot === null) return;
        saveGameCreator(rematchId, {
            playerId: seat.playerId,
            playerSlotIndex: slot,
            playerName: seat.name,
            isCreator: creator?.isCreator ?? slot === 0
        });
    }

    async function enterRematch(rematchId: string) {
        persistSeatForRematch(rematchId);
        rematchError = null;
        await goto(playPath(rematchId));
    }

    async function handleRematchOrJoin() {
        if (isSpectator || rematchBusy) return;
        const slot = myRematchSlot();
        if (!gameId || slot === null) {
            rematchError = 'Not seated';
            return;
        }
        rematchBusy = true;
        rematchError = null;
        try {
            const result = await requestRematch(gameId, slot);
            rematchGameId = result.rematchGameId;
            await enterRematch(result.rematchGameId);
        } catch (e) {
            rematchError = e instanceof Error ? e.message : 'Failed to start rematch';
        } finally {
            rematchBusy = false;
        }
    }

    async function refreshRematchLink() {
        if (!gameId) return;
        try {
            const response = await fetch(`/api/game/${gameId}`);
            if (!response.ok) return;
            const data = (await response.json()) as { rematchGameId?: string };
            if (data.rematchGameId) rematchGameId = data.rematchGameId;
        } catch {
            /* keep overlay */
        }
    }

    useWaitingRoomSync<{ rematchGameId?: string }>({
        gameId: () => gameId ?? '',
        wsConfig: WEBSOCKET_CONFIG,
        playerId: () => playerId ?? undefined,
        enabled: () => gameStatus === 'COMPLETED' && !isSpectator && !!gameId,
        pollMode: () => 'playing',
        fetchState: () => refreshRematchLink(),
        onGameUpdate: data => {
            if (data?.rematchGameId) rematchGameId = data.rematchGameId;
            else void refreshRematchLink();
        }
    });

    const gameEndSetters = {
        setGameStatus: (v: string | null) => {
            gameStatus = v;
        },
        setGameWinnerCompanyId: (v: string | undefined) => {
            gameWinnerCompanyId = v;
        },
        setGameWinnerCompanyName: (v: string | undefined) => {
            gameWinnerCompanyName = v;
        },
        setGameEndReason: (v: string | undefined) => {
            gameEndReason = v;
        }
    };

    const periodicChecksSetters = {
        setLastEventCount: (v: number) => {
            lastEventCount = v;
        },
        setLastPolicyDebugLog: (v: number) => {
            lastPolicyDebugLog = v;
        },
        setPreviousCompanyStatus: (v: 'active' | 'bankrupt' | 'acquired' | null) => {
            previousCompanyStatus = v;
        },
        appendBlackSwanPending: (events: ActiveEvent[]) => {
            blackSwanPending = [...blackSwanPending, ...events];
        },
        setStockPriceWarningEvent: (e: GameEvent | null) => {
            stockPriceWarningEvent = e;
        },
        setBankruptCompany: (c: Company | null) => {
            bankruptCompany = c;
        },
        setPendingBankruptCompany: (c: Company | null) => {
            pendingBankruptCompany = c;
        },
        setOtherPlayerBankruptEvent: (e: GameEvent | null) => {
            otherPlayerBankruptEvent = e;
        }
    };

    let weWonLastStanding = $derived.by(() => computeWeWonLastStanding(gameStateData, playerId));
    let weWon = $derived.by(() => computeWeWon(weWonLastStanding, gameStatus, gameWinnerCompanyId, company?.id));
    /** Game ended from server record (COMPLETED) or from state (singularity/extinction) so Leave shows even if status update was missed */
    let gameEnded = $derived(
        gameStatus === 'COMPLETED' || macro?.singularityReached === true || macro?.extinctionReached === true
    );
    let showLeaveActions = $derived(computeShowLeaveActions(hasQuitGame, company?.status, weWon, gameEnded));
    let showBankruptcyButton = $derived(!isSpectator && computeShowBankruptcyButton(company?.status, hasQuitGame));

    let gameOverWinnerName = $derived.by(() =>
        getGameOverWinnerName(gameStateData, gameWinnerCompanyId, gameWinnerCompanyName, players)
    );

    let gameOverWinnerDiagnostic = $state<string | null>(null);
    $effect(() => {
        if (gameStatus !== 'COMPLETED' || !gameWinnerCompanyId || gameOverWinnerName) {
            gameOverWinnerDiagnostic = null;
            return;
        }
        const companyIds = keysOf(gameStateData?.companies);
        const diag = {
            gameWinnerCompanyId,
            gameWinnerCompanyName: gameWinnerCompanyName ?? undefined,
            hasGameStateData: !!gameStateData,
            companyIds,
            players: players.map(p => ({ playerId: p.playerId, companyId: p.companyId, name: p.name }))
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
        !!(
            playerId &&
            (bootVotes instanceof Set
                ? bootVotes.has(playerId)
                : Array.isArray(bootVotes) && (bootVotes as string[]).includes(playerId))
        )
    );
    let showAwayBanner = $derived(
        !isSpectator && !!(awayPlayerId && awayPlayerName && awayPlayerId !== playerId && company?.status === 'active')
    );

    const gameConnection = useGameConnection();
    const singularitySyncClient = new SingularitySyncClient();

    const policyModal = createPolicyModalState({
        getMacro: () => macro,
        getGameState: () => gameStateData,
        getCompany: () => company,
        getPlayerId: () => playerId,
        getHumanPlayerIds: () => humanPlayerIdsSet,
        isSpectator: () => isSpectator,
        requestImmediateRefresh: () => gameConnection.requestImmediateRefresh()
    });

    const policyVoteActions = usePolicyVoteActions({
        getGameId: () => gameId,
        getPlayerId: () => playerId,
        isSpectator: () => isSpectator,
        getPolicyModal: () => policyModal,
        requestImmediateRefresh: () => gameConnection.requestImmediateRefresh(),
        handleGameUpdate: (data, record, syncMeta) => handleGameUpdate(data, record, syncMeta)
    });

    const gameLeaveActions = useGameLeaveActions({
        getGameId: () => gameId,
        getPlayerId: () => playerId,
        isSpectator: () => isSpectator,
        getIsSendingBootVote: () => isSendingBootVote,
        setIsSendingBootVote: v => {
            isSendingBootVote = v;
        },
        setHasQuitGame: v => {
            hasQuitGame = v;
        }
    });

    let hasDealPending = $derived(getHasDealPending(gameStateData));
    let earliestDealRespondDeadlineAt = $derived(getEarliestDealRespondDeadlineAt(gameStateData));
    let dealCountdownNow = $state(0);
    $effect(() => setupPolicyCountdownTick(earliestDealRespondDeadlineAt, n => (dealCountdownNow = n)));
    let dealCountdownLabel = $derived.by(() => {
        const at = earliestDealRespondDeadlineAt;
        if (at == null) return null;
        return formatPolicyCountdown(at, dealCountdownNow || Date.now());
    });

    /** Auto-subscribed via `$` prefix; re-derives onboardingProgress whenever it bumps. */
    let onboardingProgress = $derived.by(() => {
        void $onboardingProgressVersionStore;
        return getOnboardingProgress(gameId);
    });
    let showSuggestedActions = $derived(
        !isSpectator && company?.status === 'active' && !onboardingProgress.hasCompletedOnboarding
    );
    let tickCount = $derived(gameStateData?.tickCount ?? 0);

    $effect(() => {
        const state = gameStateData;
        const comp = company;
        if (isSpectator) return;
        if (!state || !comp || comp.status !== 'active') return;
        if (showDealModal) return;
        const proposals: Map<string, Proposal> = asMap<Proposal>(state.proposals);
        const pendingToMe = Array.from(proposals.values()).filter(
            p => p.status === 'pending' && p.toCompanyId === comp.id
        );
        const newIds = pendingToMe.map(p => p.id).filter(id => !seenIncomingProposalIds.has(id));
        if (newIds.length > 0) {
            showDealModal = true;
            seenIncomingProposalIds = new Set([...seenIncomingProposalIds, ...newIds]);
            playSoundSafe(audioSystem, SOUNDS.DEAL_POPUP);
        }
    });

    let policyForecastHumanPlayerIds = $derived(players.filter(p => !p.isAI).map(p => p.playerId));

    let endGameStandings = $derived(
        gameStatus === 'COMPLETED'
            ? getEndGameStandings(gameStateData, players, isSpectator ? null : (company?.id ?? null))
            : []
    );
    let endGameMyStats = $derived(isSpectator ? null : getMyEndStats(company));

    // Completed rooms no longer accept invitations; a play URL is private to this tab.
    const shareGameUrl = browser ? window.location.origin : '';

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

    const timeRateContext = {
        getGameId: () => gameId,
        getPlayerId: () => playerId,
        getGameState: () => gameStateData,
        getPlayers: () => players,
        getRequestedTimeRate: () => requestedTimeRate,
        setRequestedTimeRate: (v: number) => {
            requestedTimeRate = v;
        },
        incrementVoteUpdateCounter: () => {
            voteUpdateCounter++;
        }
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

    $effect(() => {
        const running = actualTimeRate > 0 && policyModal.pendingQuestion == null && !hasDealPending && !gameEnded;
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
        const sound = gameEndReason === 'tie' ? SOUNDS.GAME_ENDED : weWon ? SOUNDS.GAME_WON : SOUNDS.GAME_LOST;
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
        if (!progress.hasCompletedOnboarding && progress.hasSetFirstBudget && progress.hasDoneMarketsAction) {
            setOnboardingProgress(gameId, { hasCompletedOnboarding: true });
        }
    });

    $effect(() => {
        if (gameStateData && company?.status === 'active') {
            const isFirstPolicyVote = !!policyModal.pendingQuestion && !onboardingProgress.hasCompletedFirstPolicyVote;
            const hasBlackSwanPending = blackSwanPending.length > 0;
            const isFirstBlackSwan = hasBlackSwanPending && !onboardingProgress.hasSeenFirstBlackSwan;
            tutorialCoordinator.updateTooltips(currentPage, policyModal.hasPolicyVotePending, hasDealPending, {
                isFirstPolicyVote,
                hasBlackSwanPending,
                isFirstBlackSwan
            });
        }
    });

    $effect(() => {
        if (isSpectator) {
            showDealModal = false;
        }
    });

    $effect(() => {
        const gid = gameId;
        const cleanup = startGameEndPoll(
            gid,
            data => {
                if (data.players) {
                    players = data.players;
                    if (playerId) {
                        const player = data.players.find(p => p.playerId === playerId);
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
            setHasSentReconnect: v => {
                hasSentReconnectThisSession = v;
            },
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
        const companiesById = asMap<Company>(state.companies);
        const plan = buildGameEventToastPlan(toShow, {
            currentCompany: currentCompanyVal ?? null,
            companiesById
        });
        for (const item of plan) {
            seenToastEventIds.add(item.eventId);
        }
        // Pausing overlays (policy vote / pending deal) must stay readable; still play sounds and headlines.
        const suppressToasts = policyModal.showModal || hasDealPending;
        for (const item of plan) {
            if (item.sound) playSoundSafe(audioSystem, item.sound);
            if (item.milestoneHeadline) milestoneHeadline = item.milestoneHeadline;
            if (item.floatingHeadline) enqueueFloatingHeadline(item.floatingHeadline);
            if (item.toast.message.includes('Industry rival')) {
                bumpEngagementMetric('industry_rival_toast_seen');
            }
            if (!suppressToasts) {
                toast(item.toast);
            }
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
        const previousIds = new Set(prevLog.map(event => event.id));
        return nextLog.filter(event => !previousIds.has(event.id)).map(event => event.type);
    }

    function resetGameViewUiState() {
        const stateBeforeClear = get(gameState);
        const currentCompanyVal = get(currentCompany);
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
        tutorialTipsUnsub = tutorialCoordinator.getTipsStore().subscribe(v => {
            tutorialTips = v;
        });
        await audioSystem.enable();
        const resolved = resolveGameAndPlayerId();
        gameId = resolved.gameId;
        playerId = resolved.playerId;
        isSpectator = resolved.spectateMode;

        if (!isSpectator) {
            resetGameViewUiState();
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
                            rematchGameId?: string;
                        };
                        updateGameEndFromRecord(gameEndSetters, j);
                        if (typeof j.completedAt === 'number') completedAtFromApi = j.completedAt;
                        if (Array.isArray(j.players)) players = j.players;
                        if (j.rematchGameId) rematchGameId = j.rematchGameId;
                    }
                } catch {
                    /* ignore */
                }
            }
        }

        if (gameId && typeof window !== 'undefined' && !isSpectator) {
            const initialState = get(gameState);
            if (initialState) {
                singularitySyncClient.reset(initialState as unknown as GameStateData, initialState.actionSeq ?? 0);
            }
            void gameConnection
                .connect(
                    gameId,
                    playerId ?? undefined,
                    handleGameUpdate,
                    record => {
                        updateGameEndFromRecord(gameEndSetters, record);
                        if (record.status === 'COMPLETED') clearTickIntervalSync();
                    },
                    singularitySyncClient,
                    (gameStateData, _seq) => {
                        handleGameUpdate(gameStateData);
                    }
                )
                .catch(error => {
                    logger.error('[GameView] WebSocket connection failed:', error);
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

    function playClick() {
        playSoundSafe(audioSystem, SOUNDS.CLICK);
    }

    function openGameRecap() {
        playClick();
        victoryDialogDismissed = true;
        gameOverDismissed = true;
        showGameRecap = true;
    }
</script>

{#if gameStateData && company}
    <div class="flex h-screen flex-col bg-gray-900 text-white" data-testid="game-interface">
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
            {gameStateData}
            {company}
            {macro}
            {formatGameDate}
            {requestedTimeRate}
            {actualTimeRate}
            {timeRatePeersTooltipText}
            onTimeRateChange={timeRate.handleTimeRateChange}
            timeRateReadOnly={isSpectator || gameStatus === 'COMPLETED'}
            formatCurrency={amount => (macro ? formatCurrencyUtil(amount ?? 0, macro, mode) : String(amount ?? 0))}
            {toggleCurrencyMode}
            currencyMode={mode}
            {playClick}
        />

        {#if !isSpectator}
            <PolicyBanner
                hasPolicyVotePending={policyModal.hasPolicyVotePending}
                hasPolicyQuestionToVoteOn={!!policyModal.pendingQuestion}
                canViewPolicy={policyModal.showPolicyActionButton}
                {hasDealPending}
                bannerCountdownLabel={policyModal.bannerCountdownLabel}
                {dealCountdownLabel}
                showPolicyModal={policyModal.showModal}
                onOpenPolicyModal={() => policyModal.openModal()}
                onOpenDeals={() => (showDealModal = true)}
            />
        {/if}

        <AwayBanner
            {showAwayBanner}
            {awayPlayerName}
            {haveIVotedToBoot}
            {isSendingBootVote}
            onBootVote={gameLeaveActions.sendBootVote}
        />

        <div class="flex min-h-0 flex-1 overflow-hidden">
            <CollapsibleSidePanel
                bind:open={sidePanelOpen}
                panelWidth="11.5rem"
                expandPanelOnSmallMobile={false}
                panelClass="singularity-sidebar-panel"
                mainClass="flex h-full min-h-0 flex-col overflow-hidden"
            >
                {#snippet panel()}
                    <GameSidebar
                        {currentPage}
                        onPageChange={p => {
                            currentPage = p;
                            sidePanelOpen = false;
                        }}
                        onOpenDeals={() => {
                            if (!isSpectator) showDealModal = true;
                            sidePanelOpen = false;
                        }}
                        {showLeaveActions}
                        {showBankruptcyButton}
                        onLeave={() => {
                            sidePanelOpen = false;
                            gameLeaveActions.handleLeaveToHome();
                        }}
                        onDeclareBankruptcy={() => {
                            sidePanelOpen = false;
                            showDeclareBankruptcyModal = true;
                        }}
                        {isDeclaringBankruptcy}
                        onOpenFeedback={() => {
                            sidePanelOpen = false;
                            showFeedbackDialog = true;
                        }}
                        onShowInstructions={() => {
                            sidePanelOpen = false;
                            showInstructionsModal = true;
                        }}
                        {audioSystem}
                        {playClick}
                        showRecapLink={gameStatus === 'COMPLETED'}
                        onOpenRecap={() => {
                            sidePanelOpen = false;
                            openGameRecap();
                        }}
                    />
                {/snippet}
                {#snippet main()}
                    <div
                        class="h-full min-h-0 flex-1 px-4 pb-4 {currentPage === 'map'
                            ? 'flex flex-col overflow-y-auto overscroll-y-contain pt-2'
                            : currentPage === 'research'
                              ? 'flex flex-col overflow-y-auto overscroll-y-contain pt-2'
                              : currentPage === 'events'
                                ? 'flex flex-col overflow-hidden pt-2'
                                : currentPage === 'allocate'
                                  ? 'overflow-y-auto pt-0'
                                  : 'overflow-y-auto pt-2'}"
                    >
                        <div
                            class={currentPage === 'map' || currentPage === 'research'
                                ? 'shrink-0 space-y-2'
                                : 'contents'}
                        >
                            {#if tutorialTips.length > 0}
                                <TutorialTipBanner
                                    tips={tutorialTips}
                                    onDismiss={id => tutorialCoordinator.dismissTooltip(id)}
                                />
                            {/if}
                            {#if showSuggestedActions}
                                <SuggestedActions
                                    progress={onboardingProgress}
                                    hasPolicyVotePending={policyModal.hasPolicyVotePending}
                                    policyNeedsYourVote={!!policyModal.pendingQuestion}
                                    policyModalAvailable={policyModal.showPolicyActionButton}
                                    hasBlackSwanPending={blackSwanPending.length > 0}
                                    {currentPage}
                                    {tickCount}
                                    onNavigate={p => {
                                        currentPage = p;
                                        sidePanelOpen = false;
                                    }}
                                    onOpenPolicyModal={() => policyModal.openModal()}
                                />
                            {/if}
                        </div>
                        <div
                            class={currentPage === 'research'
                                ? 'flex min-h-0 w-full flex-1 flex-col'
                                : currentPage === 'events'
                                  ? 'flex min-h-0 w-full max-w-4xl flex-1 flex-col'
                                  : currentPage === 'map'
                                    ? 'flex min-h-0 w-full min-w-0 flex-1 flex-col'
                                    : currentPage === 'world'
                                      ? 'w-full'
                                      : 'max-w-4xl'}
                        >
                            {#each PAGE_CONFIG as pageConfig (pageConfig.id)}
                                {#if currentPage === pageConfig.id}
                                    {@const PageComponent = pageConfig.component}
                                    <PageComponent />
                                {/if}
                            {/each}
                        </div>
                    </div>
                {/snippet}
            </CollapsibleSidePanel>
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
            formatCurrency={amount =>
                macro ? formatCurrencyUtil(amount ?? 0, macro, mode) : formatCompactCurrency(amount)}
            formatSharePrice={amount => (macro ? formatSharePriceUtil(amount, macro, mode) : '$0.00')}
            currencyTooltipMode={macro ? 'usdFiat' : 'compact'}
            onClose={() => {
                playClick();
                bankruptCompany = null;
            }}
        />

        <OtherPlayerBankruptcyDialog
            event={otherPlayerBankruptEvent}
            {macro}
            formatCurrency={macro ? (amount: number) => formatCurrencyUtil(amount ?? 0, macro, mode) : null}
            onClose={() => {
                playClick();
                otherPlayerBankruptEvent = null;
            }}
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
                        currentDate instanceof Date ? currentDate.getFullYear() : new Date(currentDate).getFullYear();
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
                await gameLeaveActions.declareBankruptcy();
                isDeclaringBankruptcy = false;
                showDeclareBankruptcyModal = false;
            }}
        />

        <FeedbackDialog
            isOpen={showFeedbackDialog}
            gameName="Into the Singularity™"
            gameVersion={VERSION}
            playerName={myPlayerName}
            onclose={() => {
                playClick();
                showFeedbackDialog = false;
            }}
        />

        {#if showInstructionsModal}
            <GameInstructionsModal
                tutorialCards={TUTORIAL_CARDS}
                gameTitle="Into the Singularity™"
                subtitle="An AI-era economic strategy game"
                userName={myPlayerName}
                version={VERSION}
                oncomplete={() => {
                    playClick();
                    showInstructionsModal = false;
                }}
                onclose={() => {
                    playClick();
                    showInstructionsModal = false;
                }}
            />
        {/if}

        <PolicyQuestionModal
            pendingQuestion={policyModal.showModal ? policyModal.modalDisplayQuestion : null}
            effectVoteDeadlineAt={policyModal.showModal
                ? (policyModal.modalDisplayQuestion?.voteDeadlineAt ?? null)
                : null}
            effectQuestionId={policyModal.showModal ? policyModal.modalDisplayQuestion?.question?.id : undefined}
            effectQuestionSpeakText={policyModal.showModal
                ? policyModal.modalDisplayQuestion?.question?.questionText
                : undefined}
            voteSubmitting={policyModal.voteInFlight}
            companyCash={company?.cash ?? 0}
            playerId={playerId ?? ''}
            {macro}
            formatCurrency={amount => (macro ? formatCurrencyUtil(amount ?? 0, macro, mode) : String(amount ?? 0))}
            forecastGameState={policyModal.showModal ? gameStateData : null}
            forecastHumanPlayerIds={policyModal.showModal ? policyForecastHumanPlayerIds : []}
            onVote={(id, vote, dollars) => {
                playClick();
                policyVoteActions.handlePolicyVote(id, vote, dollars);
            }}
            onDismissReadOnly={() => {
                playClick();
                policyModal.closeModal();
            }}
        />

        <DealModal
            isOpen={showDealModal}
            {gameId}
            {playerId}
            {company}
            gameState={$gameState}
            {macro}
            currencyMode={mode}
            formatCurrency={amount => (macro ? formatCurrencyUtil(amount ?? 0, macro, mode) : String(amount ?? 0))}
            onclose={() => {
                playClick();
                showDealModal = false;
            }}
            onProposalSent={() => {}}
            onResponseSent={() => {}}
            onAcquisitionImpactShown={onAcquisitionImpactShownFromDeal}
        />

        <AcquisitionImpactModal
            isOpen={showGlobalAcquisitionImpact && globalAcquisitionImpactReport !== null}
            report={globalAcquisitionImpactReport}
            {macro}
            currencyMode={mode}
            onclose={() => {
                playClick();
                closeGlobalAcquisitionImpact();
            }}
        />

        {#if gameStatus === 'COMPLETED' && !isSpectator}
            <div class="rematch-overlay">
                <RematchActions
                    hasRematch={!!rematchGameId}
                    {rematchBusy}
                    {rematchError}
                    onRematch={handleRematchOrJoin}
                    onJoinRematch={rematchGameId ? handleRematchOrJoin : undefined}
                />
                <button type="button" class="rounded-lg bg-gray-700 px-4 py-2 text-sm" onclick={() => goto('/')}>
                    Home
                </button>
            </div>
        {/if}

        <VictoryDialog
            isOpen={weWon && !victoryDialogDismissed && !isSpectator}
            onClose={() => {
                playClick();
                victoryDialogDismissed = true;
            }}
            reason={gameEndReason}
            endDate={gameStatus === 'COMPLETED' ? gameStateData?.currentDate : null}
            standings={endGameStandings}
            myStats={endGameMyStats}
            formatCurrency={formatEndGameStandingCurrency}
            currencyScaleTooltipMode={endGameCurrencyScaleTooltipMode}
            onViewRecap={openGameRecap}
            onPlayAgain={() => {
                playClick();
                victoryDialogDismissed = true;
                void handleRematchOrJoin();
            }}
        />

        <GameOverDialog
            isOpen={gameStatus === 'COMPLETED' && !weWon && !gameOverDismissed && !isSpectator}
            onClose={() => {
                playClick();
                gameOverDismissed = true;
            }}
            winnerName={gameOverWinnerName}
            isTie={gameEndReason === 'tie'}
            endReason={gameEndReason}
            endDate={gameStatus === 'COMPLETED' ? gameStateData?.currentDate : null}
            diagnosticMessage={gameOverWinnerDiagnostic}
            standings={endGameStandings}
            myStats={endGameMyStats}
            formatCurrency={formatEndGameStandingCurrency}
            currencyScaleTooltipMode={endGameCurrencyScaleTooltipMode}
            onViewRecap={openGameRecap}
            onPlayAgain={() => {
                playClick();
                gameOverDismissed = true;
                void handleRematchOrJoin();
            }}
            eventLog={recapEventLog}
            occurredEventIds={gameStateData?.macro?.occurredEventIds}
            explanationVariantSalt={gameId ?? undefined}
        />

        <GameRecapScreen
            isOpen={showGameRecap && gameStatus === 'COMPLETED'}
            onClose={() => {
                playClick();
                showGameRecap = false;
            }}
            {weWon}
            {gameEndReason}
            endDate={gameStateData?.currentDate ?? null}
            winnerName={gameOverWinnerName}
            isTie={gameEndReason === 'tie'}
            diagnosticMessage={gameOverWinnerDiagnostic}
            standings={endGameStandings}
            myStats={endGameMyStats}
            eventLog={recapEventLog}
            formatCurrency={formatEndGameStandingCurrency}
            currencyScaleTooltipMode={endGameCurrencyScaleTooltipMode}
            {formatGameDate}
            onPlayAgain={() => {
                playClick();
                showGameRecap = false;
                void handleRematchOrJoin();
            }}
            {gameId}
            {recapMacroFromState}
            spectateMode={isSpectator}
            {shareGameUrl}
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
    <div class="flex h-screen items-center justify-center bg-gray-900 text-white">
        <div>Loading game...</div>
    </div>
{/if}

<style>
    .rematch-overlay {
        position: fixed;
        left: 50%;
        bottom: 1.5rem;
        transform: translateX(-50%);
        z-index: 40;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        align-items: center;
        padding: 0.75rem 1rem;
        background: rgba(15, 23, 42, 0.92);
        border: 1px solid rgba(148, 163, 184, 0.4);
        border-radius: 0.75rem;
    }

    :global(.singularity-sidebar-panel) {
        background: #09090b;
        border-right: 1px solid #27272a;
    }

    :global(.singularity-sidebar-panel.open) {
        padding-top: 3.25rem;
    }
</style>
