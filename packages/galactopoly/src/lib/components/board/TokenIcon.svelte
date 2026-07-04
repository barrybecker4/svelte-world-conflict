<script lang="ts">
    import type { TokenType } from '$lib/game/entities/gameTypes';
    import CrescentMoonIcon from './icons/tokens/CrescentMoon.svg?raw';
    import Star4Icon from './icons/tokens/Star4.svg?raw';
    import Star5Icon from './icons/tokens/Star5.svg?raw';
    import RocketIcon from './icons/tokens/Rocket.svg?raw';
    import AstronautIcon from './icons/tokens/Astronaut.svg?raw';
    import AlienIcon from './icons/tokens/Alien.svg?raw';
    import { extractSvgContent } from '$lib/utils/svgUtils';

    interface Props {
        token: TokenType;
        slotIndex: number;
        size?: string | number;
        emphasis?: 'board' | 'default';
    }

    let { token, slotIndex, size = 'clamp(0.75rem, 1vw, 1rem)', emphasis = 'default' }: Props = $props();

    // All tokens are gold
    const isGold = $derived(true);
    const fillColor = $derived(isGold ? '#FFD700' : '#C0C0C0'); // Gold or Silver
    const strokeColor = $derived(isGold ? '#B8860B' : '#808080'); // Darker gold or darker silver

    // Convert size to CSS value - if number, treat as pixels for backward compatibility
    // Otherwise use the string directly (for relative units)
    const sizeValue = $derived(typeof size === 'number' ? `${size}px` : size);

    // Replace colors in SVG content
    function replaceSvgColors(svgContent: string, fill: string, stroke: string): string {
        return svgContent
            .replace(/#FFD700/g, fill)
            .replace(/#B8860B/g, stroke);
    }

    const crescentMoonContent = $derived(replaceSvgColors(extractSvgContent(CrescentMoonIcon), fillColor, strokeColor));
    const star4Content = $derived(replaceSvgColors(extractSvgContent(Star4Icon), fillColor, strokeColor));
    const star5Content = $derived(replaceSvgColors(extractSvgContent(Star5Icon), fillColor, strokeColor));
    const rocketContent = $derived(replaceSvgColors(extractSvgContent(RocketIcon), fillColor, strokeColor));
    const astronautContent = $derived(replaceSvgColors(extractSvgContent(AstronautIcon), fillColor, strokeColor));
    const alienContent = $derived(replaceSvgColors(extractSvgContent(AlienIcon), fillColor, strokeColor));
</script>

<div class="token-icon" class:board-emphasis={emphasis === 'board'} style="width: {sizeValue}; height: {sizeValue};">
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
        /* Ensure the container scales with board font-size */
        font-size: 1em;
    }

    .token-svg {
        width: 100%;
        height: 100%;
        filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.3));
        /* Ensure SVG scales properly with container */
        max-width: 100%;
        max-height: 100%;
    }

    .token-icon.board-emphasis .token-svg {
        filter: drop-shadow(0 0 1px rgba(0, 0, 0, 0.9)) drop-shadow(0 2px 3px rgba(0, 0, 0, 0.35));
    }
</style>

