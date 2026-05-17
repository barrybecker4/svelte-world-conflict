<script lang="ts">
    import type { Spell } from '$lib/game/types';
    import { spellExplanation } from '$lib/game/spellDescriptions';

    interface Props {
        spell: Spell;
    }

    let { spell }: Props = $props();
    const text = $derived(spellExplanation(spell));
</script>

<span
    class="group relative inline max-w-full rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60"
    tabindex="0"
    title={text}
>
    <span class="cursor-help underline decoration-dotted decoration-stone-500">{spell.name}</span>
    <span
        role="tooltip"
        class="pointer-events-none invisible absolute bottom-full left-1/2 z-[100] mb-1.5 block w-72 max-w-[min(24rem,calc(100vw-2rem))] -translate-x-1/2 rounded border border-sky-500/30 bg-gray-950/95 px-2.5 py-2 text-xs leading-snug text-stone-100 opacity-0 shadow-lg transition-opacity duration-150 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100"
    >
        {text}
    </span>
</span>
