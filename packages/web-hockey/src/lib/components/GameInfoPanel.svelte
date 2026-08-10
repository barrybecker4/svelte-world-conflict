<script lang="ts">
    import type { WebHockeyState } from '$lib/game/entities/gameTypes';

    interface Props {
        state: WebHockeyState;
        localSlotIndex: number | null;
        version: string;
    }

    let { state, localSlotIndex, version }: Props = $props();
</script>

<div class="info">
    <p>Table: {state.tableSize} players</p>
    <p>Your seat: {localSlotIndex !== null ? localSlotIndex + 1 : '—'}</p>
    <p>Last touch: {state.lastTouchSlot !== null ? state.lastTouchSlot + 1 : '—'}</p>
    <p class="ver">v{version}</p>
    <ol>
        {#each state.players as p (p.slotIndex)}
            <li style="color: {p.color}">
                {p.name}{p.isAI ? ' (AI)' : ''}: {state.scores[p.slotIndex] ?? 0}
            </li>
        {/each}
    </ol>
</div>

<style>
    .info {
        font-size: 0.875rem;
        color: #cbd5e1;
    }
    .ver {
        opacity: 0.6;
        font-size: 0.75rem;
    }
    ol {
        padding-left: 1.1rem;
    }
</style>
