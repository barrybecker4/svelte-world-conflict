<script lang="ts">
    import ColonyIconSvg from './ColonyIcon.svg?raw';

    interface Props {
        size?: string;
        color?: string;
    }

    let { size = '1em', color = 'currentColor' }: Props = $props();

    // Extract inner content from SVG string (remove outer <svg> tag)
    function extractSvgContent(svgString: string): string {
        const match = svgString.match(/<svg[^>]*>(.*?)<\/svg>/s);
        return match ? match[1] : svgString;
    }

    const colonyContent = $derived(extractSvgContent(ColonyIconSvg));
</script>

<svg
    viewBox="0 0 100 100"
    width={size}
    height={size}
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
>
    {@html colonyContent}
</svg>
