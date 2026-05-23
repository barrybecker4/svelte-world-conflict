<script lang="ts">
    import { featureExplanation } from '$lib/game/character/featureDescriptions';
    import HoverTextTooltip from '../tooltips/HoverTextTooltip.svelte';

    interface Props {
        name: string;
    }

    let { name }: Props = $props();
    const text = $derived(featureExplanation(name));
</script>

<HoverTextTooltip label={name} {text} />
