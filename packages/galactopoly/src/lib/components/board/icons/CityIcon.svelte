<script lang="ts">
    import CityIconSvg from './CityIcon.svg?raw';
    import { extractSvgContent } from '$lib/utils/svgUtils';

    interface Props {
        size?: string;
        color?: string;
    }

    let { size = '1em', color = 'currentColor' }: Props = $props();

    const cityContent = $derived(extractSvgContent(CityIconSvg));
</script>

<svg
    viewBox="0 0 100 100"
    width={size}
    height={size}
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
>
    {@html cityContent}
</svg>
