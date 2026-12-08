<script lang="ts">
    import type { PlayerSeat } from '#lib/core/coop/types.js';

    interface Props {
        seats: PlayerSeat[];
        mySlotIndex: number | null;
        roleLabel: Record<string, string>;
    }

    let { seats, mySlotIndex, roleLabel }: Props = $props();
</script>

<div class="roles" data-testid="role-panel">
    <h3>Roles</h3>
    <ul>
        {#each seats as seat (seat.slotIndex)}
            <li
                class:mine={seat.slotIndex === mySlotIndex}
                data-testid={`seat-${seat.slotIndex}`}
                aria-current={seat.slotIndex === mySlotIndex ? 'true' : undefined}
            >
                <span class="name">
                    {seat.name}{seat.isAI ? ' (AI)' : ''}{seat.slotIndex === mySlotIndex ? ' (you)' : ''}
                </span>
                <span class="role">{roleLabel[seat.role] ?? seat.role}</span>
                <span class="ready" class:on={seat.ready} aria-label={seat.ready ? 'Ready' : 'Still planning'}>
                    {seat.ready ? 'Ready' : 'Planning'}
                </span>
            </li>
        {/each}
    </ul>
</div>

<style>
    .roles h3 {
        margin: 0 0 0.5rem;
        font-size: 0.95rem;
        color: var(--game-accent-300);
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
        display: grid;
        grid-template-columns: 1fr auto auto;
        gap: 0.5rem;
        align-items: center;
        min-height: 44px;
        padding: 0.35rem 0.55rem;
        border-radius: 0.4rem;
        border: 1px solid #334155;
        background: #0f172a;
        font-size: 0.85rem;
    }
    li.mine {
        border-color: var(--game-accent-500);
    }
    .name {
        font-weight: 600;
    }
    .role {
        color: #94a3b8;
        font-size: 0.75rem;
    }
    .ready {
        font-size: 0.75rem;
        color: #64748b;
    }
    .ready.on {
        color: #5eead4;
        font-weight: 700;
    }
</style>
