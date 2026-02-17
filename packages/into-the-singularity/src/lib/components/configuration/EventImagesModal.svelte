<script lang="ts">
    import { Modal, Button } from 'shared-ui';
    import { getBlackSwanEventImagePath } from '$lib/game/events/eventImages';

    interface Props {
        isOpen: boolean;
        eventIds: string[];
        onclose: () => void;
    }

    let { isOpen, eventIds, onclose }: Props = $props();
</script>

<Modal
    isOpen={isOpen}
    title="Black Swan event images"
    width="min(90vw, 800px)"
    height="90vh"
    onclose={onclose}
>
    <div class="event-images-container">
        <p class="description">Black Swan event images shown in the game dialog. Add files to static/events/ named by event id (e.g. pandemic.jpg). Use images without text overlays—the dialog already shows title and description.</p>
        <div class="image-list">
            {#each eventIds as eventId}
                <div class="image-card">
                    <span class="image-id">{eventId}</span>
                    <img
                        src={getBlackSwanEventImagePath(eventId)}
                        alt="Event: {eventId}"
                        class="event-image"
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
    .event-images-container {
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

    .event-image {
        max-width: 100%;
        height: auto;
        display: block;
        border-radius: 8px;
        border: 1px solid #374151;
    }
</style>
