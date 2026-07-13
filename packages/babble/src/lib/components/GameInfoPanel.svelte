<script lang="ts">
    import type { GameRecord } from '$lib/game/types';

    interface Props {
        game: GameRecord;
        mySlotIndex: number | null;
    }

    let { game, mySlotIndex }: Props = $props();

    const currentName = $derived(
        game.players.find(p => p.slotIndex === game.babble.currentPlayerSlot)?.name ?? '—'
    );
</script>

<aside class="panel" data-testid="game-info-panel">
    <h3>Scores</h3>
    <ul>
        {#each game.players.filter(p => p.name.trim()) as p (p.slotIndex)}
            <li class:me={p.slotIndex === mySlotIndex} class:turn={game.babble.playMode === 'turn' && p.slotIndex === game.babble.currentPlayerSlot}>
                <span class="name" style:--c={p.color}>{p.name}</span>
                <span class="score">{game.babble.scores[String(p.slotIndex)] ?? 0}</span>
            </li>
        {/each}
    </ul>
    <p class="meta">Bag: {game.babble.bag.length}</p>
    {#if game.babble.playMode === 'turn'}
        <p class="meta">Turn: {currentName}</p>
    {:else}
        <p class="meta">Mode: all at once</p>
    {/if}
    {#if game.status === 'COMPLETED' && game.babble.winners}
        <p class="winner" data-testid="babble-winners">
            Winner{game.babble.winners.length > 1 ? 's' : ''}:
            {game.babble.winners
                .map(s => game.players.find(p => p.slotIndex === s)?.name ?? s)
                .join(', ')}
        </p>
    {/if}
</aside>

<style>
    .panel {
        padding: 0.75rem;
        border-radius: 0.75rem;
        border: 1px solid #334155;
        background: #0b1220;
        min-width: 10rem;
    }

    h3 {
        margin: 0 0 0.5rem;
        font-size: 0.9rem;
        color: #22d3ee;
    }

    ul {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
    }

    li {
        display: flex;
        justify-content: space-between;
        gap: 0.75rem;
        font-size: 0.875rem;
    }

    li.me .name {
        font-weight: 700;
    }

    li.turn {
        color: #a3e635;
    }

    .name {
        color: var(--c, #e2e8f0);
    }

    .score {
        font-variant-numeric: tabular-nums;
    }

    .meta {
        margin: 0.65rem 0 0;
        font-size: 0.8rem;
        color: #94a3b8;
    }

    .winner {
        margin-top: 0.75rem;
        color: #a3e635;
        font-weight: 700;
    }
</style>
