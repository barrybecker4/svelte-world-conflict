<script lang="ts">
    import type { BoardSpace } from '#lib/game/entities/gameTypes.js';
    import HyperwarpArrow from './icons/HyperwarpArrow.svelte';
    import LotteryDollar from './icons/LotteryDollar.svelte';
    import PrisonArrow from './icons/PrisonArrow.svelte';
    import PrisonBars from './icons/PrisonBars.svelte';
    import UtilityIcon from './icons/UtilityIcon.svelte';
    import SpaceportIcon from './icons/SpaceportIcon.svelte';
    import RandomEventsIcon from './icons/RandomEventsIcon.svelte';
    import SocialAdminIcon from './icons/SocialAdminIcon.svelte';

    interface Props {
        space: BoardSpace;
        isPrisonSpace: boolean;
    }

    let { space, isPrisonSpace }: Props = $props();
</script>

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
