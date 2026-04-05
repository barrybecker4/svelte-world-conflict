<script lang="ts">
    interface StandingsShareRow {
        rank: number;
        companyName: string;
        netWorthLabel: string;
    }

    interface Props {
        title?: string;
        headline: string;
        subline?: string;
        winnerLine?: string;
        standingsRows: StandingsShareRow[];
        macroBullets: string[];
        gameUrl: string;
    }

    let {
        title = 'Into the Singularity',
        headline,
        subline = '',
        winnerLine = '',
        standingsRows,
        macroBullets,
        gameUrl
    }: Props = $props();
</script>

<div
    data-testid="game-share-card"
    class="box-border w-[520px] rounded-lg border border-slate-600 bg-slate-900 p-6 text-left text-slate-100 shadow-xl"
>
    <div class="text-xs font-medium uppercase tracking-wide text-slate-500">{title}</div>
    <h2 class="mt-1 text-xl font-bold text-white">{headline}</h2>
    {#if subline}
        <p class="mt-1 text-sm text-slate-400">{subline}</p>
    {/if}
    {#if winnerLine}
        <p class="mt-3 text-sm font-medium text-amber-200/90">{winnerLine}</p>
    {/if}

    {#if standingsRows.length > 0}
        <div class="mt-4 border-t border-slate-700 pt-3">
            <div class="text-xs font-semibold uppercase text-slate-500">Top companies</div>
            <ul class="mt-2 space-y-1.5 text-sm">
                {#each standingsRows as row (row.rank)}
                    <li class="flex justify-between gap-3">
                        <span class="text-slate-300"
                            >#{row.rank} {row.companyName}</span
                        >
                        <span class="shrink-0 font-mono text-slate-400">{row.netWorthLabel}</span>
                    </li>
                {/each}
            </ul>
        </div>
    {/if}

    {#if macroBullets.length > 0}
        <div class="mt-4 border-t border-slate-700 pt-3">
            <div class="text-xs font-semibold uppercase text-slate-500">Macro</div>
            <ul class="mt-2 list-inside list-disc space-y-1 text-xs text-slate-400">
                {#each macroBullets as line, i (i)}
                    <li>{line}</li>
                {/each}
            </ul>
        </div>
    {/if}

    <div class="mt-5 break-all border-t border-slate-700 pt-3 text-xs text-slate-500">
        {gameUrl}
    </div>
</div>
