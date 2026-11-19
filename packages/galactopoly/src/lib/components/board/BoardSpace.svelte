<script lang="ts">
    import type { BoardSpace, Player, GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';
    import PlayerTokens from './PlayerTokens.svelte';
    import PlayerBadge from './PlayerBadge.svelte';
    import PropertyBanner from './PropertyBanner.svelte';
    import SpaceIcons from './SpaceIcons.svelte';
    import PrisonPlayers from './PrisonPlayers.svelte';
    import { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
    import { isPropertyMortgaged } from '#lib/game/mechanics/MortgageManager.js';
    import { isPropertyInCompletedSet } from '#lib/game/mechanics/propertyUtils.js';
    import { getLotteryLandingPayout } from '#lib/game/utils/landingProcessing.js';
    import { formatCredits } from '#lib/utils/formatUtils.js';
    import { getPropertyHoverTransformOrigin } from '#lib/utils/boardLayoutUtils.js';

    interface Props {
        space: BoardSpace;
        players: Player[];
        gameState?: GalactopolyGameStateData | null;
        playerPositions: Record<number, number>;
        isCorner: (position: number) => boolean;
        isAnimating: (slotIndex: number) => boolean;
        isDiagonalAnimation: (slotIndex: number) => boolean;
        isCurrentPlayer: (slotIndex: number) => boolean;
        getPropertyColor: (space: BoardSpace) => string | null;
        getPropertyPrice: (space: BoardSpace) => number | null;
        getSpaceTypeColor: (type: string) => string;
        getSpaceportBannerColor: () => string;
        getPlayerColorBySlot: (slotIndex: number) => string;
        isLastCorner?: boolean;
        onPropertyClick?: (propertyId: number) => void;
        hoveredPropertyId?: number | null;
        visibleEliminatedPlayers?: Set<number> | ReadonlySet<number>;
        playersInDiagonalOverlay?: ReadonlySet<number>;
    }

    let {
        space,
        players,
        gameState = null,
        playerPositions,
        isCorner,
        isAnimating,
        isDiagonalAnimation,
        isCurrentPlayer,
        getPropertyColor,
        getPropertyPrice,
        getSpaceTypeColor,
        getSpaceportBannerColor,
        getPlayerColorBySlot,
        isLastCorner = false,
        onPropertyClick,
        hoveredPropertyId = null,
        visibleEliminatedPlayers = new Set<number>(),
        playersInDiagonalOverlay
    }: Props = $props();

    // Ensure visibleEliminatedPlayers is always a Set
    const visibleEliminatedSet: Set<number> = $derived(
        visibleEliminatedPlayers instanceof Set ? new Set(visibleEliminatedPlayers) : new Set<number>()
    );

    function getPlayersAtPosition(position: number): Player[] {
        if (!gameState) {
            return players.filter(player => playerPositions[player.slotIndex] === position);
        }
        // Filter out eliminated and disconnected players - their pieces are removed from the board
        // EXCEPT eliminated in visibleEliminatedPlayers (until dialog is dismissed or next turn)
        const eliminatedPlayers = gameState.eliminatedPlayers || [];
        const disconnectedSlots = gameState.disconnectedPlayerSlots || [];
        return players.filter(
            player =>
                playerPositions[player.slotIndex] === position &&
                !disconnectedSlots.includes(player.slotIndex) &&
                (!eliminatedPlayers.includes(player.slotIndex) || visibleEliminatedSet.has(player.slotIndex))
        );
    }

    // Get property owner and mortgage status
    const propertyOwner = $derived.by(() => {
        if (!gameState || !space.id) return null;

        // Check if property is owned
        for (const [slotIndex, properties] of Object.entries(gameState.playerProperties)) {
            if (properties.includes(space.id)) {
                return parseInt(slotIndex);
            }
        }
        return null;
    });

    const isMortgaged = $derived(!!gameState && !!space.id && isPropertyMortgaged(gameState, space.id));

    const ownerPlayer = $derived.by(() => {
        const ownerSlot = propertyOwner;
        if (ownerSlot === null) return null;
        return players.find(p => p.slotIndex === ownerSlot) || null;
    });

    // Check if any player at this position is currently animating (landing)
    const hasAnimatingPiece = $derived.by(() => {
        const playersAtPosition = getPlayersAtPosition(space.position);
        return playersAtPosition.some(player => isAnimating(player.slotIndex));
    });

    // Check if the current player has landed on this space (not animating, but is current player)
    const hasCurrentPlayerLanded = $derived.by(() => {
        const playersAtPosition = getPlayersAtPosition(space.position);
        return playersAtPosition.some(player => isCurrentPlayer(player.slotIndex) && !isAnimating(player.slotIndex));
    });

    // Get building count for this property
    const buildingCount = $derived.by(() => {
        if (!gameState || !space.id || space.type !== 'property') return { colonies: 0, cities: 0 };
        const state = GalactopolyGameState.fromJSON(gameState);
        return state.getBuildingCount(space.id);
    });

    // Separate visiting players from prisoners at interstellar prison
    const isPrisonSpace = $derived(space.type === 'interstellar-prison' && space.position === 0);
    const playersAtPrison = $derived.by(() => {
        if (!isPrisonSpace) return [];
        return getPlayersAtPosition(0);
    });
    const prisoners = $derived.by(() => {
        if (!isPrisonSpace || !gameState) return [];
        return playersAtPrison.filter(p => gameState.playersInJail?.[p.slotIndex]);
    });
    const visitors = $derived.by(() => {
        if (!isPrisonSpace || !gameState) return [];
        return playersAtPrison.filter(p => !gameState.playersInJail?.[p.slotIndex]);
    });
    const hasPrisoners = $derived(prisoners.length > 0);

    // Check if property is in a completed set (for glow effect)
    const isInCompletedSet = $derived.by(() => {
        if (!gameState || !space.id) return false;
        return isPropertyInCompletedSet(gameState, space.id);
    });

    // Check if any player at this position has a diagonal animation
    const hasDiagonalAnimation = $derived.by(() => {
        const playersAtPosition = getPlayersAtPosition(space.position);
        return playersAtPosition.some(player => isDiagonalAnimation(player.slotIndex));
    });

    const playersToShow = $derived.by(() => {
        const atPosition = getPlayersAtPosition(space.position);
        if (!playersInDiagonalOverlay?.size) return atPosition;
        return atPosition.filter(p => !playersInDiagonalOverlay.has(p.slotIndex));
    });
    const prisonersToShow = $derived.by(() => {
        if (!playersInDiagonalOverlay?.size) return prisoners;
        return prisoners.filter(p => !playersInDiagonalOverlay.has(p.slotIndex));
    });
    const visitorsToShow = $derived.by(() => {
        if (!playersInDiagonalOverlay?.size) return visitors;
        return visitors.filter(p => !playersInDiagonalOverlay.has(p.slotIndex));
    });

    const lotteryPayout = $derived.by(() => {
        if (space.type !== 'lottery' || !gameState) return null;
        return getLotteryLandingPayout(gameState.settings, gameState.lotteryPool ?? 0);
    });

    const isPurchasable = $derived(space.type === 'property' || space.type === 'spaceport' || space.type === 'utility');

    const isExternallyHovered = $derived(
        hoveredPropertyId != null && space.id !== undefined && space.id === hoveredPropertyId
    );

    const bannerBaseColor = $derived.by(() => {
        if (space.type === 'property') return getPropertyColor(space);
        if (space.type === 'spaceport') return getSpaceportBannerColor();
        return null;
    });
</script>

<div
    class="board-space"
    data-space-position={space.position}
    class:corner={isCorner(space.position)}
    class:last-corner={isCorner(space.position) && isLastCorner}
    class:special={space.type !== 'property' && space.type !== 'spaceport'}
    class:spaceport={space.type === 'spaceport'}
    class:piece-landing={hasAnimatingPiece}
    class:current-player-landed={hasCurrentPlayerLanded}
    class:clickable={space.id !== undefined &&
        (space.type === 'property' || space.type === 'spaceport' || space.type === 'utility')}
    class:completed-set={isInCompletedSet}
    class:diagonal-animation-source={hasDiagonalAnimation}
    class:owned={!!ownerPlayer && isPurchasable}
    class:mortgaged-owned={!!ownerPlayer && isPurchasable && isMortgaged}
    class:utility-space={space.type === 'utility'}
    class:property-space={isPurchasable}
    class:externally-hovered={isExternallyHovered}
    style="--space-color: {getSpaceTypeColor(space.type)}; --property-color: {getPropertyColor(space) ||
        'transparent'}; --property-hover-origin: {getPropertyHoverTransformOrigin(space.position)}"
    onclick={() => {
        if (
            space.id !== undefined &&
            (space.type === 'property' || space.type === 'spaceport' || space.type === 'utility') &&
            onPropertyClick
        ) {
            onPropertyClick(space.id);
        }
    }}
    onkeydown={e => {
        if (
            (e.key === 'Enter' || e.key === ' ') &&
            space.id !== undefined &&
            (space.type === 'property' || space.type === 'spaceport' || space.type === 'utility') &&
            onPropertyClick
        ) {
            e.preventDefault();
            onPropertyClick(space.id);
        }
    }}
    role={space.id !== undefined &&
    (space.type === 'property' || space.type === 'spaceport' || space.type === 'utility')
        ? 'button'
        : undefined}
    {...space.id !== undefined && (space.type === 'property' || space.type === 'spaceport' || space.type === 'utility')
        ? { tabindex: 0 }
        : {}}
>
    {#if ownerPlayer && space.type === 'utility'}
        <div class="property-owner-icon" class:mortgaged={isMortgaged}>
            <PlayerBadge
                token={ownerPlayer.token}
                slotIndex={ownerPlayer.slotIndex}
                size="owner"
                title={ownerPlayer.name}
            />
        </div>
    {/if}
    <PropertyBanner
        spaceType={space.type}
        {bannerBaseColor}
        {buildingCount}
        isOwned={!!ownerPlayer}
        {isMortgaged}
        ownerToken={ownerPlayer?.token ?? null}
        ownerSlotIndex={ownerPlayer?.slotIndex ?? null}
        ownerName={ownerPlayer?.name ?? null}
    />
    <SpaceIcons {space} {isPrisonSpace} />
    <div class="space-content">
        <div class="space-name">{space.name}</div>
        {#if isPurchasable && getPropertyPrice(space)}
            <div class="space-price">${getPropertyPrice(space)}</div>
        {/if}
        {#if lotteryPayout !== null}
            <div class="space-price">{formatCredits(lotteryPayout)}</div>
        {/if}
    </div>
    {#if isPrisonSpace}
        <PrisonPlayers
            prisoners={prisonersToShow}
            visitors={visitorsToShow}
            {isAnimating}
            {isDiagonalAnimation}
            {isCurrentPlayer}
            {getPlayerColorBySlot}
        />
    {:else}
        <PlayerTokens
            players={playersToShow}
            {isAnimating}
            {isDiagonalAnimation}
            {isCurrentPlayer}
            {getPlayerColorBySlot}
        />
    {/if}
</div>

<style>
    .board-space {
        background-color: #f1f5f9;
        border: 1px solid #cbd5e1;
        padding: 0;
        display: flex;
        flex-direction: column;
        position: relative;
        font-size: 1em;
        border-radius: 0.25rem;
        overflow: visible; /* Changed from hidden to visible for diagonal animations */
        box-sizing: border-box;
        aspect-ratio: 1 / 1;
        transition: transform 0.3s ease-out;
    }

    /* Allow overflow for diagonal animations */
    .board-space.diagonal-animation-source {
        overflow: visible !important;
        z-index: 300 !important;
    }

    /* Also need to allow overflow on parent containers during diagonal animations */
    .board-space.diagonal-animation-source * {
        overflow: visible !important;
    }

    /* Enlarge space when piece is landing */
    .board-space.piece-landing {
        animation: spaceLanding 0.6s ease-out;
        z-index: 10;
    }

    /* Keep space enlarged when current player has landed */
    .board-space.current-player-landed {
        transform: scale(1.05);
        z-index: 10;
    }

    @keyframes spaceLanding {
        0% {
            transform: scale(1);
        }
        50% {
            transform: scale(1.06);
        }
        100% {
            transform: scale(1.2);
        }
    }

    .board-space.special {
        background-color: var(--space-color);
        color: white;
    }

    /* Spaceport spaces should not be colored, only have banner */
    .board-space.spaceport {
        background-color: #f1f5f9 !important;
        color: #1e293b !important;
    }

    .board-space.spaceport .space-content {
        color: #1e293b !important;
    }

    .board-space.spaceport .space-name {
        color: #1e293b !important;
    }

    .board-space.spaceport .space-price {
        color: #1e293b !important;
    }

    /* Override special class for spaceports */
    .board-space.spaceport.special {
        background-color: #f1f5f9 !important;
        color: #1e293b !important;
    }

    /* Owned purchasable spaces: slight neutral brighten only (no hue shift) */
    .board-space.owned:not(.special):not(.spaceport) {
        background-color: #f8fafc;
    }

    .board-space.owned.utility-space {
        background-color: color-mix(in srgb, var(--space-color) 90%, white 10%);
    }

    .board-space.mortgaged-owned:not(.special):not(.spaceport) {
        background-color: #f1f5f9;
        filter: grayscale(0.2) brightness(0.96);
    }

    .board-space.mortgaged-owned.utility-space {
        background-color: var(--space-color);
        filter: grayscale(0.35) brightness(0.88);
    }

    .space-content {
        flex: 1;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        padding: 0.5em;
        color: #1e293b;
        min-height: 0;
        position: relative;
        z-index: 1;
        pointer-events: none;
    }

    .board-space.special .space-content {
        color: white;
    }

    .space-name {
        font-weight: 600;
        line-height: 1.2;
        word-break: break-word;
        font-size: clamp(0.5em, min(1vw, 1vh), 1.4em);
        color: #1e293b;
    }

    .board-space.special .space-name {
        color: white;
    }

    .space-price {
        font-size: clamp(0.45em, min(0.85vw, 0.85vh), 1em);
        font-weight: 500;
        color: #1e293b;
        margin-top: 0.25rem;
    }

    .board-space.special .space-price {
        color: white;
    }

    .board-space.clickable {
        cursor: pointer;
        transition:
            transform 0.2s ease,
            box-shadow 0.2s ease;
    }

    .board-space.clickable:hover {
        transform: translateY(-2px);
        box-shadow: 0 4px 8px rgba(0, 0, 0, 0.2);
    }

    .board-space.clickable:active {
        transform: translateY(0);
    }

    /* Enlarge purchasable tiles (properties, spaceports, utilities) on hover/focus */
    .board-space.property-space.clickable:hover,
    .board-space.property-space.clickable:focus-visible,
    .board-space.property-space.clickable.externally-hovered {
        transform: scale(2);
        transform-origin: var(--property-hover-origin, center);
        z-index: 100;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
    }

    .board-space.property-space.clickable.current-player-landed:hover,
    .board-space.property-space.clickable.current-player-landed:focus-visible,
    .board-space.property-space.clickable.current-player-landed.externally-hovered {
        transform: scale(2);
        transform-origin: var(--property-hover-origin, center);
    }

    .board-space.property-space.clickable:focus-visible {
        outline: 2px solid var(--game-accent-soft, #60a5fa);
        outline-offset: 2px;
    }

    .board-space.property-space.clickable:active {
        transform: scale(2);
        transform-origin: var(--property-hover-origin, center);
    }

    /* Utility tiles have no color banner — small circle top-left */
    .property-owner-icon {
        position: absolute;
        top: 0.15em;
        left: 0.15em;
        z-index: 20;
        pointer-events: none;
        user-select: none;
        transition: filter 0.2s ease;
    }

    .property-owner-icon.mortgaged {
        filter: grayscale(100%) brightness(0.5);
        opacity: 0.6;
    }

    /* Position player tokens to overlay on top of price */
    :global(.board-space .players-on-space) {
        position: absolute;
        bottom: clamp(2%, 0.5em, 5%);
        left: clamp(2%, 0.5em, 5%);
        right: clamp(2%, 0.5em, 5%);
        z-index: 30;
        pointer-events: none;
        display: flex;
        justify-content: center;
        align-items: center;
    }

    /* Visiting players at prison - above bars and title */
    :global(.board-space .players-on-space.visiting) {
        top: 0;
        bottom: auto;
        z-index: 40;
        padding-top: 0.2em;
        justify-content: center;
    }

    /* Prisoners behind bars */
    :global(.board-space .players-on-space.prison) {
        top: 60%;
        left: 50%;
        transform: translate(-50%, calc(-50% + 5px));
        bottom: auto;
        right: auto;
        z-index: 5;
        width: 75%;
        height: auto;
        justify-content: center;
        gap: clamp(0.2em, 0.3em, 0.5em);
    }

    /* Completed set glow effect */
    .board-space.completed-set {
        box-shadow:
            0 0 clamp(0.3em, min(1.5vw, 1.5vh), 2em) rgba(255, 235, 180, 1),
            0 0 clamp(0.3em, min(1.5vw, 1.5vh), 2em) rgba(255, 235, 180, 1);
        /*animation: completedSetGlow 2s ease-in-out infinite;*/
        position: relative;
    }

    @keyframes completedSetGlow {
        0%,
        100% {
            box-shadow:
                0 0 10px rgba(255, 215, 0, 0.8),
                0 0 20px rgba(255, 215, 0, 0.4);
        }
        50% {
            box-shadow:
                0 0 20px rgba(255, 215, 0, 1),
                0 0 40px rgba(255, 215, 0, 0.6);
        }
    }
</style>
