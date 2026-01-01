<script lang="ts">
    import SpaceportIconSvg from '../../property/icons/SpaceportIcon.svg?raw';

    // Extract inner content from SVG string (remove outer <svg> tag)
    function extractSvgContent(svgString: string): string {
        const match = svgString.match(/<svg[^>]*>(.*?)<\/svg>/s);
        return match ? match[1] : svgString;
    }

    const spaceportContent = $derived(extractSvgContent(SpaceportIconSvg));
</script>

<div class="spaceport-icon">
    <svg viewBox="0 0 100 100" class="spaceport-icon-svg" xmlns="http://www.w3.org/2000/svg">
        {@html spaceportContent}
    </svg>
</div>

<style>
    .spaceport-icon {
        position: absolute;
        top: 60%;
        left: 50%;
        transform: translate(-50%, -50%);
        width: 60%;
        height: 60%;
        z-index: 10;
        pointer-events: none;
        opacity: 0.5;
    }

    .spaceport-icon-svg {
        width: 100%;
        height: 100%;
        filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.3));
    }
</style>

