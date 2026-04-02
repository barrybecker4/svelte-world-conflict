<script lang="ts">
    import type { GameEvent } from '$lib/game/types';
    import type { StandingRow, MyEndStats } from '$lib/composables/game-end/endGameSummary';
    import { getGameEndReasonText, formatGameEndDate } from '$lib/composables/useGameEndState';
    import { getMilestone, getMilestoneRamifications } from '$lib/game/techTree/techTree';
    import { dedupeRecapEvents } from '$lib/game/utils/recapEventDedupe';
    import EndGameSummaryPanels from './EndGameSummaryPanels.svelte';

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
        formatGameDate: (date: Date | string) => string;
        onPlayAgain: () => void;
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
        formatGameDate,
        onPlayAgain
    }: Props = $props();

    const reasonText = $derived(getGameEndReasonText(gameEndReason));
    const dateText = $derived(formatGameEndDate(endDate ?? undefined));

    const headline = $derived.by(() => {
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

    const milestoneRows = $derived.by(() => {
        const ids = myStats?.milestonesReached ?? [];
        return ids.map((id) => ({
            id,
            name: getMilestone(id)?.name ?? id
        }));
    });

    const recapEvents = $derived.by(() => {
        const filtered = eventLog.filter((e) => RECAP_TYPES.has(e.type));
        const newestFirst = filtered.slice().reverse();
        return dedupeRecapEvents(newestFirst, 48);
    });

    function eventTitle(event: GameEvent): string {
        const d = event.data as Record<string, unknown> | undefined;
        switch (event.type) {
            case 'tech_unlock':
                if (d?.milestone && typeof d.milestone === 'string') {
                    return getMilestone(d.milestone)?.name ?? d.milestone;
                }
                break;
            case 'patent_discovered':
                return event.title;
            case 'policy_resolved':
                if (d?.questionText && typeof d.questionText === 'string' && d?.outcome) {
                    return `${d.questionText} ${String(d.outcome).toUpperCase()}`;
                }
                break;
        }
        return event.title;
    }

    function eventDescription(event: GameEvent): string {
        const d = event.data as Record<string, unknown> | undefined;
        switch (event.type) {
            case 'tech_unlock':
                if (d?.milestone && typeof d.milestone === 'string') {
                    const m = getMilestone(d.milestone);
                    if (m) return m.description + getMilestoneRamifications(m);
                }
                break;
            case 'patent_discovered':
                return event.description;
            case 'policy_resolved':
                if (d?.consequence && typeof d.consequence === 'string') {
                    return d.consequence;
                }
                break;
        }
        return event.description;
    }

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
                {weWon ? 'Victory recap' : 'Game recap'}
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
                class="game-panel p-5 {weWon
                    ? 'border border-green-500/40 bg-green-950/25'
                    : 'border border-slate-500/40 bg-slate-900/50'}"
            >
                <p class="text-xl font-semibold {weWon ? 'text-green-400' : 'text-slate-200'}">{headline}</p>
                {#if dateText}
                    <p class="mt-2 text-sm text-gray-400">Game ended on {dateText}.</p>
                {/if}
                <p class="mt-1 text-sm text-gray-400">Why: {reasonText}</p>
                {#if !weWon && diagnosticMessage}
                    <p class="mt-3 rounded bg-amber-950/40 p-2 text-xs text-amber-200" data-testid="game-recap-diagnostic">
                        Diagnostic: {diagnosticMessage}
                    </p>
                {/if}
            </div>

            {#if myStats || standings.length > 0}
                <div class="game-panel p-5">
                    <h2 class="mb-3 text-base font-bold text-gray-200">Results</h2>
                    <EndGameSummaryPanels
                        variant={weWon ? 'victory' : 'defeat'}
                        standingsColumns="full"
                        {standings}
                        {myStats}
                        {formatCurrency}
                    />
                </div>
            {/if}

            {#if milestoneRows.length > 0}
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
                            <li class="border-l-2 border-gray-600 pl-3 text-sm">
                                <div class="flex flex-wrap items-baseline gap-2">
                                    <span class="text-xs font-medium uppercase text-gray-500">{typeLabel(event.type)}</span>
                                    {#if eventWhen(event)}
                                        <span class="text-xs text-gray-500">{eventWhen(event)}</span>
                                    {/if}
                                </div>
                                <div class="font-medium text-gray-200">{eventTitle(event)}</div>
                                {#if eventDescription(event)}
                                    <div class="mt-0.5 text-xs text-gray-400">{eventDescription(event)}</div>
                                {/if}
                            </li>
                        {/each}
                    </ul>
                </div>
            {/if}
        </div>

        <footer class="flex shrink-0 justify-end gap-2 border-t border-gray-700 bg-gray-800 px-4 py-3">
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
{/if}
