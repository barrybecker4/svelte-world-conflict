<script lang="ts">
    import RandomEventsIconSvg from './RandomEventsIcon.svg?raw';

    // Extract inner content from SVG string (remove outer <svg> tag)
    function extractSvgContent(svgString: string): string {
        const match = svgString.match(/<svg[^>]*>(.*?)<\/svg>/s);
        return match ? match[1] : svgString;
    }

    const randomEventsContent = $derived(extractSvgContent(RandomEventsIconSvg));
</script>

<div class="random-events-icon">
    <svg viewBox="0 0 100 100" class="random-events-icon-svg" xmlns="http://www.w3.org/2000/svg">
        {@html randomEventsContent}
    </svg>
</div>

<style>
    .random-events-icon {
        position: absolute;
        top: 60%;
        left: 50%;
        transform: translate(-50%, -50%);
        width: 105%;
        height: 105%;
        z-index: 10;
        pointer-events: none;
        opacity: 0.6;
    }

    .random-events-icon-svg {
        width: 100%;
        height: 100%;
        filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.3));
    }
</style>

