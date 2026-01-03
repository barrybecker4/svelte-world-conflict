<script lang="ts">
    import { Modal } from 'shared-ui';
    import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
    import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '$lib/game/constants/boardLayout';
    import { getPropertyByAnyType } from '$lib/game/mechanics/propertyUtils';
    import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
    import { useDraggableModal } from 'shared-ui';
    import { createPropertyHandler } from '$lib/utils/propertyHandlerUtils';
    import { usePropertyTaxInfo } from '$lib/composables/usePropertyTaxInfo';
    import { usePropertyPermissions } from '$lib/composables/usePropertyPermissions';
    import { useOwnedPropertyCounts } from '$lib/composables/useOwnedPropertyCounts';
    import PropertyDialogHero from './PropertyDialogHero.svelte';
    import RegularPropertyTaxSchedule from './RegularPropertyTaxSchedule.svelte';
    import SpaceportTaxSchedule from './SpaceportTaxSchedule.svelte';
    import UtilityTaxSchedule from './UtilityTaxSchedule.svelte';

    interface Props {
        isOpen?: boolean;
        propertyId?: number;
        gameState?: GalactopolyGameStateData | null;
        playerSlotIndex?: number;
        onclose?: () => void;
        onMortgage?: (propertyId: number) => Promise<void>;
        onUnmortgage?: (propertyId: number) => Promise<void>;
        onBuildColony?: (propertyId: number) => Promise<void>;
        onBuildCity?: (propertyId: number) => Promise<void>;
        onSellBuilding?: (propertyId: number) => Promise<void>;
        onSellProperty?: (propertyId: number) => Promise<void>;
    }

    let {
        isOpen = false,
        propertyId,
        gameState = null,
        playerSlotIndex = 0,
        onclose,
        onMortgage,
        onUnmortgage,
        onBuildColony,
        onBuildCity,
        onSellBuilding,
        onSellProperty
    }: Props = $props();

    // Drag functionality
    const { handleMouseMove, handleMouseUp } = useDraggableModal(() => isOpen, '.property-dialog-modal');


    // Property type information
    const property = $derived(propertyId ? getPropertyByAnyType(propertyId) : null);
    const propertyType = $derived.by(() => {
        const isSpaceport = propertyId ? SPACEPORT_PROPERTIES.some(sp => sp.id === propertyId) : false;
        const isUtility = propertyId ? UTILITY_PROPERTIES.some(u => u.id === propertyId) : false;
        const isRegularProperty = !!property && !isSpaceport && !isUtility;
        const propertyColor = isSpaceport ? 'spaceport' : isUtility ? 'utility' : ((property as any)?.color || 'light-blue');

        return {
            isSpaceport,
            isUtility,
            isRegularProperty,
            propertyColor
        };
    });

    // Ownership and state information
    const ownership = $derived.by(() => {
        if (!gameState || !propertyId) {
            return {
                ownerSlot: null,
                ownerPlayer: null,
                isMortgaged: false,
                buildingCount: { colonies: 0, cities: 0 }
            };
        }
        const state = GalactopolyGameState.fromJSON(gameState);
        const ownerSlot = state.getPropertyOwner(propertyId);
        const ownerPlayer = ownerSlot !== null ? gameState.players.find(p => p.slotIndex === ownerSlot) || null : null;
        const isMortgaged = state.isPropertyMortgaged(propertyId);
        const buildingCount = state.getBuildingCount(propertyId);

        return {
            ownerSlot,
            ownerPlayer,
            isMortgaged,
            buildingCount
        };
    });

    const isPlayerOwner = $derived(ownership.ownerSlot === playerSlotIndex);
    const isPlayerTurn = $derived(gameState?.currentPlayerSlot === playerSlotIndex);
    const canTakeActions = $derived(isPlayerOwner && isPlayerTurn);

    // Property costs
    const costs = $derived.by(() => {
        const mortgageValue = property ? (property.mortgageValue ?? 0) : 0;
        const unmortgageCost = Math.floor(mortgageValue * 1.1);
        const colonyCost = propertyType.isRegularProperty ? ((property as unknown as { houseCost: number })?.houseCost || 0) : 0;
        const cityCost = propertyType.isRegularProperty ? ((property as unknown as { hotelCost: number })?.hotelCost || 0) : 0;

        return {
            mortgageValue,
            unmortgageCost,
            colonyCost,
            cityCost
        };
    });

    // Tax/rent values (vocabulary: use "tax" in UI even though code calls it rent)
    const taxInfo = $derived.by(() => usePropertyTaxInfo(
        property ?? null,
        propertyId ?? undefined,
        propertyType,
        gameState,
        ownership.ownerSlot ?? null
    ));

    // Action permissions
    const permissions = $derived.by(() => usePropertyPermissions(
        canTakeActions,
        property ?? null,
        propertyType,
        gameState,
        playerSlotIndex,
        ownership,
        costs
    ));

    // Count owned properties (non-mortgaged) for the owner
    const ownedCounts = $derived.by(() => useOwnedPropertyCounts(
        gameState,
        ownership.ownerSlot ?? null,
        propertyType
    ));

    // Determine which tax row should be highlighted based on current building state
    const highlightedTaxRow = $derived.by(() => {
        if (propertyType.isSpaceport) {
            // For spaceports, highlight the row corresponding to owned count (1-indexed)
            return ownedCounts.ownedSpaceportCount > 0 ? `spaceport-${ownedCounts.ownedSpaceportCount}` : null;
        } else if (propertyType.isUtility) {
            // For utilities, highlight the row corresponding to owned count
            return ownedCounts.ownedUtilityCount > 0 ? `utility-${ownedCounts.ownedUtilityCount}` : null;
        } else if (propertyType.isRegularProperty) {
            const { colonies, cities } = ownership.buildingCount;
            if (cities > 0) {
                return 'city';
            } else if (colonies > 0) {
                return `colony-${colonies}`;
            } else {
                return 'base';
            }
        }
        return null;
    });

    // Generic handler creator to reduce repetition
    const handleMortgage = $derived.by(() => createPropertyHandler(propertyId, onMortgage));
    const handleUnmortgage = $derived.by(() => createPropertyHandler(propertyId, onUnmortgage));
    const handleBuildColony = $derived.by(() => createPropertyHandler(propertyId, onBuildColony));
    const handleBuildCity = $derived.by(() => createPropertyHandler(propertyId, onBuildCity));
    const handleSellBuilding = $derived.by(() => createPropertyHandler(propertyId, onSellBuilding));
    const handleSellProperty = $derived.by(() => createPropertyHandler(propertyId, onSellProperty));
</script>

<svelte:window onmousemove={handleMouseMove} onmouseup={handleMouseUp} />

<Modal
    {isOpen}
    title={property?.name || 'Property Details'}
    onclose={onclose}
    width="440px"
    customClass="property-dialog-modal"
>
    <div class="property-dialog">
        <PropertyDialogHero
            {propertyId}
            propertyColor={propertyType.propertyColor}
            ownerPlayer={ownership.ownerPlayer}
            baseTax={taxInfo.baseTax}
            isUtility={propertyType.isUtility}
            isRegularProperty={propertyType.isRegularProperty}
            buildingCount={ownership.buildingCount}
            isMortgaged={ownership.isMortgaged}
            {canTakeActions}
            mortgageValue={costs.mortgageValue}
            unmortgageCost={costs.unmortgageCost}
            canBuildColony={permissions.canBuildColony}
            canBuildCity={permissions.canBuildCity}
            canSellBuilding={permissions.canSellBuilding}
            canSellProperty={permissions.canSellProperty}
            canMortgage={permissions.canMortgage}
            canUnmortgage={permissions.canUnmortgage}
            colonyCost={costs.colonyCost}
            cityCost={costs.cityCost}
            onBuildColony={handleBuildColony}
            onBuildCity={handleBuildCity}
            onSellBuilding={handleSellBuilding}
            onMortgage={handleMortgage}
            onUnmortgage={handleUnmortgage}
            onSellProperty={handleSellProperty}
        />

        <div class="sections">
            {#if propertyType.isRegularProperty}
                <RegularPropertyTaxSchedule
                    baseTax={taxInfo.baseTax}
                    taxWithColonies={taxInfo.taxWithColonies}
                    taxWithCity={taxInfo.taxWithCity}
                    colonyCost={costs.colonyCost}
                    cityCost={costs.cityCost}
                    {highlightedTaxRow}
                />
            {:else if propertyType.isSpaceport}
                <SpaceportTaxSchedule
                    spaceportTaxSchedule={taxInfo.spaceportTaxSchedule}
                    {highlightedTaxRow}
                />
            {:else if propertyType.isUtility}
                <UtilityTaxSchedule {highlightedTaxRow} />
            {/if}
        </div>
    </div>

</Modal>

<style>
    /* Position modal at bottom right of screen to avoid covering player credits */
    :global(.modal-backdrop:has(.property-dialog-modal)) {
        align-items: flex-end !important;
        justify-content: flex-end !important;
        padding-bottom: 1rem !important;
        padding-right: 1rem !important;
        overflow: visible !important;
    }

    :global(.modal-backdrop:has(.property-dialog-modal) .modal-wrapper) {
        height: auto !important;
        width: min(440px, calc(100vw - 2rem)) !important;
        max-width: min(440px, calc(100vw - 2rem)) !important;
        margin-bottom: 0 !important;
        margin-right: 0 !important;
        overflow: visible !important;
        box-sizing: border-box !important;
        position: relative !important;
        pointer-events: auto !important;
        transform: translate(var(--drag-x, 0px), var(--drag-y, 0px)) !important;
    }

    /* Compact modal header - title and close button on same line, X on right */
    :global(.property-dialog-modal .modal-header-section) {
        padding: 4px 12px !important;
        display: flex !important;
        flex-direction: row !important;
        align-items: center !important;
        justify-content: space-between !important;
        gap: 8px !important;
        cursor: move !important;
        user-select: none !important;
    }

    :global(.property-dialog-modal .modal-header-section .section-header) {
        margin-bottom: 0 !important;
        min-height: auto !important;
        display: flex !important;
        align-items: center !important;
        gap: 8px !important;
        flex: 0 0 auto !important;
    }
    :global(.property-dialog-modal .modal-header-section .section-title) {
        font-size: 1rem !important;
        line-height: 1.2 !important;
        margin: 0 !important;
    }
    :global(.property-dialog-modal .modal-header-section .section-content) {
        display: none !important;
    }
    :global(.property-dialog-modal .modal-header-section .section-actions) {
        margin-top: 0 !important;
        margin-left: auto !important;
        display: flex !important;
        align-items: center !important;
        gap: 0 !important;
        flex: 0 0 auto !important;
    }

    .property-dialog {
        padding: 10px 0 0;
        display: flex;
        flex-direction: column;
        gap: 10px;
    }

    .sections {
        display: flex;
        flex-direction: column;
        gap: 10px;
    }
</style>
