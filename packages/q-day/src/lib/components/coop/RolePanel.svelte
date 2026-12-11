<script lang="ts">
    import { ROLE_TIPS } from '#lib/coop/coopTooltipCopy.js';
    import type { CoopRole, PlayerSeat } from '#lib/core/coop/types.js';

    interface Props {
        seats: PlayerSeat[];
        mySlotIndex: number | null;
        roleLabel: Record<string, string>;
    }

    let { seats, mySlotIndex, roleLabel }: Props = $props();

    const ROLE_FOCUS: Record<CoopRole, string> = {
        'hardware-lead': 'Cold & hardware',
        'node-operator': 'Block bytes & Lightning',
        'security-researcher': 'Scheme health & R&D',
        'wallet-owner': 'Exposure triage'
    };

    function tipFor(role: CoopRole): string {
        return ROLE_TIPS[role] ?? 'Team role in this TOY migration exercise.';
    }
</script>

<div class="roles" data-testid="role-panel">
    <h3>Team</h3>
    <ul>
        {#each seats as seat (seat.slotIndex)}
            <li
                class:mine={seat.slotIndex === mySlotIndex}
                data-testid={`seat-${seat.slotIndex}`}
                aria-current={seat.slotIndex === mySlotIndex ? 'true' : undefined}
                title={`${seat.name} — ${tipFor(seat.role)}`}
            >
                <div class="who">
                    <span class="name" title={seat.name}>
                        {seat.name}{#if seat.slotIndex === mySlotIndex && seat.name.toLowerCase() !== 'you'}
                            {' '}(you){/if}
                        {#if seat.isAI}
                            <span class="ai-tag">AI</span>
                        {/if}
                    </span>
                    <span class="role">
                        {roleLabel[seat.role] ?? seat.role} · {ROLE_FOCUS[seat.role]}
                    </span>
                </div>
                <span class="ready" class:on={seat.ready} aria-label={seat.ready ? 'Ready' : 'Still planning'}>
                    {seat.ready ? 'Ready ✓' : 'Planning'}
                </span>
            </li>
        {/each}
    </ul>
</div>

<style>
    .roles h3 {
        margin: 0 0 0.45rem;
        font-size: 0.85rem;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: #94a3b8;
    }
    ul {
        list-style: none;
        margin: 0;
        padding: 0;
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.4rem;
    }
    @media (max-width: 480px) {
        ul {
            grid-template-columns: 1fr;
        }
    }
    li {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.5rem;
        padding: 0.4rem 0.6rem;
        border-radius: 0.45rem;
        border: 1px solid #334155;
        background: #0f172a;
        font-size: 0.8rem;
    }
    li.mine {
        border-color: var(--game-accent-500);
        background: color-mix(in srgb, var(--game-accent-900) 30%, #0f172a);
    }
    .who {
        display: flex;
        flex-direction: column;
        gap: 0.08rem;
        min-width: 0;
    }
    .name {
        font-weight: 600;
        color: #f1f5f9;
        white-space: normal;
        overflow-wrap: anywhere;
        line-height: 1.25;
        display: inline-flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.35rem;
    }
    .ai-tag {
        font-size: 0.62rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        padding: 0.05rem 0.32rem;
        border-radius: 999px;
        background: #1e293b;
        border: 1px solid #475569;
        color: #94a3b8;
    }
    .role {
        color: #94a3b8;
        font-size: 0.7rem;
    }
    .ready {
        font-size: 0.7rem;
        color: #64748b;
        white-space: nowrap;
    }
    .ready.on {
        color: #5eead4;
        font-weight: 700;
    }
</style>
