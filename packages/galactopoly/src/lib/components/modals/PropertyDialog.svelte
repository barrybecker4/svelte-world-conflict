<script lang="ts">
    import { Modal } from 'shared-ui';
    import { Button } from 'shared-ui';
    import { IconButton } from 'shared-ui';
    import { formatCredits } from '$lib/formatUtils';
    import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
    import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '$lib/game/constants/boardLayout';
    import { RentCalculator } from '$lib/game/mechanics/RentCalculator';
    import { getPropertyByAnyType } from '$lib/game/mechanics/propertyUtils';
    import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
    import PropertyIcon from '$lib/components/property/PropertyIcon.svelte';
    import TokenIcon from '../board/TokenIcon.svelte';
    import ColonyIcon from '../board/icons/ColonyIcon.svelte';
    import CityIcon from '../board/icons/CityIcon.svelte';
    import TrashIcon from '../board/icons/TrashIcon.svg?raw';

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

    // Drag state
    let dragPosition = $state({ x: 0, y: 0 });
    let isDragging = $state(false);
    let dragStart = $state({ x: 0, y: 0 });

    function handleMouseDown(event: MouseEvent) {
        isDragging = true;
        dragStart.x = event.clientX - dragPosition.x;
        dragStart.y = event.clientY - dragPosition.y;
        event.preventDefault();
    }

    function handleMouseMove(event: MouseEvent) {
        if (!isDragging) return;
        dragPosition.x = event.clientX - dragStart.x;
        dragPosition.y = event.clientY - dragStart.y;
    }

    function handleMouseUp() {
        isDragging = false;
    }

    // Reset position when modal closes
    $effect(() => {
        if (!isOpen) {
            dragPosition.x = 0;
            dragPosition.y = 0;
        }
    });

    // Action to make element draggable
    function makeDraggable(node: HTMLElement) {
        function onMouseDown(event: MouseEvent) {
            isDragging = true;
            dragStart.x = event.clientX - dragPosition.x;
            dragStart.y = event.clientY - dragPosition.y;
            event.preventDefault();
        }

        node.addEventListener('mousedown', onMouseDown);
        node.style.cursor = 'move';

        return {
            destroy() {
                node.removeEventListener('mousedown', onMouseDown);
            }
        };
    }

    // Attach drag handlers when modal opens (with delay to ensure DOM is ready)
    let headerCleanup: (() => void) | null = null;
    
    $effect(() => {
        if (!isOpen) {
            if (headerCleanup) {
                headerCleanup();
                headerCleanup = null;
            }
            return;
        }

        // Use a small delay to ensure the modal is in the DOM
        const timeoutId = setTimeout(() => {
            const header = document.querySelector('.property-dialog-modal .modal-header-section') as HTMLElement;
            
            if (header) {
                const onMouseDown = (event: MouseEvent) => {
                    // Don't drag if clicking the close button
                    const target = event.target as HTMLElement;
                    if (target.closest('button')) {
                        return;
                    }
                    isDragging = true;
                    dragStart.x = event.clientX - dragPosition.x;
                    dragStart.y = event.clientY - dragPosition.y;
                    event.preventDefault();
                    event.stopPropagation();
                };
                header.addEventListener('mousedown', onMouseDown, true);
                header.style.cursor = 'move';
                header.style.pointerEvents = 'auto';

                headerCleanup = () => {
                    header.removeEventListener('mousedown', onMouseDown, true);
                };
            }
        }, 10);

        return () => {
            clearTimeout(timeoutId);
            if (headerCleanup) {
                headerCleanup();
                headerCleanup = null;
            }
        };
    });

    // Update transform when drag position changes
    $effect(() => {
        if (!isOpen) return;

        // Access dragPosition and isDragging to make this reactive
        const x = dragPosition.x;
        const y = dragPosition.y;
        const dragging = isDragging;

        // Find the modal wrapper via the dialog's panel element (more robust than :has() selectors in JS)
        const panel = document.querySelector('.property-dialog-modal') as HTMLElement | null;
        const wrapper = panel?.closest('.modal-wrapper') as HTMLElement | null;

        if (wrapper) {
            // Use CSS custom properties since CSS has !important on transform
            wrapper.style.setProperty('--drag-x', `${x}px`);
            wrapper.style.setProperty('--drag-y', `${y}px`);

            // Avoid "laggy" feel while dragging
            wrapper.style.transition = dragging ? 'none' : '';
        }
    });

    // Extract inner content from SVG string (remove outer <svg> tag and white background, replace black with currentColor)
    function extractSvgContent(svgString: string): string {
        const match = svgString.match(/<svg[^>]*>(.*?)<\/svg>/s);
        if (!match) return svgString;
        // Remove the white background rect and replace black fills/strokes with currentColor
        return match[1]
            .replace(/<rect[^>]*fill="#fff"[^>]*\/>/g, '')
            .replace(/fill="#000"/g, 'fill="currentColor"')
            .replace(/stroke="#000"/g, 'stroke="currentColor"');
    }

    const trashIconContent = $derived(extractSvgContent(TrashIcon));

    const property = $derived(propertyId ? getPropertyByAnyType(propertyId) : null);
    const isSpaceport = $derived(propertyId ? SPACEPORT_PROPERTIES.some(sp => sp.id === propertyId) : false);
    const isUtility = $derived(propertyId ? UTILITY_PROPERTIES.some(u => u.id === propertyId) : false);
    const propertyColor = $derived.by(() => {
        if (isSpaceport) return 'spaceport';
        if (isUtility) return 'utility';
        // regular property
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (property as any)?.color || 'light-blue';
    });

    // Get property owner
    const ownerSlot = $derived.by(() => {
        if (!gameState || !propertyId) return null;
        const state = GalactopolyGameState.fromJSON(gameState);
        return state.getPropertyOwner(propertyId);
    });

    const ownerPlayer = $derived.by(() => {
        if (ownerSlot === null || !gameState) return null;
        return gameState.players.find(p => p.slotIndex === ownerSlot) || null;
    });

    const isMortgaged = $derived.by(() => {
        if (!gameState || !propertyId) return false;
        const state = GalactopolyGameState.fromJSON(gameState);
        return state.isPropertyMortgaged(propertyId);
    });

    const buildingCount = $derived.by(() => {
        if (!gameState || !propertyId) return { colonies: 0, cities: 0 };
        const state = GalactopolyGameState.fromJSON(gameState);
        return state.getBuildingCount(propertyId);
    });

    const isPlayerOwner = $derived(ownerSlot === playerSlotIndex);
    const isPlayerTurn = $derived(gameState?.currentPlayerSlot === playerSlotIndex);
    const canTakeActions = $derived(isPlayerOwner && isPlayerTurn);

    const mortgageValue = $derived.by(() => (property ? (property.mortgageValue ?? 0) : 0));
    const unmortgageCost = $derived.by(() => Math.floor(mortgageValue * 1.1));

    const isRegularProperty = $derived.by(() => !!property && !isSpaceport && !isUtility);

    // Tax values (vocabulary: use "tax" in UI even though code calls it rent)
    const baseTax = $derived.by(() => {
        if (!property || !gameState || !propertyId || ownerSlot === null) return 0;
        const state = GalactopolyGameState.fromJSON(gameState);
        if (isSpaceport) {
            const sp = SPACEPORT_PROPERTIES.find(x => x.id === propertyId);
            return sp?.rent?.[0] ?? 0;
        }
        if (isUtility) {
            // Utilities are dice-roll based; show baseline as 4x7 for display
            return 7 * 4;
        }
        // regular property
        const regularProperty = property as unknown as { color: string; baseRent: number };
        if (!regularProperty.color) return 0;
        // ownerSlot is guaranteed to be non-null here due to early return above
        const hasMonopoly = RentCalculator.hasColorMonopoly(state, regularProperty.color, ownerSlot as number);
        return hasMonopoly ? regularProperty.baseRent * 2 : regularProperty.baseRent;
    });

    const taxWithColonies = $derived.by(() => {
        if (!isRegularProperty) return [];
        const p = property as unknown as { rentWithColony: number[] };
        return p.rentWithColony || [];
    });

    const taxWithCity = $derived.by(() => {
        if (!isRegularProperty) return 0;
        const p = property as unknown as { rentWithCity: number };
        return p.rentWithCity || 0;
    });

    const colonyCost = $derived.by(() => {
        if (!isRegularProperty) return 0;
        const p = property as unknown as { houseCost: number };
        return p.houseCost || 0;
    });

    const cityCost = $derived.by(() => {
        if (!isRegularProperty) return 0;
        const p = property as unknown as { hotelCost: number };
        return p.hotelCost || 0;
    });

    const spaceportTaxSchedule = $derived.by(() => {
        if (!propertyId) return [];
        const sp = SPACEPORT_PROPERTIES.find(x => x.id === propertyId);
        return sp?.rent || [];
    });

    // Check if can build
    const canBuildColony = $derived.by(() => {
        if (!canTakeActions || !property || !isRegularProperty) return false;
        const state = GalactopolyGameState.fromJSON(gameState!);
        const { colonies, cities } = buildingCount;
        if (cities > 0 || colonies >= 4) return false;
        const p = property as unknown as { color: string };
        const hasMonopoly = RentCalculator.hasColorMonopoly(state, p.color, playerSlotIndex);
        if (!hasMonopoly) return false;
        const credits = state.getPlayerCredits(playerSlotIndex);
        return credits >= colonyCost;
    });

    const canBuildCity = $derived.by(() => {
        if (!canTakeActions || !property || !isRegularProperty) return false;
        const state = GalactopolyGameState.fromJSON(gameState!);
        const { colonies, cities } = buildingCount;
        if (cities > 0 || colonies < 4) return false;
        const credits = state.getPlayerCredits(playerSlotIndex);
        return credits >= cityCost;
    });

    const canSellBuilding = $derived(buildingCount.colonies > 0 || buildingCount.cities > 0);
    const canSellProperty = $derived(buildingCount.colonies === 0 && buildingCount.cities === 0 && !isMortgaged);

    const canMortgage = $derived.by(() => {
        if (!canTakeActions || isMortgaged) return false;
        return buildingCount.colonies === 0 && buildingCount.cities === 0;
    });

    const canUnmortgage = $derived.by(() => {
        if (!canTakeActions || !isMortgaged) return false;
        if (!property) return false;
        const state = GalactopolyGameState.fromJSON(gameState!);
        const credits = state.getPlayerCredits(playerSlotIndex);
        return credits >= unmortgageCost;
    });

    // Count owned spaceports (non-mortgaged) for the owner
    const ownedSpaceportCount = $derived.by(() => {
        if (!gameState || !isSpaceport || ownerSlot === null) return 0;
        const state = GalactopolyGameState.fromJSON(gameState);
        return SPACEPORT_PROPERTIES.filter(prop => {
            const owner = state.getPropertyOwner(prop.id);
            return owner === ownerSlot && !state.isPropertyMortgaged(prop.id);
        }).length;
    });

    // Count owned utilities (non-mortgaged) for the owner
    const ownedUtilityCount = $derived.by(() => {
        if (!gameState || !isUtility || ownerSlot === null) return 0;
        const state = GalactopolyGameState.fromJSON(gameState);
        return UTILITY_PROPERTIES.filter(prop => {
            const owner = state.getPropertyOwner(prop.id);
            return owner === ownerSlot && !state.isPropertyMortgaged(prop.id);
        }).length;
    });

    // Determine which tax row should be highlighted based on current building state
    const highlightedTaxRow = $derived.by(() => {
        if (isSpaceport) {
            // For spaceports, highlight the row corresponding to owned count (1-indexed)
            return ownedSpaceportCount > 0 ? `spaceport-${ownedSpaceportCount}` : null;
        } else if (isUtility) {
            // For utilities, highlight the row corresponding to owned count
            return ownedUtilityCount > 0 ? `utility-${ownedUtilityCount}` : null;
        } else if (isRegularProperty) {
            const { colonies, cities } = buildingCount;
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

    async function handleMortgage() {
        if (!propertyId || !onMortgage) return;
        await onMortgage(propertyId);
    }

    async function handleUnmortgage() {
        if (!propertyId || !onUnmortgage) return;
        await onUnmortgage(propertyId);
    }

    async function handleBuildColony() {
        if (!propertyId || !onBuildColony) return;
        await onBuildColony(propertyId);
    }

    async function handleBuildCity() {
        if (!propertyId || !onBuildCity) return;
        await onBuildCity(propertyId);
    }

    async function handleSellBuilding() {
        if (!propertyId || !onSellBuilding) return;
        await onSellBuilding(propertyId);
    }

    async function handleSellProperty() {
        if (!propertyId || !onSellProperty) return;
        await onSellProperty(propertyId);
    }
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
        <div
            class="hero"
            class:hero-brown={propertyColor === 'brown'}
            class:hero-light-blue={propertyColor === 'light-blue'}
            class:hero-purple={propertyColor === 'purple'}
            class:hero-orange={propertyColor === 'orange'}
            class:hero-red={propertyColor === 'red'}
            class:hero-yellow={propertyColor === 'yellow'}
            class:hero-green={propertyColor === 'green' || propertyColor === 'spaceport'}
            class:hero-blue={propertyColor === 'blue'}
            class:hero-utility={propertyColor === 'utility'}
        >
            <div class="hero-left">
                {#if propertyId}
                    <div class="icon-tile" title="Property">
                        <PropertyIcon {propertyId} />
                    </div>
                {/if}
                <div class="hero-meta">
                    <div class="meta-row">
                        <span class="meta-label">
                            <span class="mini-icon" aria-hidden="true">
                                <svg viewBox="0 0 24 24" fill="none">
                                    <path d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Z" stroke="currentColor" stroke-width="2" />
                                    <path d="M4 20a8 8 0 0 1 16 0" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
                                </svg>
                            </span>
                            Owner
                        </span>
                        {#if ownerPlayer}
                            <span class="meta-value owner-pill">
                                <TokenIcon token={ownerPlayer.token} slotIndex={ownerPlayer.slotIndex} size="1em" />
                                {ownerPlayer.name}
                            </span>
                        {:else}
                            <span class="meta-value muted">Unowned</span>
                        {/if}
                    </div>

                    {#if !isUtility}
                        <div class="meta-row">
                            <span class="meta-label">
                                <span class="mini-icon" aria-hidden="true">
                                    <svg viewBox="0 0 24 24" fill="none">
                                        <path d="M12 3v18" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
                                        <path d="M17 7H9.5a3.5 3.5 0 0 0 0 7H14a3.5 3.5 0 0 1 0 7H6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
                                    </svg>
                                </span>
                                BaseTax
                            </span>
                            <span class="meta-value">{formatCredits(baseTax)}</span>
                        </div>
                    {/if}

                    {#if isRegularProperty}
                        <div class="meta-row">
                            <span class="meta-label">
                                <span class="mini-icon" aria-hidden="true">
                                    <svg viewBox="0 0 24 24" fill="none">
                                        <path d="M3 10l9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H10v7H4a1 1 0 0 1-1-1V10Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
                                    </svg>
                                </span>
                                Buildings
                            </span>
                            <div class="meta-value-with-actions">
                                {#if buildingCount.cities > 0}
                                    <span class="meta-value">1 City</span>
                                {:else}
                                    <span class="meta-value">{buildingCount.colonies}/4 Colonies</span>
                                {/if}
                                {#if canTakeActions && !isMortgaged}
                                    <div class="action-buttons">
                                        {#if buildingCount.cities === 0 && buildingCount.colonies < 4}
                                            <IconButton
                                                variant="primary"
                                                size="sm"
                                                onclick={handleBuildColony}
                                                disabled={!canBuildColony}
                                                title={!canBuildColony ? 'Cannot build colony (need monopoly and credits)' : `Build Colony (${formatCredits(colonyCost)})`}
                                            >
                                                ↑
                                            </IconButton>
                                        {:else if buildingCount.colonies >= 4 && buildingCount.cities === 0}
                                            <IconButton
                                                variant="primary"
                                                size="sm"
                                                onclick={handleBuildCity}
                                                disabled={!canBuildCity}
                                                title={!canBuildCity ? 'Cannot build city (need credits)' : `Build City (${formatCredits(cityCost)})`}
                                            >
                                                ↑
                                            </IconButton>
                                        {:else if buildingCount.cities > 0}
                                            <IconButton
                                                variant="primary"
                                                size="sm"
                                                disabled={true}
                                                title="Cannot build more buildings"
                                            >
                                                ↑
                                            </IconButton>
                                        {/if}
                                        <IconButton
                                            variant="default"
                                            size="sm"
                                            onclick={handleSellBuilding}
                                            disabled={!canSellBuilding}
                                            title={!canSellBuilding ? 'No buildings to sell' : 'Sell one building for half price'}
                                        >
                                            ↓
                                        </IconButton>
                                    </div>
                                {/if}
                            </div>
                        </div>
                    {/if}

                    <div class="meta-row">
                        <span class="meta-label">
                            <span class="mini-icon" aria-hidden="true">
                                <svg viewBox="0 0 24 24" fill="none">
                                    <path d="M3 10h18" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
                                    <path d="M5 10V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
                                    <path d="M7 10v8a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-8" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
                                </svg>
                            </span>
                            Mortgage
                        </span>
                        <div class="meta-value-with-actions">
                            {#if isMortgaged}
                                <span class="meta-value danger">Mortgaged</span>
                            {:else}
                                <span class="meta-value">{formatCredits(mortgageValue)}</span>
                            {/if}
                            {#if canTakeActions}
                                <div class="action-buttons">
                                    {#if isMortgaged}
                                        <IconButton
                                            variant="primary"
                                            size="sm"
                                            onclick={handleUnmortgage}
                                            disabled={!canUnmortgage}
                                            title={!canUnmortgage ? `Insufficient credits to unmortgage (need ${formatCredits(unmortgageCost)})` : `Unmortgage (${formatCredits(unmortgageCost)})`}
                                        >
                                            $
                                        </IconButton>
                                    {:else}
                                        <IconButton
                                            variant="default"
                                            size="sm"
                                            onclick={handleMortgage}
                                            disabled={!canMortgage}
                                            title={!canMortgage ? 'Cannot mortgage property with buildings' : `Mortgage for ${formatCredits(mortgageValue)}`}
                                        >
                                            $
                                        </IconButton>
                                        {#if canSellProperty}
                                            <IconButton
                                                variant="default"
                                                size="sm"
                                                onclick={handleSellProperty}
                                                title="Sell property back to bank for original price"
                                            >
                                                <svg viewBox="20 20 60 60" width="1em" height="1em" fill="none" xmlns="http://www.w3.org/2000/svg" style="display: block;">
                                                    {@html trashIconContent}
                                                </svg>
                                            </IconButton>
                                        {/if}
                                    {/if}
                                </div>
                            {/if}
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div class="sections">
            {#if isRegularProperty}
                <div class="section">
                    <div class="section-title">
                        <span class="mini-icon" aria-hidden="true">
                            <svg viewBox="0 0 24 24" fill="none">
                                <path d="M4 7h16M4 12h16M4 17h10" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
                            </svg>
                        </span>
                        TaxSchedule
                    </div>

                    <div class="kv">
                        <div class="kv-row" class:highlighted={highlightedTaxRow === 'base'}>
                            <span class="k">Base</span>
                            <span class="v">{formatCredits(baseTax)}</span>
                        </div>
                        {#each taxWithColonies as tax, index}
                            <div class="kv-row" class:highlighted={highlightedTaxRow === `colony-${index + 1}`}>
                                <span class="k">{index + 1} {index + 1 === 1 ? 'Colony' : 'Colonies'}</span>
                                <span class="v">{formatCredits(tax)}</span>
                            </div>
                        {/each}
                        <div class="kv-row" class:highlighted={highlightedTaxRow === 'city'}>
                            <span class="k">City</span>
                            <span class="v">{formatCredits(taxWithCity)}</span>
                        </div>
                    </div>
                </div>

                <div class="section">
                    <div class="section-title">
                        <span class="mini-icon" aria-hidden="true">
                            <svg viewBox="0 0 24 24" fill="none">
                                <path d="M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3 3-7Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
                            </svg>
                        </span>
                        UpgradeCosts
                    </div>
                    <div class="kv">
                        <div class="kv-row">
                            <span class="k">
                                <ColonyIcon size="1em" />
                                Colony
                            </span>
                            <span class="v">{formatCredits(colonyCost)}</span>
                        </div>
                        <div class="kv-row">
                            <span class="k">
                                <CityIcon size="1em" />
                                City
                            </span>
                            <span class="v">{formatCredits(cityCost)}</span>
                        </div>
                    </div>
                </div>
            {:else if isSpaceport}
                <div class="section">
                    <div class="section-title">
                        <span class="mini-icon" aria-hidden="true">
                            <svg viewBox="0 0 24 24" fill="none">
                                <path d="M12 2l3 9-3 3-3-3 3-9Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
                                <path d="M7 14l-3 8 8-3 8 3-3-8" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
                            </svg>
                        </span>
                        Spaceport Tax
                    </div>
                    <div class="kv">
                        {#each spaceportTaxSchedule as tax, index}
                            <div class="kv-row" class:highlighted={highlightedTaxRow === `spaceport-${index + 1}`}>
                                <span class="k">{index + 1} Spaceports</span>
                                <span class="v">{formatCredits(tax)}</span>
                            </div>
                        {/each}
                    </div>
                    <div class="hint">Tax increases with the number of spaceports owned (non-mortgaged).</div>
                </div>
            {:else if isUtility}
                <div class="section">
                    <div class="section-title">
                        <span class="mini-icon" aria-hidden="true">
                            <svg viewBox="0 0 24 24" fill="none">
                                <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
                            </svg>
                        </span>
                        UtilityTax
                    </div>
                    <div class="kv">
                        <div class="kv-row" class:highlighted={highlightedTaxRow === 'utility-1'}>
                            <span class="k">1 Utility</span>
                            <span class="v">4× Dice</span>
                        </div>
                        <div class="kv-row" class:highlighted={highlightedTaxRow === 'utility-2'}>
                            <span class="k">2 Utilities</span>
                            <span class="v">10× Dice</span>
                        </div>
                    </div>
                    <div class="hint">
                        Utility tax is based on the dice roll and owned utilities (non-mortgaged).
                        For example, if you have one utility and someone lands on it after having rolled a 7, then they pay you $28.
                    </div>
                </div>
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

    .hero {
        border-radius: 12px;
        padding: 10px;
        border: 1px solid rgba(255, 255, 255, 0.10);
        background:
            radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%),
            linear-gradient(135deg, rgba(59, 130, 246, 0.22), rgba(15, 23, 42, 0.0));
    }

    .hero-left {
        display: grid;
        grid-template-columns: 72px 1fr;
        gap: 10px;
        align-items: start;
    }

    .icon-tile {
        width: 72px;
        height: 72px;
        border-radius: 14px;
        display: grid;
        place-items: center;
        border: 1px solid rgba(255, 255, 255, 0.12);
        background: rgba(0, 0, 0, 0.22);
        box-shadow: 0 8px 20px rgba(0, 0, 0, 0.25);
    }

    .hero-meta {
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-width: 0;
    }

    .meta-row {
        display: grid;
        grid-template-columns: 92px 1fr;
        gap: 8px;
        align-items: center;
        min-width: 0;
    }

    .meta-label {
        display: inline-flex;
        gap: 6px;
        align-items: center;
        font-size: 0.78rem;
        letter-spacing: 0.02em;
        color: rgba(203, 213, 225, 0.95);
        text-transform: uppercase;
        white-space: nowrap;
    }

    .meta-value {
        font-size: 0.95rem;
        color: #f8fafc;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .meta-value-with-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        flex: 1;
    }

    .action-buttons {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-left: auto;
        flex-shrink: 0;
    }

    .muted {
        color: rgba(148, 163, 184, 0.95);
    }

    .danger {
        color: #f87171;
        font-weight: 700;
    }

    .owner-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 2px 8px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.06);
        border: 1px solid rgba(255, 255, 255, 0.10);
        max-width: 100%;
    }

    .mini-icon {
        width: 14px;
        height: 14px;
        display: inline-flex;
        color: rgba(226, 232, 240, 0.9);
    }
    .mini-icon :global(svg) {
        width: 14px;
        height: 14px;
    }

    .sections {
        display: flex;
        flex-direction: column;
        gap: 10px;
    }

    .section {
        border-radius: 12px;
        padding: 10px;
        border: 1px solid rgba(255, 255, 255, 0.10);
        background: rgba(0, 0, 0, 0.16);
    }

    .section-title {
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 700;
        font-size: 0.9rem;
        color: #f8fafc;
        margin-bottom: 8px;
        letter-spacing: 0.01em;
    }

    .kv {
        display: flex;
        flex-direction: column;
        gap: 6px;
    }

    .kv-row {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 10px;
        padding: 4px 0;
        border-bottom: 1px dashed rgba(255, 255, 255, 0.10);
    }
    .kv-row:last-child {
        border-bottom: none;
    }
    .kv-row.highlighted {
        background: rgba(59, 130, 246, 0.15);
        border-radius: 6px;
        padding: 6px 8px;
        margin: 0 -8px;
        border-bottom: 1px solid rgba(59, 130, 246, 0.3);
    }
    .kv-row.highlighted .k,
    .kv-row.highlighted .v {
        color: #93c5fd;
        font-weight: 700;
    }

    .k {
        color: rgba(203, 213, 225, 0.95);
        font-size: 0.9rem;
        display: inline-flex;
        align-items: center;
        gap: 6px;
    }
    .v {
        color: #f8fafc;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
    }

    .hint {
        margin-top: 8px;
        font-size: 0.82rem;
        color: rgba(148, 163, 184, 0.98);
        line-height: 1.25;
    }

    /* Color accents */
    .hero-brown { background: radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%), linear-gradient(135deg, rgba(139, 69, 19, 0.30), rgba(15, 23, 42, 0.0)); }
    .hero-light-blue { background: radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%), linear-gradient(135deg, rgba(135, 206, 235, 0.28), rgba(15, 23, 42, 0.0)); }
    .hero-purple { background: radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%), linear-gradient(135deg, rgba(147, 112, 219, 0.28), rgba(15, 23, 42, 0.0)); }
    .hero-orange { background: radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%), linear-gradient(135deg, rgba(255, 140, 0, 0.28), rgba(15, 23, 42, 0.0)); }
    .hero-red { background: radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%), linear-gradient(135deg, rgba(220, 20, 60, 0.26), rgba(15, 23, 42, 0.0)); }
    .hero-yellow { background: radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%), linear-gradient(135deg, rgba(255, 215, 0, 0.22), rgba(15, 23, 42, 0.0)); }
    .hero-green { background: radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%), linear-gradient(135deg, rgba(34, 197, 94, 0.22), rgba(15, 23, 42, 0.0)); }
    .hero-blue { background: radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%), linear-gradient(135deg, rgba(65, 105, 225, 0.26), rgba(15, 23, 42, 0.0)); }
    .hero-utility { background: radial-gradient(120px 120px at 15% 20%, rgba(255, 255, 255, 0.08) 0%, transparent 60%), linear-gradient(135deg, rgba(251, 191, 36, 0.22), rgba(15, 23, 42, 0.0)); }
</style>

