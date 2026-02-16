<script lang="ts">
    import { Modal, Button } from 'shared-ui';
    import { getPolicyImagePath } from '$lib/game/policy/policyImages';

    interface Props {
        isOpen: boolean;
        policyIds: string[];
        onclose: () => void;
    }

    let { isOpen, policyIds, onclose }: Props = $props();
</script>

<Modal
    isOpen={isOpen}
    title="Policy decision images"
    width="min(90vw, 800px)"
    height="90vh"
    onclose={onclose}
>
    <div class="policy-images-container">
        <p class="description">Policy decision images shown at full resolution in the game.</p>
        <div class="image-list">
            {#each policyIds as policyId}
                <div class="image-card">
                    <span class="image-id">{policyId}</span>
                    <img
                        src={getPolicyImagePath(policyId)}
                        alt="Policy: {policyId}"
                        class="policy-image"
                    />
                </div>
            {/each}
        </div>
    </div>
    {#snippet footer()}
        <Button variant="primary" onclick={onclose}>
            Close
        </Button>
    {/snippet}
</Modal>

<style>
    .policy-images-container {
        padding: 0.5rem 0;
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        max-height: calc(90vh - 120px);
        overflow: hidden;
    }

    .description {
        margin: 0;
        font-size: 0.9rem;
        color: var(--text-muted, #9ca3af);
    }

    .image-list {
        display: flex;
        flex-direction: column;
        gap: 1.5rem;
        overflow-y: auto;
        padding-right: 0.25rem;
    }

    .image-card {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
    }

    .image-id {
        font-size: 0.8rem;
        color: #a78bfa;
        font-family: monospace;
    }

    .policy-image {
        max-width: 100%;
        height: auto;
        display: block;
        border-radius: 8px;
        border: 1px solid #374151;
    }
</style>
