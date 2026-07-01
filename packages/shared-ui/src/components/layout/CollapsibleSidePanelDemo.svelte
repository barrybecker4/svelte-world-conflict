<script lang="ts">
    import CollapsibleSidePanel from './CollapsibleSidePanel.svelte';

    interface Props {
        open?: boolean;
        panelWidth?: string;
    }

    let { open = $bindable(false), panelWidth = '320px' }: Props = $props();
</script>

<div class="demo-shell">
    <CollapsibleSidePanel bind:open {panelWidth}>
        {#snippet panel()}
            <nav class="demo-nav">
                <p class="demo-nav-title">Game info</p>
                <button type="button">Instructions</button>
                <button type="button">Resign</button>
                <button type="button">Leave</button>
            </nav>
        {/snippet}
        {#snippet main()}
            <div class="demo-main">
                <h2>Play area</h2>
                <p>Map, board, or arena content goes here. On mobile, use the menu button to open the side panel.</p>
            </div>
        {/snippet}
    </CollapsibleSidePanel>
</div>

<style>
    .demo-shell {
        width: 100vw;
        height: 100dvh;
        background: #0a0a14;
        color: #e5e7eb;
    }

    .demo-nav {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        padding: 1rem;
    }

    .demo-nav-title {
        margin: 0 0 0.5rem;
        font-weight: 600;
        color: #a78bfa;
    }

    .demo-nav button {
        padding: 0.5rem 0.75rem;
        text-align: left;
        background: rgba(55, 65, 81, 0.5);
        border: 1px solid #374151;
        border-radius: 0.375rem;
        color: inherit;
        cursor: pointer;
    }

    .demo-main {
        padding: 4rem 1.5rem 1.5rem;
    }

    .demo-main h2 {
        margin: 0 0 0.5rem;
    }

    .demo-main p {
        margin: 0;
        color: #9ca3af;
        max-width: 32rem;
    }
</style>
