<script lang="ts">
    import type { TokenType } from '$lib/game/entities/gameTypes';

    interface Props {
        token: TokenType;
        slotIndex: number;
        size?: string | number;
    }

    let { token, slotIndex, size = 'clamp(0.75rem, 1vw, 1rem)' }: Props = $props();

    // All tokens are gold
    const isGold = $derived(true);
    const fillColor = $derived(isGold ? '#FFD700' : '#C0C0C0'); // Gold or Silver
    const strokeColor = $derived(isGold ? '#B8860B' : '#808080'); // Darker gold or darker silver

    // Convert size to CSS value - if number, treat as pixels for backward compatibility
    // Otherwise use the string directly (for relative units)
    const sizeValue = $derived(typeof size === 'number' ? `${size}px` : size);
</script>

<div class="token-icon" style="width: {sizeValue}; height: {sizeValue};">
    {#if token === 'crescent-moon'}
        <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" fill={fillColor} stroke={strokeColor} stroke-width="1.5"/>
        </svg>
    {:else if token === 'star-4'}
        <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M12 2L14.5 8.5L21 11L14.5 13.5L12 20L9.5 13.5L3 11L9.5 8.5L12 2Z" fill={fillColor} stroke={strokeColor} stroke-width="1.5" transform="translate(12,12) rotate(45) scale(1.15) translate(-12,-12)"/>
        </svg>
    {:else if token === 'star-5'}
        <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" fill={fillColor} stroke={strokeColor} stroke-width="1.5"/>
        </svg>
    {:else if token === 'rocket'}
        <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M4.5 16.5C4.5 16.5 2 12 2 9C2 5 5 2 9 2C12 2 16.5 4.5 16.5 4.5L13 8L16 11L19.5 7.5C19.5 7.5 22 12 22 15C22 19 19 22 15 22C12 22 7.5 19.5 7.5 19.5L11 16L8 13L4.5 16.5Z" fill={fillColor} stroke={strokeColor} stroke-width="1.5"/>
            <circle cx="9" cy="9" r="1.5" fill={strokeColor}/>
        </svg>
    {:else if token === 'astronaut'}
        <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="12" cy="8" r="4" fill={fillColor} stroke={strokeColor} stroke-width="1.5"/>
            <path d="M6 20C6 16 8.5 13 12 13C15.5 13 18 16 18 20" fill={fillColor} stroke={strokeColor} stroke-width="1.5"/>
            <circle cx="10.5" cy="7" r="1" fill={strokeColor}/>
            <circle cx="13.5" cy="7" r="1" fill={strokeColor}/>
        </svg>
    {:else if token === 'alien'}
        <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <ellipse cx="12" cy="14" rx="6" ry="8" fill={fillColor} stroke={strokeColor} stroke-width="1.5"/>
            <circle cx="9" cy="12" r="1.5" fill={strokeColor}/>
            <circle cx="15" cy="12" r="1.5" fill={strokeColor}/>
            <path d="M12 16C12 16 10 18 8 18" stroke={strokeColor} stroke-width="1.5" stroke-linecap="round"/>
            <path d="M12 16C12 16 14 18 16 18" stroke={strokeColor} stroke-width="1.5" stroke-linecap="round"/>
            <ellipse cx="12" cy="8" rx="3" ry="2" fill={fillColor} stroke={strokeColor} stroke-width="1.5"/>
        </svg>
    {/if}
</div>

<style>
    .token-icon {
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
    }

    .token-icon svg {
        width: 100%;
        height: 100%;
        filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.3));
    }
</style>

