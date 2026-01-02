<script lang="ts">
    import type { BoardSpace, Player, GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
    import HyperwarpArrow from './icons/HyperwarpArrow.svelte';
    import LotteryDollar from './icons/LotteryDollar.svelte';
    import PrisonArrow from './icons/PrisonArrow.svelte';
    import PrisonBars from './icons/PrisonBars.svelte';
    import UtilityIcon from './icons/UtilityIcon.svelte';
    import SpaceportIcon from './icons/SpaceportIcon.svelte';
    import RandomEventsIcon from './icons/RandomEventsIcon.svelte';
    import SocialAdminIcon from './icons/SocialAdminIcon.svelte';
    import PlayerTokens from './PlayerTokens.svelte';
    import TokenIcon from './TokenIcon.svelte';
    import ColonyIcon from './icons/ColonyIcon.svelte';
    import CityIcon from './icons/CityIcon.svelte';
    import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';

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
        onPropertyClick
    }: Props = $props();

    function getPlayersAtPosition(position: number): Player[] {
        if (!gameState) {
            return players.filter(player => playerPositions[player.slotIndex] === position);
        }
        // Filter out eliminated players - their pieces are removed from the board
        const eliminatedPlayers = gameState.eliminatedPlayers || [];
        return players.filter(player =>
            playerPositions[player.slotIndex] === position &&
            !eliminatedPlayers.includes(player.slotIndex)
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

    const isMortgaged = $derived.by(() => {
        if (!gameState || !space.id) return false;
        // Handle both Set (from GalactopolyGameState) and Array (from JSON)
        const mortgagedSet = gameState.mortgagedProperties instanceof Set
            ? gameState.mortgagedProperties
            : new Set(gameState.mortgagedProperties);
        return mortgagedSet.has(space.id);
    });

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
        return playersAtPosition.some(player =>
            isCurrentPlayer(player.slotIndex) && !isAnimating(player.slotIndex)
        );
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
</script>

<div
    class="board-space"
    class:corner={isCorner(space.position)}
    class:last-corner={isCorner(space.position) && isLastCorner}
    class:special={space.type !== 'property' && space.type !== 'spaceport'}
    class:spaceport={space.type === 'spaceport'}
    class:piece-landing={hasAnimatingPiece}
    class:current-player-landed={hasCurrentPlayerLanded}
    class:clickable={space.id !== undefined && (space.type === 'property' || space.type === 'spaceport' || space.type === 'utility')}
    style="--space-color: {getSpaceTypeColor(space.type)}; --property-color: {getPropertyColor(space) || 'transparent'}"
    onclick={() => {
        if (space.id !== undefined && (space.type === 'property' || space.type === 'spaceport' || space.type === 'utility') && onPropertyClick) {
            onPropertyClick(space.id);
        }
    }}
    role={space.id !== undefined && (space.type === 'property' || space.type === 'spaceport' || space.type === 'utility') ? 'button' : undefined}
    {...(space.id !== undefined && (space.type === 'property' || space.type === 'spaceport' || space.type === 'utility') ? { tabindex: 0 } : {})}
>
    {#if ownerPlayer}
        <div class="property-owner-icon" class:mortgaged={isMortgaged}>
            <TokenIcon token={ownerPlayer.token} slotIndex={ownerPlayer.slotIndex} size="clamp(0.2em, min(1.5vw, 1.5vh), 4em)" />
        </div>
    {/if}
    {#if space.type === 'property' && getPropertyColor(space)}
        <div class="property-banner" style="background-color: {getPropertyColor(space)}">
            {#if buildingCount.cities > 0}
                <div class="building-icon">
                    <CityIcon size="2.2em" color="white" />
                </div>
            {:else if buildingCount.colonies > 0}
                <div class="colonies-container" style="--colony-count: {buildingCount.colonies}">
                    {#each Array(buildingCount.colonies) as _, i}
                        <div class="colony-icon">
                            <ColonyIcon size="var(--colony-size)" color="white" />
                        </div>
                    {/each}
                </div>
            {/if}
        </div>
    {/if}
    {#if space.type === 'spaceport'}
        <div class="property-banner" style="background-color: {getSpaceportBannerColor()}"></div>
    {/if}
    {#if space.type === 'hyperwarp'}
        <HyperwarpArrow position={space.position} />
    {/if}
    {#if space.type === 'lottery'}
        <LotteryDollar />
    {/if}
    {#if space.type === 'go-to-prison'}
        <PrisonArrow position={space.position} />
    {/if}
    {#if isPrisonSpace}
        <PrisonBars />
    {/if}
    {#if space.type === 'utility' && space.id}
        <UtilityIcon propertyId={space.id} />
    {/if}
    {#if space.type === 'spaceport'}
        <SpaceportIcon />
    {/if}
    {#if space.type === 'random-events'}
        <RandomEventsIcon />
    {/if}
    {#if space.type === 'social-admin'}
        <SocialAdminIcon />
    {/if}
    <div class="space-content">
        <div class="space-name">{space.name}</div>
        {#if space.type === 'property' && getPropertyPrice(space)}
            <div class="space-price">${getPropertyPrice(space)}</div>
        {/if}
        {#if space.type === 'spaceport' && getPropertyPrice(space)}
            <div class="space-price">${getPropertyPrice(space)}</div>
        {/if}
    </div>
    {#if isPrisonSpace}
        <!-- Prisoners behind bars -->
        {#if hasPrisoners}
            <PlayerTokens
                players={prisoners}
                {isAnimating}
                {isDiagonalAnimation}
                {isCurrentPlayer}
                {getPlayerColorBySlot}
                positionMode="prison"
            />
        {/if}
        <!-- Visitors above bars -->
        {#if visitors.length > 0}
            <PlayerTokens
                players={visitors}
                {isAnimating}
                {isDiagonalAnimation}
                {isCurrentPlayer}
                {getPlayerColorBySlot}
                positionMode="visiting"
            />
        {/if}
    {:else}
        <PlayerTokens
            players={getPlayersAtPosition(space.position)}
            {isAnimating}
            {isDiagonalAnimation}
            {isCurrentPlayer}
            {getPlayerColorBySlot}
        />
    {/if}
    {#if import.meta.env.DEV}
        <div class="debug-space-number">#{space.position}</div>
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
        overflow: hidden;
        box-sizing: border-box;
        aspect-ratio: 1 / 1;
        transition: transform 0.3s ease-out;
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

    /* Property banner at top */
    .property-banner {
        height: 20%;
        width: 100%;
        flex-shrink: 0;
        border-radius: 0.5rem 0.5rem 0 0;
        box-shadow:
            inset 0 2px 4px rgba(0, 0, 0, 0.1),
            inset 0 0 0 1px rgba(255, 255, 255, 0.2),
            0 1px 2px rgba(0, 0, 0, 0.05);
        position: relative;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: flex-start;
        padding-left: 1.5em;
        padding-right: 0.15em;
    }

    .building-icon {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        z-index: 10;
        filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.3));
    }

    .colonies-container {
        position: relative;
        z-index: 10;
        display: flex;
        align-items: center;
        flex-direction: row;
        gap: 0em;
        flex-wrap: nowrap;
        width: 100%;
        height: 100%;
        justify-content: flex-start;
        --colony-size: clamp(0.8em, min(1.5vw, 1.5vh), 4em);
    }

    .colony-icon {
        flex-shrink: 0;
        filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.2));
        width: var(--colony-size);
        height: var(--colony-size);
        display: flex;
        align-items: center;
        justify-content: center;
    }

    /* Space-themed texture overlay - starfield/nebula pattern */
    .property-banner::before {
        content: '';
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        border-radius: 0.5rem 0.5rem 0 0;
        background:
            /* Starfield pattern - multiple stars */
            radial-gradient(circle at 15% 25%, rgba(255, 255, 255, 0.8) 1px, transparent 1px),
            radial-gradient(circle at 35% 15%, rgba(255, 255, 255, 0.7) 0.8px, transparent 0.8px),
            radial-gradient(circle at 55% 35%, rgba(255, 255, 255, 0.9) 1.2px, transparent 1.2px),
            radial-gradient(circle at 75% 20%, rgba(255, 255, 255, 0.6) 0.9px, transparent 0.9px),
            radial-gradient(circle at 25% 55%, rgba(255, 255, 255, 0.75) 1px, transparent 1px),
            radial-gradient(circle at 45% 65%, rgba(255, 255, 255, 0.65) 0.8px, transparent 0.8px),
            radial-gradient(circle at 65% 55%, rgba(255, 255, 255, 0.85) 1.1px, transparent 1.1px),
            radial-gradient(circle at 85% 45%, rgba(255, 255, 255, 0.7) 0.9px, transparent 0.9px),
            radial-gradient(circle at 20% 75%, rgba(255, 255, 255, 0.6) 0.8px, transparent 0.8px),
            radial-gradient(circle at 50% 80%, rgba(255, 255, 255, 0.75) 1px, transparent 1px),
            radial-gradient(circle at 80% 70%, rgba(255, 255, 255, 0.65) 0.9px, transparent 0.9px),
            /* Nebula glow effect */
            radial-gradient(ellipse 80% 60% at 30% 40%, rgba(255, 255, 255, 0.15) 0%, transparent 60%),
            radial-gradient(ellipse 70% 50% at 70% 60%, rgba(255, 255, 255, 0.12) 0%, transparent 55%);
        background-size:
            100% 100%,
            100% 100%,
            100% 100%,
            100% 100%,
            100% 100%,
            100% 100%,
            100% 100%,
            100% 100%,
            100% 100%,
            100% 100%,
            100% 100%,
            100% 100%,
            100% 100%;
        pointer-events: none;
        opacity: 0.5;
    }

    .property-banner::after {
        content: '';
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        border-radius: 0.5rem 0.5rem 0 0;
        border-top: 1px solid rgba(255, 255, 255, 0.3);
        border-left: 1px solid rgba(255, 255, 255, 0.2);
        border-right: 1px solid rgba(255, 255, 255, 0.2);
        pointer-events: none;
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
        transition: transform 0.2s ease, box-shadow 0.2s ease;
    }

    .board-space.clickable:hover {
        transform: translateY(-2px);
        box-shadow: 0 4px 8px rgba(0, 0, 0, 0.2);
    }

    .board-space.clickable:active {
        transform: translateY(0);
    }

    .debug-space-number {
        position: absolute;
        bottom: 1px;
        right: 1px;
        font-size: 6px;
        color: rgba(0, 0, 0, 0.8);
        padding: 1px 2px;
        border-radius: 2px;
        font-family: monospace;
        font-weight: bold;
        pointer-events: none;
        user-select: none;
        z-index: 10;
    }

    .property-owner-icon {
        position: absolute;
        top: 1;
        left: 1;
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
</style>

