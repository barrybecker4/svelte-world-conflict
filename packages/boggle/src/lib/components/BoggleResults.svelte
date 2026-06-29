<script lang="ts">
    import type { GameRecord, Player, SlotBreakdown } from '$lib/game/types';
    import { pickWinners } from '$lib/game/scoring';

    interface Props {
        game: GameRecord;
        players: Player[];
    }

    let { game, players }: Props = $props();

    const breakdown = $derived(game.boggle.breakdown);
    const scores = $derived(game.boggle.scores);
    const winners = $derived(
        breakdown ? pickWinners(scores, players.filter(p => p.name).map(p => p.slotIndex)) : []
    );

    function slotBreakdown(slot: number): SlotBreakdown | null {
        return breakdown?.bySlot[String(slot)] ?? null;
    }
</script>

{#if breakdown}
    <div class="results" data-testid="boggle-results">
        <h2>Final scores</h2>
        {#each players.filter(p => p.name) as player (player.slotIndex)}
            {@const slot = slotBreakdown(player.slotIndex)}
            <section class="player-result" class:winner={winners.includes(player.slotIndex)}>
                <header>
                    <span class="dot" style:background={player.color}></span>
                    <strong>{player.name}</strong>
                    <span class="points">{scores[String(player.slotIndex)] ?? 0} pts</span>
                    {#if winners.includes(player.slotIndex)}
                        <span class="badge">Winner</span>
                    {/if}
                </header>
                {#if slot && slot.words.length > 0}
                    <ul>
                        {#each slot.words as w}
                            <li class:invalid={!w.valid || w.duplicate}>
                                {w.word}
                                <span class="pts">
                                    {#if w.duplicate}
                                        (duplicate)
                                    {:else if !w.valid}
                                        ({w.reason ?? 'invalid'})
                                    {:else}
                                        +{w.points}
                                    {/if}
                                </span>
                            </li>
                        {/each}
                    </ul>
                {:else}
                    <p class="empty">No valid words</p>
                {/if}
            </section>
        {/each}
    </div>
{/if}

<style>
    .results {
        margin-top: 1.5rem;
    }

    .results h2 {
        font-size: 1.375rem;
        margin-bottom: 1rem;
    }

    .player-result {
        border: 1px solid #3f3f46;
        border-radius: 0.75rem;
        padding: 0.9rem 1.15rem;
        margin-bottom: 0.75rem;
        background: #18181b;
    }

    .player-result.winner {
        border-color: var(--game-accent-primary, #a78bfa);
    }

    header {
        display: flex;
        align-items: center;
        gap: 0.6rem;
        margin-bottom: 0.5rem;
        font-size: 1.125rem;
    }

    .dot {
        width: 0.75rem;
        height: 0.75rem;
        border-radius: 999px;
    }

    .points {
        margin-left: auto;
        font-weight: 600;
        font-size: 1.1875rem;
    }

    .badge {
        font-size: 0.9375rem;
        padding: 0.2rem 0.55rem;
        border-radius: 999px;
        background: var(--game-accent-primary, #a78bfa);
        color: #18181b;
    }

    ul {
        list-style: none;
        padding: 0;
        margin: 0;
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem 0.75rem;
    }

    li {
        font-family: ui-monospace, monospace;
        font-size: 1rem;
    }

    li.invalid {
        text-decoration: line-through;
        color: #71717a;
    }

    .pts {
        color: #a1a1aa;
        font-size: 0.9375rem;
    }

    .empty {
        color: #71717a;
        font-size: 1rem;
        margin: 0;
    }
</style>
