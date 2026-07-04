<script lang="ts">
    import type { GameRecord, ProgressWire } from '$lib/game/types';

    interface Props {
        game: GameRecord;
        mySlotIndex: number | null;
    }

    let { game, mySlotIndex }: Props = $props();

    const progress = $derived(game.sudoku.progressBySlot ?? {});
    const isCompetitive = $derived(game.sudoku.settings.playMode === 'competitive');
</script>

{#if isCompetitive}
    <aside class="progress-sidebar" data-testid="player-progress-sidebar">
        <h3 class="text-sm font-semibold mb-2">Progress</h3>
        <ul class="flex flex-col gap-2">
            {#each game.players.filter(p => p.name) as player (player.slotIndex)}
                {@const key = String(player.slotIndex)}
                {@const prog = progress[key] as ProgressWire | undefined}
                <li class="flex items-center justify-between gap-2 text-sm">
                    <span class="flex items-center gap-2">
                        <span
                            class="inline-block h-2.5 w-2.5 rounded-full"
                            style="background: {player.color}"
                        ></span>
                        {player.name}
                        {#if mySlotIndex === player.slotIndex}
                            <span class="text-[var(--color-text-muted)]">(you)</span>
                        {/if}
                    </span>
                    <span class="tabular-nums">
                        {#if prog?.finished}
                            Done
                        {:else}
                            {prog?.filledPercent ?? 0}%
                        {/if}
                    </span>
                </li>
            {/each}
        </ul>
    </aside>
{/if}

<style>
    .progress-sidebar {
        min-width: 10rem;
        padding: 0.75rem;
        border: 1px solid var(--color-border);
        border-radius: var(--radius-md, 0.5rem);
        background: var(--color-surface);
    }
</style>
