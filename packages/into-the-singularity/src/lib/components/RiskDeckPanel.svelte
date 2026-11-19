<script lang="ts">
    import type { BlackSwanRiskDeckResult } from '#lib/game/events/blackSwanRiskDeck.js';
    import { MetricTooltip } from 'shared-ui';

    let { deck }: { deck: BlackSwanRiskDeckResult | null } = $props();

    let expanded = $state(false);

    function formatDailyPct(p: number): string {
        if (p >= 0.0001) return `${(p * 100).toFixed(3)}%`;
        if (p > 0) return `${(p * 100).toFixed(5)}%`;
        return '0%';
    }

    function formatApproxDaysBetween(p: number): string {
        if (p <= 0) return '—';
        const days = 1 / p;
        if (days >= 365 * 10) return `~${Math.round(days / 365)} yr between events`;
        if (days >= 365) return `~${(days / 365).toFixed(1)} yr between events`;
        if (days >= 30) return `~${Math.round(days / 30)} mo between events`;
        return `~${Math.round(days)} d between events`;
    }

    const maxDaily = $derived(
        deck?.phase === 'active' && deck.entries.length > 0 ? deck.entries[0]!.dailyProbability : 1
    );
</script>

{#if deck}
    <div class="game-panel mb-4 p-4">
        <div class="flex items-center gap-1.5" class:mb-3={expanded}>
            <button
                type="button"
                class="-m-1 flex items-center gap-2 rounded p-1 text-left text-white transition-colors hover:bg-gray-800/60"
                onclick={() => (expanded = !expanded)}
                aria-expanded={expanded}
            >
                <span
                    class="inline-block shrink-0 text-[10px] leading-none text-gray-400 transition-transform duration-150 {expanded
                        ? 'rotate-90'
                        : ''}"
                    aria-hidden="true">▶</span
                >
                <span class="text-lg font-semibold">Risk outlook</span>
            </button>
            <MetricTooltip
                text="Daily probability matches the server roll: base annual chance × difficulty × policy modifiers × inflation-related modifiers, divided by 365. Events already active are excluded."
            />
        </div>

        {#if expanded}
            <p class="mb-3 text-xs text-gray-400">
                Black swan events ranked by estimated daily chance (game difficulty, policy, and macro multipliers). Not
                yet rolled events only; relative bar shows share vs the riskiest listed.
            </p>

            {#if deck.phase === 'grace'}
                <p class="text-sm text-gray-300">
                    Random black swan rolls start after the first {deck.gracePeriodDays} in-game days. The outlook will list
                    the highest-probability events then.
                </p>
            {:else if deck.entries.length === 0}
                <p class="text-sm text-gray-400">No random black swan events are eligible to roll right now.</p>
            {:else}
                <ul class="space-y-2">
                    {#each deck.entries as row (row.id)}
                        <li class="flex flex-col gap-1">
                            <div class="flex items-center justify-between gap-2 text-sm">
                                <span class="truncate font-medium text-gray-100" title={row.name}>{row.name}</span>
                                <span
                                    class="shrink-0 text-xs text-gray-400 tabular-nums"
                                    title="Policy ×{row.policyMultiplier.toFixed(
                                        2
                                    )}, inflation ×{row.inflationMultiplier.toFixed(
                                        2
                                    )}, context ×{row.contextMultiplier.toFixed(2)}; annual adjusted {(
                                        row.adjustedAnnualProbability * 100
                                    ).toFixed(2)}%"
                                >
                                    {formatDailyPct(row.dailyProbability)} / day · {formatApproxDaysBetween(
                                        row.dailyProbability
                                    )}
                                </span>
                            </div>
                            <div class="h-1.5 overflow-hidden rounded bg-gray-700" aria-hidden="true">
                                <div
                                    class="h-full rounded bg-amber-600/90"
                                    style="width: {maxDaily > 0
                                        ? Math.min(100, (row.dailyProbability / maxDaily) * 100)
                                        : 0}%"
                                ></div>
                            </div>
                        </li>
                    {/each}
                </ul>
            {/if}
        {/if}
    </div>
{/if}
