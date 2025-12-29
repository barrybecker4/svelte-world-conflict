<script lang="ts">
    import type { BoardSpace, Player } from '$lib/game/entities/gameTypes';
    import HyperwarpArrow from './icons/HyperwarpArrow.svelte';
    import LotteryDollar from './icons/LotteryDollar.svelte';
    import PrisonArrow from './icons/PrisonArrow.svelte';
    import PrisonAstronaut from './icons/PrisonAstronaut.svelte';
    import PlayerTokens from './PlayerTokens.svelte';

    interface Props {
        space: BoardSpace;
        players: Player[];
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
    }

    let { 
        space, 
        players, 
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
        isLastCorner = false
    }: Props = $props();

    function getPlayersAtPosition(position: number): Player[] {
        return players.filter(player => playerPositions[player.slotIndex] === position);
    }
</script>

<div
    class="board-space"
    class:corner={isCorner(space.position)}
    class:last-corner={isCorner(space.position) && isLastCorner}
    class:special={space.type !== 'property' && space.type !== 'spaceport'}
    class:spaceport={space.type === 'spaceport'}
    style="--space-color: {getSpaceTypeColor(space.type)}; --property-color: {getPropertyColor(space) || 'transparent'}"
>
    {#if space.type === 'property' && getPropertyColor(space)}
        <div class="property-banner" style="background-color: {getPropertyColor(space)}"></div>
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
    {#if space.type === 'interstellar-prison' && space.position === 0}
        <PrisonAstronaut />
    {/if}
    <div class="space-content">
        <div class="space-name">{space.name}</div>
        {#if space.type === 'property' && getPropertyPrice(space)}
            <div class="space-price">${getPropertyPrice(space)}</div>
        {/if}
        {#if space.type === 'spaceport' && getPropertyPrice(space)}
            <div class="space-price">${getPropertyPrice(space)}</div>
        {/if}
        <PlayerTokens 
            players={getPlayersAtPosition(space.position)}
            {isAnimating}
            {isDiagonalAnimation}
            {isCurrentPlayer}
            {getPlayerColorBySlot}
        />
    </div>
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
        font-size: clamp(0.5rem, 1vw, 0.75rem);
        border-radius: 0.25rem;
        overflow: hidden;
        box-sizing: border-box;
        aspect-ratio: 1 / 1;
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
    }

    .space-content {
        flex: 1;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        padding: clamp(0.25rem, 0.5vw, 0.5rem);
        color: #1e293b;
        min-height: 0;
    }

    .board-space.special .space-content {
        color: white;
    }

    .space-name {
        font-weight: 600;
        line-height: 1.2;
        word-break: break-word;
        font-size: clamp(0.5rem, 0.9vw, 0.7rem);
        color: #1e293b;
    }

    .board-space.special .space-name {
        color: white;
    }

    .space-price {
        font-size: clamp(0.45rem, 0.8vw, 0.65rem);
        font-weight: 500;
        color: #1e293b;
        margin-top: 0.25rem;
    }

    .board-space.special .space-price {
        color: white;
    }

    .debug-space-number {
        position: absolute;
        bottom: 2px;
        right: 2px;
        font-size: 8px;
        color: rgba(0, 0, 0, 0.6);
        padding: 1px 3px;
        border-radius: 2px;
        font-family: monospace;
        font-weight: bold;
        pointer-events: none;
        user-select: none;
        z-index: 10;
    }
</style>

