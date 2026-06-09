<script lang="ts">
    import { Modal, Button } from 'shared-ui';
    import {
        allCharacterPortraitCombos,
        characterPortraitUrls
    } from '@dnd/game-core/character/visuals/characterPortraits';
    import { appearanceLabelForSheet } from '@dnd/game-core/character/visuals/characterPortraitAppearance';

    interface Props {
        isOpen: boolean;
        onclose: () => void;
    }

    let { isOpen, onclose }: Props = $props();

    const combos = allCharacterPortraitCombos();
</script>

<Modal
    isOpen={isOpen}
    title="Character images"
    width="min(95vw, 900px)"
    height="90vh"
    onclose={onclose}
>
    <div class="character-images-container">
        <p class="description">
            Face headshots and full-body reference sheets for every allowed race, class, and gender
            combination.
        </p>
        <div class="image-list">
            {#each combos as combo (combo.slug)}
                {@const urls = characterPortraitUrls(combo.slug)}
                {@const label = appearanceLabelForSheet(combo.race, combo.charClass, combo.gender)}
                <div class="image-card">
                    <div class="card-left">
                        <div class="image-meta">
                            <span class="image-label">{label}</span>
                            <span class="image-slug">{combo.slug}</span>
                        </div>
                        <div class="face-slot">
                            <img
                                src={urls.face}
                                alt="{label} headshot"
                                class="face-image"
                                width="48"
                                height="48"
                                onerror={(e) => {
                                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                                }}
                            />
                        </div>
                    </div>
                    <img
                        src={urls.full}
                        alt="{label} full portrait"
                        class="full-image"
                        onerror={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = 'none';
                        }}
                    />
                </div>
            {/each}
        </div>
    </div>
    {#snippet footer()}
        <Button variant="primary" onclick={onclose}>Close</Button>
    {/snippet}
</Modal>

<style>
    .character-images-container {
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
        color: #a8a29e;
    }

    .image-list {
        display: flex;
        flex-direction: column;
        gap: 1.25rem;
        overflow-y: auto;
        padding-right: 0.25rem;
    }

    .image-card {
        display: flex;
        flex-direction: row;
        align-items: flex-start;
        gap: 1rem;
    }

    .card-left {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        flex-shrink: 0;
        min-width: 9rem;
    }

    .image-meta {
        display: flex;
        flex-direction: column;
        gap: 0.15rem;
    }

    .image-label {
        font-size: 0.9rem;
        color: #fde68a;
        font-weight: 500;
    }

    .image-slug {
        font-size: 0.75rem;
        color: #78716c;
        font-family: monospace;
    }

    .face-slot {
        flex-shrink: 0;
        width: 48px;
        height: 48px;
    }

    .face-image {
        width: 48px;
        height: 48px;
        display: block;
        border-radius: 0.375rem;
        border: 1px solid #57534e;
        object-fit: cover;
    }

    .full-image {
        height: 260px;
        width: auto;
        flex-shrink: 0;
        display: block;
        border-radius: 0.5rem;
        border: 1px solid #57534e;
        object-fit: cover;
        background: #292524;
    }
</style>
