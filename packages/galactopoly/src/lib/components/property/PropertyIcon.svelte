<script lang="ts">
    import { getPropertyById } from '$lib/game/constants/properties';
    import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '$lib/game/constants/boardLayout';
    import SpaceportIcon from './icons/SpaceportIcon.svg?raw';
    import FusionPowerIcon from './icons/FusionPowerIcon.svg?raw';
    import WasteDisposalIcon from './icons/WasteDisposalIcon.svg?raw';

    interface Props {
        propertyId?: number;
    }

    let { propertyId }: Props = $props();

    const property = $derived(propertyId ? getPropertyById(propertyId) : null);
    const isSpaceport = $derived(propertyId ? SPACEPORT_PROPERTIES.some(sp => sp.id === propertyId) : false);
    const isUtility = $derived(propertyId ? UTILITY_PROPERTIES.some(u => u.id === propertyId) : false);
    
    // Determine which utility icon to use
    // Fusion Power Company: id 25, Waste Disposal: id 27
    const isFusionPower = $derived(propertyId === 25);
    const isWasteDisposal = $derived(propertyId === 27);

    // Extract inner content from SVG string (remove outer <svg> tag)
    function extractSvgContent(svgString: string): string {
        const match = svgString.match(/<svg[^>]*>(.*?)<\/svg>/s);
        return match ? match[1] : svgString;
    }

    const spaceportContent = $derived(extractSvgContent(SpaceportIcon));
    const fusionPowerContent = $derived(extractSvgContent(FusionPowerIcon));
    const wasteDisposalContent = $derived(extractSvgContent(WasteDisposalIcon));
</script>

{#if isSpaceport}
    <svg class="property-icon spaceport-icon" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
        {@html spaceportContent}
    </svg>
{:else if isFusionPower}
    <svg class="property-icon utility-icon" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
        {@html fusionPowerContent}
    </svg>
{:else if isWasteDisposal}
    <svg class="property-icon utility-icon" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
        {@html wasteDisposalContent}
    </svg>
{:else}
    <div class="property-icon planet-icon">🪐</div>
{/if}

<style>
    .property-icon {
        filter: drop-shadow(0 4px 8px rgba(0, 0, 0, 0.3));
    }

    .planet-icon {
        font-size: 4rem;
    }

    .spaceport-icon,
    .utility-icon {
        width: 80px;
        height: 80px;
    }
</style>

