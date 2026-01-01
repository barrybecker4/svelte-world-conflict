<script lang="ts">
    import FusionPowerIcon from '../../property/icons/FusionPowerIcon.svg?raw';
    import WasteDisposalIcon from '../../property/icons/WasteDisposalIcon.svg?raw';

    interface Props {
        propertyId?: number;
    }

    let { propertyId }: Props = $props();

    // Determine which utility icon to use
    // Fusion Power Company: id 25, Waste Disposal: id 27
    const isFusionPower = $derived(propertyId === 25);
    const isWasteDisposal = $derived(propertyId === 27);

    // Extract inner content from SVG string (remove outer <svg> tag)
    function extractSvgContent(svgString: string): string {
        const match = svgString.match(/<svg[^>]*>(.*?)<\/svg>/s);
        return match ? match[1] : svgString;
    }

    const fusionPowerContent = $derived(extractSvgContent(FusionPowerIcon));
    const wasteDisposalContent = $derived(extractSvgContent(WasteDisposalIcon));
</script>

<div class="utility-icon">
    {#if isFusionPower}
        <svg viewBox="0 0 100 100" class="utility-icon-svg" xmlns="http://www.w3.org/2000/svg">
            {@html fusionPowerContent}
        </svg>
    {:else if isWasteDisposal}
        <svg viewBox="0 0 100 100" class="utility-icon-svg" xmlns="http://www.w3.org/2000/svg">
            {@html wasteDisposalContent}
        </svg>
    {/if}
</div>

<style>
    .utility-icon {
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

    .utility-icon-svg {
        width: 100%;
        height: 100%;
        filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.3));
    }
</style>

