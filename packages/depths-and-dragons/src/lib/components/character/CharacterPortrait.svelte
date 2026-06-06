<script lang="ts">
    import { portal } from '$lib/actions/portal';
    import { characterPortraitUrlsFromSheet } from '@dnd/game-core/character/visuals/characterPortraits';
    import { characterInitials } from '@dnd/game-core/character/visuals/characterInitials';
    import { positionPortraitPreview } from '@dnd/game-core/character/visuals/portraitPreviewPosition';

    interface Props {
        race: string;
        charClass: string;
        gender: string;
        characterName?: string;
        size?: 32 | 48;
    }

    let { race, charClass, gender, characterName = '', size = 32 }: Props = $props();

    const facePx = $derived(size);
    const faceClass = $derived(size === 48 ? 'h-12 w-12 text-xs' : 'h-8 w-8 text-[10px]');

    const urls = $derived(characterPortraitUrlsFromSheet(race, charClass, gender));
    const alt = $derived(`${race} ${charClass} (${gender}) portrait`);

    let faceFailed = $state(false);
    let hovered = $state(false);
    let anchorEl = $state<HTMLDivElement | null>(null);
    let previewStyle = $state('');

    const PREVIEW_WIDTH = 260;
    const PREVIEW_HEIGHT = 500;
    const GAP = 8;

    const initials = $derived(characterInitials(characterName));

    function onFaceError() {
        faceFailed = true;
    }

    function updatePreviewPosition() {
        if (!anchorEl) return;
        const r = anchorEl.getBoundingClientRect();
        const pos = positionPortraitPreview(
            { left: r.left, top: r.top, height: r.height },
            { width: PREVIEW_WIDTH, height: PREVIEW_HEIGHT },
            { height: window.innerHeight },
            GAP
        );
        previewStyle = `left:${pos.left}px;top:${pos.top}px`;
    }

    function onPointerEnter() {
        if (!window.matchMedia('(hover: hover)').matches) return;
        updatePreviewPosition();
        hovered = true;
    }

    function onPointerLeave() {
        hovered = false;
    }
</script>

{#if urls && !faceFailed}
    <div
        bind:this={anchorEl}
        class="relative shrink-0"
        role="img"
        aria-label={alt}
        onpointerenter={onPointerEnter}
        onpointerleave={onPointerLeave}
    >
        <img
            src={urls.face}
            {alt}
            width={facePx}
            height={facePx}
            class="{faceClass} rounded border border-stone-600 object-cover"
            onerror={onFaceError}
        />
    </div>
{:else}
    <div
        class="flex {faceClass} shrink-0 items-center justify-center rounded border border-stone-600 bg-stone-800 font-semibold text-stone-400"
        title={alt}
        aria-label={alt}
    >
        {initials}
    </div>
{/if}

{#if hovered && urls && !faceFailed}
    <div
        use:portal
        class="pointer-events-none fixed z-[2200]"
        style={previewStyle}
        aria-hidden="true"
    >
        <img
            src={urls.full}
            alt=""
            width="260"
            height="500"
            class="h-[500px] w-[260px] rounded-lg border border-stone-600 bg-stone-900 object-cover shadow-xl"
        />
    </div>
{/if}
