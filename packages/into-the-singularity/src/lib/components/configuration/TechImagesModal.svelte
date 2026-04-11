<script lang="ts">
    import { Modal, Button } from 'shared-ui';
    import { getTechMilestoneEventImagePath } from '$lib/client/eventImages';

    interface Props {
        isOpen: boolean;
        milestoneIds: string[];
        onclose: () => void;
    }

    let { isOpen, milestoneIds, onclose }: Props = $props();
</script>

<Modal
    isOpen={isOpen}
    title="Tech milestone images"
    width="min(90vw, 800px)"
    height="90vh"
    onclose={onclose}
>
    <div class="tech-images-container">
        <p class="description">
            Images for Tech Unlock events on the events log (hover) and for previews here. Add files to static/events/tech/
            named by milestone id (e.g. proto_agi.jpg). Match the illustrative style of static/events/; no text overlays.
        </p>
        <div class="image-list">
            {#each milestoneIds as milestoneId}
                <div class="image-card">
                    <span class="image-id">{milestoneId}</span>
                    <img
                        src={getTechMilestoneEventImagePath(milestoneId)}
                        alt="Milestone: {milestoneId}"
                        class="tech-image"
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
    .tech-images-container {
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

    .tech-image {
        max-width: 100%;
        height: auto;
        display: block;
        border-radius: 8px;
        border: 1px solid #374151;
    }
</style>
