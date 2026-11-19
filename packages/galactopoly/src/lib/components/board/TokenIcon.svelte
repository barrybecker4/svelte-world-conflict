<script lang="ts">
    import type { TokenType } from '#lib/game/entities/gameTypes.js';
    import { getPlayerColor } from '#lib/game/constants/playerConfigs.js';
    import CrescentMoonIcon from './icons/tokens/CrescentMoon.svg?raw';
    import Star4Icon from './icons/tokens/Star4.svg?raw';
    import Star5Icon from './icons/tokens/Star5.svg?raw';
    import RocketIcon from './icons/tokens/Rocket.svg?raw';
    import AstronautIcon from './icons/tokens/Astronaut.svg?raw';
    import AlienIcon from './icons/tokens/Alien.svg?raw';
    import { extractSvgContent } from '#lib/utils/svgUtils.js';

    /** Dark gold rim — keeps pieces readable on property-color banners */
    const TOKEN_STROKE = '#8B6914';

    interface Props {
        token: TokenType;
        slotIndex: number;
        size?: string | number;
        emphasis?: 'board' | 'default';
        /** Player fill, gold ownership glyph, or white glyph inside glow-ring badges */
        fill?: 'player' | 'gold' | 'white';
    }

    let {
        token,
        slotIndex,
        size = 'clamp(0.75rem, 1vw, 1rem)',
        emphasis = 'default',
        fill = 'player'
    }: Props = $props();

    const fillColor = $derived(
        fill === 'gold' ? '#FFD700' : fill === 'white' ? '#ffffff' : getPlayerColor(slotIndex)
    );
    const strokeColor = $derived(
        fill === 'gold' ? '#B8860B' : fill === 'white' ? 'rgba(0, 0, 0, 0.2)' : TOKEN_STROKE
    );
    const strokeWidth = $derived(fill === 'white' ? '1' : emphasis === 'board' ? '2' : '1.5');

    const sizeValue = $derived(typeof size === 'number' ? `${size}px` : size);

    function replaceSvgColors(svgContent: string, fill: string, stroke: string, width: string): string {
        return svgContent
            .replace(/#FFD700/gi, fill)
            .replace(/#B8860B/gi, stroke)
            .replace(/stroke-width="1\.5"/g, `stroke-width="${width}"`);
    }

    const crescentMoonContent = $derived(
        replaceSvgColors(extractSvgContent(CrescentMoonIcon), fillColor, strokeColor, strokeWidth)
    );
    const star4Content = $derived(
        replaceSvgColors(extractSvgContent(Star4Icon), fillColor, strokeColor, strokeWidth)
    );
    const star5Content = $derived(
        replaceSvgColors(extractSvgContent(Star5Icon), fillColor, strokeColor, strokeWidth)
    );
    const rocketContent = $derived(
        replaceSvgColors(extractSvgContent(RocketIcon), fillColor, strokeColor, strokeWidth)
    );
    const astronautContent = $derived(
        replaceSvgColors(extractSvgContent(AstronautIcon), fillColor, strokeColor, strokeWidth)
    );
    const alienContent = $derived(
        replaceSvgColors(extractSvgContent(AlienIcon), fillColor, strokeColor, strokeWidth)
    );
</script>

<div
    class="token-icon"
    class:board-emphasis={emphasis === 'board'}
    style="width: {sizeValue}; height: {sizeValue};"
>
    {#if token === 'crescent-moon'}
        <svg class="token-svg" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            {@html crescentMoonContent}
        </svg>
    {:else if token === 'star-4'}
        <svg class="token-svg" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            {@html star4Content}
        </svg>
    {:else if token === 'star-5'}
        <svg class="token-svg" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            {@html star5Content}
        </svg>
    {:else if token === 'rocket'}
        <svg class="token-svg" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            {@html rocketContent}
        </svg>
    {:else if token === 'astronaut'}
        <svg class="token-svg" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            {@html astronautContent}
        </svg>
    {:else if token === 'alien'}
        <svg class="token-svg" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            {@html alienContent}
        </svg>
    {/if}
</div>

<style>
    .token-icon {
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        font-size: 1em;
    }

    .token-svg {
        width: 100%;
        height: 100%;
        filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.3));
        max-width: 100%;
        max-height: 100%;
    }

    /* Dark outline + gold rim so colored fills stay distinct from property banners */
    .token-icon.board-emphasis .token-svg {
        filter: drop-shadow(0 0 1px rgba(0, 0, 0, 0.95)) drop-shadow(0 0 1.5px #8b6914)
            drop-shadow(0 2px 3px rgba(0, 0, 0, 0.4));
    }
</style>
