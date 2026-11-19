<script lang="ts">
    import type { GameEvent, GameRecord } from '#lib/game/types.js';
    import type { StandingRow, MyEndStats } from '#lib/composables/game-end/endGameSummary.js';
    import { getGameEndReasonText, formatGameEndDate } from '#lib/composables/useGameEndState.js';
    import { getMilestone } from '#lib/game/techTree/techTree.js';
    import { dedupeRecapEvents } from '#lib/game/utils/recapEventDedupe.js';
    import {
        getEventLogAftermathCardFields,
        getGameEventLogBodyDescription,
        getGameEventLogDescription,
        getGameEventLogTitle
    } from '#lib/client/gameEventLogDisplay.js';
    import PolicyAftermathCard from '#lib/components/policy/PolicyAftermathCard.svelte';
    import { CurrencyAmount } from 'shared-ui';
    import type { CurrencyScaleTooltipMode } from 'shared-ui/utils/currencyScaleTooltip';
    import EndGameSummaryPanels from './EndGameSummaryPanels.svelte';
    import GameShareCard from './GameShareCard.svelte';
    import { fetchMacroHistory } from '#lib/composables/macro-history/useMacroHistory.js';
    import { buildMacroRecapHighlights, type MacroRecapHistoryEntry } from '#lib/game/macro/buildMacroRecapHighlights.js';
    import { buildPostGameShareText } from '#lib/game/social/buildPostGameShareText.js';
    import { toast } from 'shared-ui';
    import { logger } from 'multiplayer-framework/shared';
    import type { RecapMacroFromState } from './recapTypes';

    const RECAP_TYPES = new Set<GameEvent['type']>([
        'game_end',
        'tech_unlock',
        'patent_discovered',
        'policy_resolved',
        'black_swan',
        'company_bankrupt',
        'world_event',
        'player_deal'
    ]);

    interface Props {
        isOpen: boolean;
        onClose: () => void;
        weWon: boolean;
        gameEndReason: string | undefined;
        endDate: Date | string | null;
        winnerName: string | null;
        isTie: boolean;
        diagnosticMessage: string | null;
        standings: StandingRow[];
        myStats: MyEndStats | null;
        eventLog: GameEvent[];
        formatCurrency: (amount: number) => string;
        currencyScaleTooltipMode?: CurrencyScaleTooltipMode;
        formatGameDate: (date: Date | string) => string;
        onPlayAgain: () => void;
        gameId: string | null;
        recapMacroFromState: RecapMacroFromState | null;
        spectateMode?: boolean;
        shareGameUrl: string;
        completedAt?: number | null;
    }

    let {
        isOpen,
        onClose,
        weWon,
        gameEndReason,
        endDate = null,
        winnerName,
        isTie,
        diagnosticMessage,
        standings,
        myStats,
        eventLog,
        formatCurrency,
        currencyScaleTooltipMode = 'usdFiat',
        formatGameDate,
        onPlayAgain,
        gameId,
        recapMacroFromState,
        spectateMode = false,
        shareGameUrl,
        completedAt = null
    }: Props = $props();

    const reasonText = $derived(getGameEndReasonText(gameEndReason));
    const dateText = $derived(formatGameEndDate(endDate ?? undefined));

    const headline = $derived.by(() => {
        if (spectateMode) {
            if (gameEndReason === 'humanity_wipeout') {
                return 'Everyone loses – humanity was wiped out.';
            }
            if (gameEndReason === 'all_humans_out') {
                return 'All human players went bankrupt or left.';
            }
            if (isTie) {
                return 'All players went bankrupt.';
            }
            if (winnerName) {
                return `${winnerName} won.`;
            }
            return 'Game results (spectator view).';
        }
        if (weWon) {
            if (gameEndReason === 'end_year') {
                return 'You had the most assets at the end year.';
            }
            if (gameEndReason === 'singularity') {
                return 'You had the most assets when the technological singularity was reached.';
            }
            return 'You are the last company standing.';
        }
        if (gameEndReason === 'humanity_wipeout') {
            return 'Everyone loses – humanity was wiped out.';
        }
        if (gameEndReason === 'all_humans_out') {
            return 'All human players went bankrupt or left.';
        }
        if (isTie) {
            return 'All players went bankrupt.';
        }
        if (winnerName) {
            return `${winnerName} won.`;
        }
        return 'A winner was declared.';
    });

    const recapTitle = $derived(spectateMode || !weWon ? 'Game recap' : 'Victory recap');

    const milestoneRows = $derived.by(() => {
        const ids = myStats?.milestonesReached ?? [];
        return ids.map(id => ({
            id,
            name: getMilestone(id)?.name ?? id
        }));
    });

    const recapEvents = $derived.by(() => {
        const filtered = eventLog.filter(e => RECAP_TYPES.has(e.type));
        const newestFirst = filtered.slice().reverse();
        return dedupeRecapEvents(newestFirst, 48);
    });

    let macroHighlightLines = $state<string[]>([]);
    let macroHighlightsLoading = $state(false);
    let fetchedMacroForShare = $state<{
        macroHistory: MacroRecapHistoryEntry[];
        currentDate: string;
    } | null>(null);

    let shareCardEl = $state<HTMLDivElement | null>(null);
    let shareBusy = $state(false);

    $effect(() => {
        if (!isOpen || !gameId) {
            macroHighlightLines = [];
            fetchedMacroForShare = null;
            macroHighlightsLoading = false;
            return;
        }

        let cancelled = false;
        macroHighlightsLoading = true;

        void fetchMacroHistory(gameId)
            .then(fetched => {
                if (cancelled) return;
                macroHighlightsLoading = false;
                const rawHist = fetched?.macroHistory ?? [];
                const hist: MacroRecapHistoryEntry[] = rawHist.map(e => ({
                    date: e.date,
                    indicators: e.indicators as MacroRecapHistoryEntry['indicators']
                }));
                const cdRaw = fetched?.currentDate ?? endDate ?? new Date().toISOString();
                const cd = cdRaw instanceof Date ? cdRaw.toISOString() : String(cdRaw);
                fetchedMacroForShare = { macroHistory: hist, currentDate: cd };
                macroHighlightLines = buildMacroRecapHighlights({
                    macroHistory: hist,
                    currentDate: cd,
                    achievedMilestones: recapMacroFromState?.achievedMilestones,
                    singularityReached: recapMacroFromState?.singularityReached,
                    extinctionReached: recapMacroFromState?.extinctionReached,
                    endReason: gameEndReason as GameRecord['endReason'],
                    winnerName,
                    occurredEventIds: recapMacroFromState?.occurredEventIds,
                    monetaryStandard: recapMacroFromState?.monetaryStandard,
                    variantSalt: gameId ?? ''
                });
            })
            .catch(() => {
                if (cancelled) return;
                macroHighlightsLoading = false;
                const cdRaw = endDate ?? new Date().toISOString();
                const cd = cdRaw instanceof Date ? cdRaw.toISOString() : String(cdRaw);
                const hist: MacroRecapHistoryEntry[] = [];
                fetchedMacroForShare = { macroHistory: hist, currentDate: cd };
                macroHighlightLines = buildMacroRecapHighlights({
                    macroHistory: hist,
                    currentDate: cd,
                    achievedMilestones: recapMacroFromState?.achievedMilestones,
                    singularityReached: recapMacroFromState?.singularityReached,
                    extinctionReached: recapMacroFromState?.extinctionReached,
                    endReason: gameEndReason as GameRecord['endReason'],
                    winnerName,
                    occurredEventIds: recapMacroFromState?.occurredEventIds,
                    monetaryStandard: recapMacroFromState?.monetaryStandard,
                    variantSalt: gameId ?? ''
                });
            });

        return () => {
            cancelled = true;
        };
    });

    const showWinnerPanel = $derived(standings.length > 0 && !isTie && gameEndReason !== 'humanity_wipeout');

    const shareStandingsRows = $derived(
        standings.slice(0, 3).map(r => ({
            rank: r.rank,
            companyName: r.companyName,
            netWorthLabel: formatCurrency(r.netWorth)
        }))
    );

    const shareMacroBullets = $derived(macroHighlightLines.slice(0, 3));

    const shareHeadlineForCard = $derived(headline);
    const shareSublineForCard = $derived(dateText ? `Ended ${dateText}` : reasonText ? reasonText : '');

    function typeLabel(type: GameEvent['type']): string {
        return type.replace(/_/g, ' ');
    }

    function eventWhen(event: GameEvent): string {
        const ts = event.timestamp;
        if (!ts) return '';
        const tsDate = ts instanceof Date ? ts : new Date(ts as string);
        if (isNaN(tsDate.getTime())) return '';
        return formatGameDate(tsDate);
    }

    function buildShareTextPayload() {
        const macro = fetchedMacroForShare ?? { macroHistory: [], currentDate: String(endDate ?? '') };
        return buildPostGameShareText({
            gameId: gameId ?? '',
            gameUrl: shareGameUrl,
            winnerCompanyName: winnerName ?? undefined,
            endReason: gameEndReason as GameRecord['endReason'],
            completedAt: completedAt ?? undefined,
            macroHistory: macro.macroHistory,
            currentDate: macro.currentDate,
            achievedMilestones: recapMacroFromState?.achievedMilestones,
            singularityReached: recapMacroFromState?.singularityReached,
            extinctionReached: recapMacroFromState?.extinctionReached,
            occurredEventIds: recapMacroFromState?.occurredEventIds,
            monetaryStandard: recapMacroFromState?.monetaryStandard,
            variantSalt: gameId ?? ''
        });
    }

    async function copyShareText() {
        if (!gameId) return;
        try {
            const text = buildShareTextPayload();
            await navigator.clipboard.writeText(text);
            toast({ message: 'Summary copied to clipboard', variant: 'success' });
        } catch (e) {
            logger.warn('Copy recap failed', e);
            toast({ message: 'Could not copy', variant: 'error' });
        }
    }

    async function shareNative() {
        if (!gameId) return;
        const text = buildShareTextPayload();
        const payload: ShareData = { title: 'Into the Singularity', text };
        try {
            if (navigator.share && navigator.canShare?.(payload)) {
                await navigator.share(payload);
            } else {
                await copyShareText();
            }
        } catch (e) {
            if ((e as Error)?.name === 'AbortError') return;
            logger.warn('Share failed', e);
            await copyShareText();
        }
    }

    async function saveShareImage() {
        if (!shareCardEl || !gameId || shareBusy) return;
        shareBusy = true;
        try {
            const { toPng } = await import('html-to-image');
            const dataUrl = await toPng(shareCardEl, { pixelRatio: 2, cacheBust: true });
            const link = document.createElement('a');
            link.download = `its-recap-${gameId.replace(/[^a-z0-9-]/gi, '-')}.png`;
            link.href = dataUrl;
            link.click();
            toast({ message: 'Image saved', variant: 'success' });
        } catch (e) {
            logger.warn('Share image failed', e);
            toast({ message: 'Could not create image', variant: 'error' });
        } finally {
            shareBusy = false;
        }
    }

    async function shareImageNative() {
        if (!shareCardEl || !gameId || shareBusy) return;
        shareBusy = true;
        try {
            const { toPng } = await import('html-to-image');
            const dataUrl = await toPng(shareCardEl, { pixelRatio: 2, cacheBust: true });
            const res = await fetch(dataUrl);
            const blob = await res.blob();
            const file = new File([blob], `its-recap-${gameId}.png`, { type: 'image/png' });
            const shareData: ShareData = { files: [file], title: 'Into the Singularity' };
            if (navigator.share && navigator.canShare?.(shareData)) {
                await navigator.share(shareData);
            } else {
                await saveShareImage();
            }
        } catch (e) {
            if ((e as Error)?.name === 'AbortError') return;
            logger.warn('Share image native failed', e);
            await saveShareImage();
        } finally {
            shareBusy = false;
        }
    }
</script>

{#if isOpen}
    <div
        class="fixed inset-0 z-[300] flex flex-col bg-gray-900 text-white"
        role="dialog"
        aria-modal="true"
        aria-labelledby="game-recap-title"
        data-testid="game-recap-screen"
    >
        <header class="flex shrink-0 items-center justify-between gap-3 border-b border-gray-700 bg-gray-800 px-4 py-3">
            <h1 id="game-recap-title" class="text-lg font-semibold">
                {recapTitle}
            </h1>
            <button
                type="button"
                class="rounded px-3 py-1.5 text-sm text-gray-300 hover:bg-gray-700 hover:text-white"
                onclick={onClose}
            >
                Close
            </button>
        </header>

        <div class="mx-auto w-full max-w-3xl flex-1 space-y-6 overflow-y-auto p-4">
            <div
                class="game-panel p-5 {weWon && !spectateMode
                    ? 'border border-green-500/40 bg-green-950/25'
                    : 'border border-slate-500/40 bg-slate-900/50'}"
            >
                <p class="text-xl font-semibold {weWon && !spectateMode ? 'text-green-400' : 'text-slate-200'}">
                    {headline}
                </p>
                {#if dateText}
                    <p class="mt-2 text-sm text-gray-400">Game ended on {dateText}.</p>
                {/if}
                <p class="mt-1 text-sm text-gray-400">Why: {reasonText}</p>
                {#if spectateMode}
                    <p class="mt-2 text-xs text-slate-500">Spectator view — you are not playing as a company.</p>
                {/if}
                {#if !weWon && !spectateMode && diagnosticMessage}
                    <p
                        class="mt-3 rounded bg-amber-950/40 p-2 text-xs text-amber-200"
                        data-testid="game-recap-diagnostic"
                    >
                        Diagnostic: {diagnosticMessage}
                    </p>
                {/if}
            </div>

            {#if showWinnerPanel}
                {@const top = standings[0]}
                <div class="game-panel border border-amber-500/30 bg-amber-950/15 p-5">
                    <h2 class="mb-2 text-base font-bold text-amber-100">Winner</h2>
                    <p class="text-sm text-slate-200">
                        <span class="font-semibold text-white">{top.companyName}</span>
                        <span class="text-slate-400"> — {top.playerName}</span>
                    </p>
                    <p class="mt-1 font-mono text-sm text-amber-200/90">
                        Net worth
                        <CurrencyAmount
                            value={formatCurrency(top.netWorth)}
                            scaleAmount={top.netWorth}
                            scaleTooltipMode={currencyScaleTooltipMode}
                        />
                    </p>
                </div>
            {/if}

            {#if macroHighlightsLoading}
                <div class="game-panel p-5 text-sm text-slate-400">Loading macro highlights…</div>
            {:else if macroHighlightLines.length > 0}
                <div class="game-panel p-5">
                    <h2 class="mb-3 text-base font-bold text-gray-200">World in numbers</h2>
                    <p class="mb-2 text-xs text-gray-500">
                        Macro arc from stored history (same source as in-game charts).
                    </p>
                    <ul class="list-inside list-disc space-y-1.5 text-sm text-gray-300">
                        {#each macroHighlightLines as line, hi (hi)}
                            <li>{line}</li>
                        {/each}
                    </ul>
                </div>
            {/if}

            {#if myStats || standings.length > 0}
                <div class="game-panel p-5">
                    <h2 class="mb-3 text-base font-bold text-gray-200">Results</h2>
                    <EndGameSummaryPanels
                        variant={spectateMode || !weWon ? 'defeat' : 'victory'}
                        standingsColumns="full"
                        {standings}
                        {myStats}
                        {formatCurrency}
                        {currencyScaleTooltipMode}
                    />
                </div>
            {/if}

            {#if !spectateMode && milestoneRows.length > 0}
                <div class="game-panel p-5">
                    <h2 class="mb-3 text-base font-bold text-gray-200">Your milestones</h2>
                    <ul class="list-inside list-disc space-y-1 text-sm text-gray-300">
                        {#each milestoneRows as row (row.id)}
                            <li>{row.name}</li>
                        {/each}
                    </ul>
                </div>
            {/if}

            {#if recapEvents.length > 0}
                <div class="game-panel p-5">
                    <h2 class="mb-3 text-base font-bold text-gray-200">Run timeline</h2>
                    <p class="mb-3 text-xs text-gray-500">Notable events from this game (most recent first).</p>
                    <ul class="space-y-3">
                        {#each recapEvents as event, recapIdx (`${recapIdx}-${event.type}-${String(event.timestamp)}`)}
                            {@const aftermath = getEventLogAftermathCardFields(event)}
                            {@const logDesc = getGameEventLogDescription(event)}
                            <li class="border-l-2 border-gray-600 pl-3 text-sm">
                                <div class="flex flex-wrap items-baseline gap-2">
                                    <span class="text-xs font-medium text-gray-500 uppercase"
                                        >{typeLabel(event.type)}</span
                                    >
                                    {#if eventWhen(event)}
                                        <span class="text-xs text-gray-500">{eventWhen(event)}</span>
                                    {/if}
                                </div>
                                <div class="font-medium text-gray-200">{getGameEventLogTitle(event)}</div>
                                {#if aftermath}
                                    {#if event.type === 'policy_resolved'}
                                        <PolicyAftermathCard {aftermath} variant="recap" />
                                    {:else}
                                        <div class="mt-0.5 text-xs text-gray-400">
                                            {getGameEventLogBodyDescription(event)}
                                        </div>
                                        <PolicyAftermathCard {aftermath} variant="recap" />
                                    {/if}
                                {:else if logDesc}
                                    <div class="mt-0.5 text-xs text-gray-400">{logDesc}</div>
                                {/if}
                            </li>
                        {/each}
                    </ul>
                </div>
            {/if}
        </div>

        <footer
            class="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-gray-700 bg-gray-800 px-4 py-3"
        >
            <button
                type="button"
                class="rounded border border-gray-600 bg-gray-700 px-3 py-2 text-sm font-medium hover:bg-gray-600"
                onclick={copyShareText}
                disabled={!gameId}
            >
                Copy summary
            </button>
            <button
                type="button"
                class="rounded border border-gray-600 bg-gray-700 px-3 py-2 text-sm font-medium hover:bg-gray-600"
                onclick={shareNative}
                disabled={!gameId}
            >
                Share…
            </button>
            <button
                type="button"
                class="rounded border border-gray-600 bg-gray-700 px-3 py-2 text-sm font-medium hover:bg-gray-600"
                onclick={saveShareImage}
                disabled={!gameId || shareBusy}
            >
                Save image
            </button>
            {#if typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof navigator.canShare === 'function'}
                <button
                    type="button"
                    class="rounded border border-gray-600 bg-gray-700 px-3 py-2 text-sm font-medium hover:bg-gray-600"
                    onclick={shareImageNative}
                    disabled={!gameId || shareBusy}
                >
                    Share image
                </button>
            {/if}
            <button
                type="button"
                class="rounded border border-gray-600 bg-gray-700 px-4 py-2 text-sm font-medium hover:bg-gray-600"
                onclick={onClose}
            >
                Back to game
            </button>
            <button
                type="button"
                class="rounded bg-blue-600 px-4 py-2 text-sm font-medium hover:bg-blue-500"
                onclick={onPlayAgain}
            >
                Play again
            </button>
        </footer>
    </div>

    <div class="pointer-events-none fixed top-0 left-[-9999px] z-0" aria-hidden="true">
        <div bind:this={shareCardEl}>
            <GameShareCard
                headline={shareHeadlineForCard}
                subline={shareSublineForCard}
                winnerLine={winnerName ? `Winner: ${winnerName}` : ''}
                standingsRows={shareStandingsRows}
                macroBullets={shareMacroBullets}
                gameUrl={shareGameUrl}
            />
        </div>
    </div>
{/if}
