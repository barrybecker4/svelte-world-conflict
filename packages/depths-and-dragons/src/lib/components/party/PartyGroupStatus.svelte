<script lang="ts">
    import type { GameRecord } from '@dnd/game-core/types';
    import { getGroupForSlot, groupLabel } from '@dnd/game-core/party/partyLayout';
    import { ensureGameParty } from '@dnd/game-core/party/partyMigration';
    import { publicForceSize } from '@dnd/game-core/force/forceSizeBand';

    interface Props {
        game: GameRecord;
        playerSlot: number;
    }

    let { game, playerSlot }: Props = $props();

    const party = $derived.by(() => {
        ensureGameParty(game);
        return game.dnd.party!;
    });

    const myGroup = $derived(getGroupForSlot(party, playerSlot));
    const otherGroups = $derived(party.groups.filter(g => g.id !== myGroup?.id));
    const multipleGroups = $derived(party.groups.length > 1);

    const elsewhereSummary = $derived(otherGroups.map(g => groupLabel(g, game.dnd.sheets)).join('; '));

    const groupCompanions = $derived(
        Object.values(game.dnd.companions?.byId ?? {}).filter(
            c => c.status === 'active' && c.followGroupId === myGroup?.id
        )
    );

    const groupForces = $derived(
        Object.values(game.dnd.forces?.byId ?? {}).filter(
            f => f.status === 'active' && f.followGroupId === myGroup?.id
        )
    );

    function isAiSlot(slot: number): boolean {
        return game.players.find(p => p.slotIndex === slot)?.isAI === true;
    }

    function forceDisplaySize(force: (typeof groupForces)[number]): string {
        return force.publicSize ?? publicForceSize(force);
    }
</script>

<div class="group-status">
    <div class="group-left">
        <span class="group-section-label">Your Group</span>
        {#if myGroup}
            <span class="group-names">
                {#each myGroup.memberSlots as slot, i (slot)}
                    {#if i > 0}<span class="name-sep">, </span>{/if}
                    {#if slot === playerSlot}
                        <span class="name-own">{game.dnd.sheets[String(slot)]?.name ?? `Player ${slot}`}</span><span
                            class="you-suffix"
                        >
                            (you)</span
                        >
                    {:else if isAiSlot(slot)}
                        <span class="name-companion">{game.dnd.sheets[String(slot)]?.name ?? `Player ${slot}`}</span>
                    {:else}
                        <span class="name-member">{game.dnd.sheets[String(slot)]?.name ?? `Player ${slot}`}</span>
                    {/if}
                {/each}
                {#each groupCompanions as companion (companion.id)}
                    <span class="name-sep">, </span>
                    <span class="name-companion" title={companion.knownFacts.join(', ') || undefined}
                        >{companion.name}</span
                    >
                {/each}
            </span>
            {#if groupForces.length}
                <span class="force-list">
                    {#each groupForces as force (force.id)}
                        <span class="force-chip" title={force.knownFacts.join(', ') || undefined}>
                            {force.label} · {forceDisplaySize(force)}
                        </span>
                    {/each}
                </span>
            {/if}
        {/if}
        {#if multipleGroups && elsewhereSummary}
            <span class="elsewhere">· Elsewhere: {elsewhereSummary}</span>
        {/if}
    </div>
    {#if !multipleGroups}
        <div class="status-pill together">
            <span class="status-dot"></span>
            Together
        </div>
    {:else}
        <div class="status-pill split">Split</div>
    {/if}
</div>

<style>
    .group-status {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        padding: 0.5rem 0.75rem;
        border-top: 1px solid #0d1526;
    }

    .group-left {
        display: flex;
        align-items: baseline;
        gap: 0.45rem;
        flex-wrap: wrap;
        min-width: 0;
        flex: 1;
    }

    .group-section-label {
        font-size: 0.58rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.1em;
        color: #5b8fc9;
        flex-shrink: 0;
    }

    .group-names {
        font-size: 0.72rem;
    }

    .name-own,
    .name-member {
        color: #e2e8f0;
        font-weight: 600;
    }

    .you-suffix {
        color: #7a92b0;
        font-size: 0.62rem;
        font-weight: 400;
    }

    .name-sep {
        color: #64748b;
    }

    .name-companion {
        color: #c4b5fd;
        font-weight: 600;
    }

    .force-list {
        display: inline-flex;
        flex-wrap: wrap;
        gap: 0.25rem;
    }

    .force-chip {
        font-size: 0.62rem;
        font-weight: 600;
        color: #a5b4fc;
        background: rgba(99, 102, 241, 0.12);
        border: 1px solid rgba(99, 102, 241, 0.25);
        border-radius: 4px;
        padding: 1px 6px;
    }

    .elsewhere {
        font-size: 0.62rem;
        color: #64748b;
    }

    .status-pill {
        display: flex;
        align-items: center;
        gap: 0.3rem;
        border-radius: 12px;
        padding: 2px 8px;
        font-size: 0.58rem;
        font-weight: 700;
        flex-shrink: 0;
        white-space: nowrap;
    }

    .status-pill.together {
        background: rgba(34, 197, 94, 0.07);
        border: 1px solid rgba(34, 197, 94, 0.18);
        color: #4ade80;
    }

    .status-pill.split {
        background: rgba(251, 191, 36, 0.07);
        border: 1px solid rgba(251, 191, 36, 0.2);
        color: #fbbf24;
    }

    .status-dot {
        width: 4px;
        height: 4px;
        background: #22c55e;
        border-radius: 50%;
    }
</style>
