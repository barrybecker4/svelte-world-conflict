<script lang="ts">
    import type { GameRecord } from '$lib/game/types';
    import SudokuGrid from './SudokuGrid.svelte';

    interface Props {
        game: GameRecord;
    }

    let { game }: Props = $props();

    const s = $derived(game.sudoku);
    const solution = $derived(s.solution ?? null);
    const isCompetitive = $derived(s.settings.playMode === 'competitive');
</script>

<div class="results-view flex flex-col gap-6" data-testid="results-view">
    <div>
        <h2 class="text-xl font-bold mb-2">Game complete</h2>
        {#if isCompetitive && s.winnerSlotIndex != null}
            {@const winner = game.players.find(p => p.slotIndex === s.winnerSlotIndex)}
            <p class="text-[var(--color-text-muted)]">
                Winner: <strong>{winner?.name ?? 'Unknown'}</strong>
            </p>
        {:else if !isCompetitive && s.finishedAt}
            <p class="text-[var(--color-text-muted)]">
                Team finished in {Math.round((s.finishedAt - s.startedAt) / 1000)}s
            </p>
        {/if}
    </div>

    {#if isCompetitive}
        <div class="flex flex-col gap-4">
            <h3 class="font-semibold">Player boards</h3>
            <div class="flex flex-wrap gap-6">
                {#each game.players.filter(p => p.name) as player (player.slotIndex)}
                    {@const key = String(player.slotIndex)}
                    {@const board = s.boardsBySlot?.[key]}
                    {#if board}
                        <div>
                            <p class="text-sm mb-2 font-medium">{player.name}</p>
                            <SudokuGrid
                                board={board}
                                givens={s.givens}
                                gridSize={s.settings.gridSize}
                                editable={false}
                            />
                        </div>
                    {/if}
                {/each}
            </div>
        </div>
    {/if}

    {#if solution}
        <div>
            <h3 class="font-semibold mb-2">Solution</h3>
            <SudokuGrid
                board={solution}
                givens={s.givens}
                gridSize={s.settings.gridSize}
                editable={false}
            />
        </div>
    {/if}
</div>
