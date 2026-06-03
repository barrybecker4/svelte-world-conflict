<script lang="ts">
    import { featureExplanation } from '@dnd/game-core/character/creation/featureDescriptions';
    import HoverTextTooltip from '../tooltips/HoverTextTooltip.svelte';

    interface Props {
        name: string;
    }

    let { name }: Props = $props();
    const text = $derived(featureExplanation(name));
</script>

<HoverTextTooltip label={name} {text} />
