<script lang="ts">
    import type { TokenType } from '#lib/game/entities/gameTypes.js';
    import CityIcon from './icons/CityIcon.svelte';
    import ColonyIcon from './icons/ColonyIcon.svelte';
    import PlayerBadge from './PlayerBadge.svelte';

    interface Props {
        spaceType: string;
        bannerBaseColor: string | null;
        buildingCount: { colonies: number; cities: number };
        isOwned?: boolean;
        isMortgaged?: boolean;
        ownerToken?: TokenType | null;
        ownerSlotIndex?: number | null;
        ownerName?: string | null;
    }

    let {
        spaceType,
        bannerBaseColor,
        buildingCount,
        isOwned = false,
        isMortgaged = false,
        ownerToken = null,
        ownerSlotIndex = null,
        ownerName = null
    }: Props = $props();

    const showOwnerMark = $derived(
        isOwned && ownerToken != null && ownerSlotIndex != null && (spaceType === 'property' || spaceType === 'spaceport')
    );
</script>

{#if (spaceType === 'property' || spaceType === 'spaceport') && bannerBaseColor}
    <div
        class="property-banner"
        class:owned={isOwned}
        class:mortgaged={isMortgaged}
        class:has-owner={showOwnerMark}
        style="--banner-base: {bannerBaseColor}"
    >
        {#if showOwnerMark && ownerToken != null && ownerSlotIndex != null}
            <div class="owner-mark" class:mortgaged={isMortgaged} title={ownerName ?? undefined}>
                <PlayerBadge token={ownerToken} slotIndex={ownerSlotIndex} size="owner" title={ownerName ?? undefined} />
            </div>
        {/if}
        {#if spaceType === 'property'}
            {#if buildingCount.cities > 0}
                <div class="building-icon">
                    <CityIcon size="3em" />
                </div>
            {:else if buildingCount.colonies > 0}
                <div class="colonies-container" style="--colony-count: {buildingCount.colonies}">
                    {#each Array(buildingCount.colonies) as _, i}
                        <div class="colony-icon">
                            <ColonyIcon size="var(--colony-size)" />
                        </div>
                    {/each}
                </div>
            {/if}
        {/if}
    </div>
{/if}

<style>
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
        padding-left: 0.15em;
        padding-right: 0.15em;
        background-color: color-mix(in srgb, var(--banner-base) 88%, black 12%);
        transition:
            background-color 0.2s ease,
            filter 0.2s ease;
    }

    .property-banner.owned {
        background-color: color-mix(in srgb, var(--banner-base) 78%, white 22%);
    }

    .property-banner.mortgaged {
        background-color: color-mix(in srgb, var(--banner-base) 88%, black 12%);
        filter: grayscale(0.35) brightness(0.88);
    }

    .owner-mark {
        position: relative;
        z-index: 15;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        margin-right: 0.15em;
    }

    .owner-mark.mortgaged {
        filter: grayscale(100%) brightness(0.5);
        opacity: 0.6;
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
        flex: 1;
        min-width: 0;
        height: 100%;
        justify-content: flex-start;
        padding-left: 0.1em;
        --colony-size: clamp(0.7em, min(1.5vw, 1.5vh), 3.8em);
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
</style>
