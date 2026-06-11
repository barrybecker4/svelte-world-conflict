<script lang="ts">
    import type { GameRecord } from '@dnd/game-core/types';
    import { getGroupForSlot, groupLabel } from '@dnd/game-core/party/partyLayout';
    import { ensureGameParty } from '@dnd/game-core/party/partyMigration';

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
    const otherGroups = $derived(party.groups.filter((g) => g.id !== myGroup?.id));
    const multipleGroups = $derived(party.groups.length > 1);

    const myGroupLabel = $derived(
        myGroup ? groupLabel(myGroup, game.dnd.sheets) : 'Unknown'
    );

    const elsewhereSummary = $derived(
        otherGroups.map((g) => groupLabel(g, game.dnd.sheets)).join('; ')
    );
</script>

<div class="group-status">
    <div class="group-left">
        <span class="group-section-label">Your group</span>
        <span class="group-names">{myGroupLabel}</span>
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
        <div class="status-pill split">
            Split
        </div>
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
        gap: 0.4rem;
        flex-wrap: wrap;
        min-width: 0;
        flex: 1;
    }

    .group-section-label {
        font-size: 0.58rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.07em;
        color: #1e3a5f;
        flex-shrink: 0;
    }

    .group-names {
        font-size: 0.72rem;
        font-weight: 600;
        color: #e2e8f0;
    }

    .elsewhere {
        font-size: 0.62rem;
        color: #475569;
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
        color: #166534;
    }

    .status-pill.split {
        background: rgba(251, 191, 36, 0.07);
        border: 1px solid rgba(251, 191, 36, 0.2);
        color: #78350f;
    }

    .status-dot {
        width: 4px;
        height: 4px;
        background: #22c55e;
        border-radius: 50%;
    }
</style>
