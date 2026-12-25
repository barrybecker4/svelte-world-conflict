<script lang="ts">
    import type { Snippet } from 'svelte';
    import { onMount } from 'svelte';
    import IconButton from '../ui/IconButton.svelte';

    interface Props {
        open?: boolean;
        panelWidth?: string;
        mobileBreakpoint?: number;
        fullWidthMobile?: number;
        /** When true (default), panel expands to full viewport width at fullWidthMobile breakpoint. */
        expandPanelOnSmallMobile?: boolean;
        panelClass?: string;
        mainClass?: string;
        onClose?: () => void;
        panel: Snippet;
        main: Snippet;
    }

    let {
        open = $bindable(false),
        panelWidth = '320px',
        mobileBreakpoint = 1024,
        fullWidthMobile = 768,
        expandPanelOnSmallMobile = true,
        panelClass = '',
        mainClass = '',
        onClose,
        panel,
        main
    }: Props = $props();

    /** True at the off-canvas breakpoint — closed drawers must not receive hits. */
    let isMobileLayout = $state(false);
    const drawerInert = $derived(isMobileLayout && !open);

    function closePanel() {
        open = false;
        onClose?.();
    }

    function togglePanel() {
        open = !open;
    }

    function handleKeydown(e: KeyboardEvent) {
        if (e.key === 'Escape' && open) {
            closePanel();
        }
    }

    onMount(() => {
        const mq = window.matchMedia(`(max-width: ${mobileBreakpoint}px)`);
        const syncMobile = () => {
            isMobileLayout = mq.matches;
        };
        syncMobile();
        mq.addEventListener('change', syncMobile);
        window.addEventListener('keydown', handleKeydown);
        return () => {
            mq.removeEventListener('change', syncMobile);
            window.removeEventListener('keydown', handleKeydown);
        };
    });
</script>

<div
    class="collapsible-root"
    style="--collapsible-panel-width: {panelWidth}; --collapsible-mobile-bp: {mobileBreakpoint}px; --collapsible-full-width-bp: {fullWidthMobile}px;"
>
    <div class="collapsible-layout">
        {#if open}
            <div
                class="collapsible-backdrop"
                onclick={closePanel}
                onkeydown={e => e.key === 'Enter' && closePanel()}
                role="button"
                tabindex="0"
                aria-label="Close side panel"
            ></div>
        {/if}

        <aside
            class="collapsible-panel {panelClass}"
            class:open
            class:expand-small-mobile={expandPanelOnSmallMobile}
            inert={drawerInert ? true : undefined}
            aria-hidden={drawerInert ? true : undefined}
            data-testid="collapsible-side-panel"
            data-drawer-inert={drawerInert ? 'true' : 'false'}
        >
            {@render panel()}
        </aside>

        <div class="collapsible-main {mainClass}">
            <div class="collapsible-toggle">
                <IconButton
                    title={open ? 'Close side panel' : 'Open side panel'}
                    onclick={togglePanel}
                    aria-label="Toggle side panel"
                    data-testid="side-panel-toggle"
                >
                    {open ? '✕' : '☰'}
                </IconButton>
            </div>
            {@render main()}
        </div>
    </div>
</div>

<style>
    .collapsible-root {
        flex: 1;
        width: 100%;
        min-width: 0;
        height: 100%;
        min-height: 0;
    }

    .collapsible-layout {
        display: flex;
        width: 100%;
        height: 100%;
        min-height: 0;
    }

    .collapsible-panel {
        width: var(--collapsible-panel-width);
        height: 100%;
        background: rgba(15, 15, 26, 0.95);
        border-right: 1px solid #374151;
        overflow-y: auto;
        flex-shrink: 0;
    }

    .collapsible-main {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-width: 0;
        min-height: 0;
        height: 100%;
        position: relative;
        overflow: hidden;
    }

    .collapsible-toggle {
        display: none;
    }

    .collapsible-backdrop {
        display: none;
    }

    @media (max-width: 1024px) {
        .collapsible-panel {
            position: fixed;
            left: 0;
            top: 0;
            z-index: 1000;
            width: var(--collapsible-panel-width);
            max-width: 85vw;
            transform: translateX(-100%);
            transition: transform 0.3s ease-in-out;
            box-shadow: 2px 0 8px rgba(0, 0, 0, 0.3);
            /* Closed off-canvas drawers must not steal taps (Android Chrome hit-tests
               fixed+transform layers against the pre-transform box more aggressively). */
            pointer-events: none;
        }

        .collapsible-panel.open {
            transform: translateX(0);
            pointer-events: auto;
        }

        .collapsible-panel.open ~ .collapsible-main .collapsible-toggle {
            left: min(calc(var(--collapsible-panel-width) - 2.75rem), calc(85vw - 2.75rem));
        }

        .collapsible-panel.open.expand-small-mobile ~ .collapsible-main .collapsible-toggle {
            left: auto;
            right: 1rem;
        }

        .collapsible-backdrop {
            display: block;
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(0, 0, 0, 0.5);
            z-index: 999;
            backdrop-filter: blur(2px);
        }

        .collapsible-toggle {
            display: block;
            position: fixed;
            top: calc(1rem + env(safe-area-inset-top, 0px));
            left: calc(1rem + env(safe-area-inset-left, 0px));
            z-index: 1001;
        }

        .collapsible-toggle :global(.icon-btn-md) {
            min-width: 44px;
            min-height: 44px;
        }

        .collapsible-main {
            width: 100%;
        }
    }

    @media (max-width: 768px) {
        .collapsible-panel.expand-small-mobile {
            width: 100%;
            max-width: 100%;
            max-height: 100dvh;
        }
    }
</style>
