<script lang="ts">
    import { Modal } from 'shared-ui';
    import type { SchemeId } from '#lib/core/index.js';
    import SchemeCard from '../SchemeCard.svelte';

    interface Props {
        schemeId: SchemeId;
    }

    let { schemeId }: Props = $props();
    let open = $state(false);
</script>

<button type="button" data-testid="review-theory" onclick={() => (open = true)}> Review the theory </button>

{#if open}
    <Modal isOpen={open} title="Scheme card" onclose={() => (open = false)}>
        <SchemeCard {schemeId} />
    </Modal>
{/if}

<style>
    button {
        min-height: 44px;
        padding: 0.4rem 0.85rem;
        border-radius: 0.35rem;
        border: 1px solid #475569;
        background: #1e293b;
        color: #e2e8f0;
        font-weight: 600;
        cursor: pointer;
        touch-action: manipulation;
    }
    button:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
</style>
