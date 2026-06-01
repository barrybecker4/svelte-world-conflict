<script lang="ts">
    import type { Spell } from '@dnd/game-core/types';
    import { spellExplanation } from '@dnd/game-core/spell/spellDescriptions';
    import HoverTextTooltip from '../tooltips/HoverTextTooltip.svelte';

    interface Props {
        spell: Spell;
    }

    let { spell }: Props = $props();
    const text = $derived(spellExplanation(spell));
</script>

<HoverTextTooltip label={spell.name} {text} />
