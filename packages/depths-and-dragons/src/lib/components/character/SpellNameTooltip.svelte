<script lang="ts">
    import type { Spell } from '$lib/game/types';
    import { spellExplanation } from '$lib/game/spell/spellDescriptions';
    import HoverTextTooltip from '../tooltips/HoverTextTooltip.svelte';

    interface Props {
        spell: Spell;
    }

    let { spell }: Props = $props();
    const text = $derived(spellExplanation(spell));
</script>

<HoverTextTooltip label={spell.name} {text} />
