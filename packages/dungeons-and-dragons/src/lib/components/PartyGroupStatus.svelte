<script lang="ts">
    import type { GameRecord } from '$lib/game/types';
    import { getGroupForSlot, groupLabel } from '$lib/game/party/partyLayout';
    import { ensureGameParty } from '$lib/game/party/partyMigration';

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

<div class="rounded-lg border border-stone-700 bg-stone-900/60 p-2 text-xs text-stone-300">
    <p class="font-medium text-amber-100/90">Your group</p>
    <p class="mt-0.5 text-stone-400">{myGroupLabel}</p>
    {#if multipleGroups && elsewhereSummary}
        <p class="mt-1 text-stone-500">Elsewhere: {elsewhereSummary}</p>
    {/if}
</div>
