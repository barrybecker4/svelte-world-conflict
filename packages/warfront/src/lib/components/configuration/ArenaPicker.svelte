<script lang="ts">
    import { ARENAS, ARENA_IDS, type ArenaId } from '#lib/game/maps/arenaDefs.js';
    import { drawArenaPreview } from '#lib/renderer/overview/arenaPreview.js';

    interface Props {
        arenaId: ArenaId;
        playerCount: number;
        onArenaChange: (v: ArenaId) => void;
    }

    let { arenaId, playerCount, onArenaChange }: Props = $props();

    let open = $state(false);
    let highlightId = $state<ArenaId | null>(null);
    let rootEl = $state<HTMLDivElement | null>(null);
    let previewCanvas = $state<HTMLCanvasElement | null>(null);
    let triggerEl = $state<HTMLButtonElement | null>(null);

    const selected = $derived(ARENAS[arenaId]);
    const selectedOvercrowded = $derived(playerCount > selected.maxPlayers);
    const previewId = $derived(highlightId ?? (open ? arenaId : null));
    const previewDef = $derived(previewId ? ARENAS[previewId] : null);

    $effect(() => {
        if (!previewCanvas || !previewId) return;
        drawArenaPreview(previewCanvas, previewId);
    });

    $effect(() => {
        if (!open) return;
        const onPointerDown = (e: PointerEvent) => {
            if (rootEl && !rootEl.contains(e.target as Node)) {
                closeMenu();
            }
        };
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                closeMenu(true);
            }
        };
        document.addEventListener('pointerdown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('pointerdown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    });

    function focusOption(id: ArenaId) {
        rootEl?.querySelector<HTMLButtonElement>(`[data-testid="arena-${id}"]`)?.focus();
    }

    function closeMenu(focusTrigger = false) {
        open = false;
        highlightId = null;
        if (focusTrigger) triggerEl?.focus();
    }

    function openMenu() {
        open = true;
        highlightId = arenaId;
        queueMicrotask(() => focusOption(arenaId));
    }

    function toggleMenu() {
        if (open) closeMenu();
        else openMenu();
    }

    function onTriggerKeydown(e: KeyboardEvent) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!open) openMenu();
            else focusOption(highlightId ?? arenaId);
        }
    }

    function selectArena(id: ArenaId) {
        onArenaChange(id);
        closeMenu(true);
    }

    function onOptionKeydown(e: KeyboardEvent, id: ArenaId) {
        const idx = ARENA_IDS.indexOf(id);
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            const next = ARENA_IDS[(idx + 1) % ARENA_IDS.length]!;
            highlightId = next;
            focusOption(next);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            const prev = ARENA_IDS[(idx - 1 + ARENA_IDS.length) % ARENA_IDS.length]!;
            highlightId = prev;
            focusOption(prev);
        } else if (e.key === 'Home') {
            e.preventDefault();
            highlightId = ARENA_IDS[0]!;
            focusOption(ARENA_IDS[0]!);
        } else if (e.key === 'End') {
            e.preventDefault();
            const last = ARENA_IDS[ARENA_IDS.length - 1]!;
            highlightId = last;
            focusOption(last);
        } else if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            selectArena(id);
        }
    }
</script>

<div class="arena-picker" bind:this={rootEl}>
    <span class="picker-label" id="arena-picker-label">Arena</span>
    <div class="dropdown">
        <button
            type="button"
            class="arena-trigger"
            class:overcrowded={selectedOvercrowded}
            class:open
            bind:this={triggerEl}
            onclick={toggleMenu}
            onkeydown={onTriggerKeydown}
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-labelledby="arena-picker-label"
            data-testid="arena-select"
        >
            <span class="trigger-name">{selected.name}</span>
            <span class="arena-cap">{selected.maxPlayers}p</span>
            <span class="chevron" aria-hidden="true"></span>
        </button>

        {#if open}
            <div class="menu-panel">
                <ul class="arena-menu" role="listbox" aria-labelledby="arena-picker-label">
                    {#each ARENA_IDS as id (id)}
                        {@const def = ARENAS[id]}
                        {@const overcrowded = playerCount > def.maxPlayers}
                        <li role="presentation">
                            <button
                                type="button"
                                role="option"
                                class="arena-option"
                                class:selected={arenaId === id}
                                class:highlighted={highlightId === id}
                                class:overcrowded
                                aria-selected={arenaId === id}
                                data-testid="arena-{id}"
                                onmouseenter={() => (highlightId = id)}
                                onfocus={() => (highlightId = id)}
                                onclick={() => selectArena(id)}
                                onkeydown={e => onOptionKeydown(e, id)}
                            >
                                <span class="option-name">{def.name}</span>
                                <span class="arena-cap">{def.maxPlayers}p</span>
                            </button>
                        </li>
                    {/each}
                </ul>

                {#if previewDef && previewId}
                    <div class="arena-preview" data-testid="arena-preview">
                        <canvas
                            class="preview-canvas"
                            width="160"
                            height="120"
                            bind:this={previewCanvas}
                            aria-hidden="true"
                        ></canvas>
                        <div class="preview-meta">
                            <p class="preview-title">{previewDef.name}</p>
                            <p class="preview-desc">{previewDef.description}</p>
                            <p class="preview-players">
                                {previewDef.minPlayers}–{previewDef.maxPlayers} players
                            </p>
                        </div>
                    </div>
                {/if}
            </div>
        {/if}
    </div>
</div>

<style>
    .arena-picker {
        display: flex;
        flex-direction: column;
        gap: 0.4rem;
    }
    .picker-label {
        font-size: 0.85rem;
        color: var(--text-secondary);
    }
    .dropdown {
        position: relative;
    }
    .arena-trigger {
        display: flex;
        align-items: center;
        gap: 0.35rem;
        width: 100%;
        padding: 0.4rem 0.65rem;
        min-height: 36px;
        border-radius: 8px;
        border: 1px solid #33415c;
        background: #121a2e;
        color: var(--text-secondary);
        font-size: 0.85rem;
        cursor: pointer;
        text-align: left;
    }
    .arena-trigger:hover,
    .arena-trigger.open {
        background: #1c2947;
    }
    .arena-trigger:focus-visible {
        outline: 2px solid var(--game-accent);
        outline-offset: 1px;
    }
    .arena-trigger.overcrowded {
        border-color: #f59e0b;
        color: #fbbf24;
    }
    .trigger-name {
        flex: 1;
        color: inherit;
    }
    .chevron {
        width: 0.45rem;
        height: 0.45rem;
        border-right: 1.5px solid currentColor;
        border-bottom: 1.5px solid currentColor;
        transform: rotate(45deg);
        margin: 0 0.1rem 0.15rem 0.25rem;
        opacity: 0.7;
        flex-shrink: 0;
    }
    .arena-trigger.open .chevron {
        transform: rotate(-135deg);
        margin-bottom: 0;
        margin-top: 0.15rem;
    }
    .menu-panel {
        position: absolute;
        z-index: 40;
        top: calc(100% + 0.3rem);
        left: 0;
        display: flex;
        gap: 0.5rem;
        align-items: stretch;
    }
    .arena-menu {
        list-style: none;
        margin: 0;
        padding: 0.25rem;
        min-width: 12rem;
        border-radius: 8px;
        border: 1px solid #33415c;
        background: #121a2e;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
    }
    .arena-option {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        width: 100%;
        padding: 0.4rem 0.65rem;
        min-height: 36px;
        border: none;
        border-radius: 6px;
        background: transparent;
        color: var(--text-secondary);
        font-size: 0.85rem;
        cursor: pointer;
        text-align: left;
    }
    .arena-option:hover,
    .arena-option.highlighted {
        background: #1c2947;
    }
    .arena-option:focus-visible {
        outline: 2px solid var(--game-accent);
        outline-offset: -2px;
    }
    .arena-option.selected {
        color: var(--game-accent);
    }
    .arena-option.selected.overcrowded {
        color: #fbbf24;
    }
    .arena-option.overcrowded {
        opacity: 0.55;
    }
    .option-name {
        flex: 1;
    }
    .arena-cap {
        font-size: 0.7rem;
        opacity: 0.7;
        font-variant-numeric: tabular-nums;
    }
    .arena-preview {
        width: 11.5rem;
        padding: 0.5rem;
        border-radius: 8px;
        border: 1px solid #33415c;
        background: #121a2e;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
        display: flex;
        flex-direction: column;
        gap: 0.4rem;
    }
    .preview-canvas {
        width: 100%;
        height: auto;
        aspect-ratio: 4 / 3;
        border-radius: 4px;
        display: block;
        background: #0a1020;
    }
    .preview-meta {
        display: flex;
        flex-direction: column;
        gap: 0.2rem;
    }
    .preview-title {
        margin: 0;
        font-size: 0.8rem;
        color: var(--game-accent);
    }
    .preview-desc {
        margin: 0;
        font-size: 0.7rem;
        color: var(--text-secondary);
        opacity: 0.85;
        line-height: 1.3;
    }
    .preview-players {
        margin: 0;
        font-size: 0.7rem;
        color: var(--text-secondary);
        opacity: 0.7;
        font-variant-numeric: tabular-nums;
    }

    @media (max-width: 520px) {
        .menu-panel {
            flex-direction: column;
            right: 0;
        }
        .arena-preview {
            width: 100%;
        }
    }
</style>
