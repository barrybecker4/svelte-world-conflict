<script lang="ts">
    import ColonyIconSvg from './ColonyIcon.svg?raw';
    import { extractSvgContent } from '$lib/utils/svgUtils';

    interface Props {
        size?: string;
        color?: string;
    }

    let { size = '1em', color = 'currentColor' }: Props = $props();

    const colonyContent = $derived(extractSvgContent(ColonyIconSvg));
</script>

<svg
    viewBox="0 0 90 95"
    width={size}
    height={size}
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
>
    {@html colonyContent}
</svg>
