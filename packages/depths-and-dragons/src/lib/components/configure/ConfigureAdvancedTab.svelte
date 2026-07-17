<script lang="ts">
    import { MetricTooltip } from 'shared-ui';
    import { DEFAULT_GAME_DIFFICULTY, GAME_DIFFICULTIES, difficultyLabel } from '@dnd/game-core/game/difficulty';
    import {
        DEFAULT_NARRATIVE_VERBOSITY,
        NARRATIVE_VERBOSITIES,
        narrativeVerbosityLabel
    } from '@dnd/game-core/game/narrativeVerbosity';
    import type { GameDifficulty, NarrativeVerbosity } from '@dnd/game-core/types';
    import { CONFIGURABLE_NARRATIVE_MODELS } from '@dnd/game-core/display/chat/configureNarrativeModels';

    let {
        difficulty = $bindable(DEFAULT_GAME_DIFFICULTY),
        narrativeVerbosity = $bindable(DEFAULT_NARRATIVE_VERBOSITY),
        consistentSceneImages = $bindable(false),
        largeSceneImages = $bindable(false),
        narrativeModel = $bindable(''),
        onOpenCharacterImages
    }: {
        difficulty: GameDifficulty;
        narrativeVerbosity: NarrativeVerbosity;
        consistentSceneImages: boolean;
        largeSceneImages: boolean;
        narrativeModel: string;
        onOpenCharacterImages: () => void;
    } = $props();

    let difficultyOpen = $state(false);
    let verbosityOpen = $state(false);
    let characterArtOpen = $state(false);
    let apiModelOpen = $state(false);
</script>

<details class="expandable-section" bind:open={difficultyOpen}>
    <summary class="expandable-summary">Difficulty</summary>
    <fieldset class="radio-fieldset expandable-body" aria-label="Difficulty">
        {#each GAME_DIFFICULTIES as level}
            <label class="radio-option">
                <input type="radio" name="dnd-difficulty" value={level} bind:group={difficulty} />
                <span class="radio-name">{difficultyLabel(level)}</span>
                <span class="radio-hint">
                    {#if level === 'easy'}
                        Forgiving — outcomes may favor survival when plausible.
                    {:else if level === 'medium'}
                        Balanced — hazards and combat hurt, but not every fight swarms you.
                    {:else}
                        Lethal — tougher foes, harder hits, party wipe ends the adventure.
                    {/if}
                </span>
            </label>
        {/each}
    </fieldset>
</details>

<details class="expandable-section" bind:open={verbosityOpen}>
    <summary class="expandable-summary">Narrative verbosity</summary>
    <fieldset class="radio-fieldset expandable-body" aria-label="Narrative verbosity">
        {#each NARRATIVE_VERBOSITIES as level}
            <label class="radio-option">
                <input type="radio" name="dnd-verbosity" value={level} bind:group={narrativeVerbosity} />
                <span class="radio-name">{narrativeVerbosityLabel(level)}</span>
                <span class="radio-hint">
                    {#if level === 'terse'}
                        Caveman compression: no articles or filler, 40–100 words. Action first.
                    {:else if level === 'normal'}
                        Balanced narration, 80–180 words per beat.
                    {:else}
                        Rich descriptions, 150–350 words with atmosphere and NPC voice.
                    {/if}
                </span>
            </label>
        {/each}
    </fieldset>
</details>

<details class="expandable-section" bind:open={characterArtOpen}>
    <summary class="expandable-summary">Character art config</summary>
    <div class="subsection expandable-body">
        <label for="dnd-consistent-scene-images">Consistent character art</label>
        <div class="checkbox-field">
            <input id="dnd-consistent-scene-images" type="checkbox" bind:checked={consistentSceneImages} />
            <p class="checkbox-hint">
                Flux 2 + dedicated reference sheets for stable PC and creature looks. First appearance of each character
                or creature adds an extra image generation step (slower, higher cost).
            </p>
        </div>

        <label for="dnd-large-scene-images" class:label-muted={!consistentSceneImages}
            >Large scene images (1024×1024)</label
        >
        <div class="checkbox-field" class:checkbox-field-muted={!consistentSceneImages}>
            <input
                id="dnd-large-scene-images"
                type="checkbox"
                bind:checked={largeSceneImages}
                disabled={!consistentSceneImages}
            />
            <p class="checkbox-hint">
                Default is 512×512. Only applies when consistent art is enabled (~4× output cost).
            </p>
        </div>
    </div>
</details>

<section class="media-section">
    <h2 class="subsection-title">Media</h2>
    <div class="media-buttons">
        <MetricTooltip text="Preview all race/class/gender portrait sheets">
            <button type="button" class="media-btn" onclick={onOpenCharacterImages}>Character images</button>
        </MetricTooltip>
    </div>
</section>

<details class="expandable-section" bind:open={apiModelOpen}>
    <summary class="expandable-summary">API model</summary>
    <fieldset class="radio-fieldset expandable-body" aria-label="API model">
        {#each CONFIGURABLE_NARRATIVE_MODELS as model (model.id)}
            <label class="radio-option">
                <input type="radio" name="dnd-narrative-model" value={model.id} bind:group={narrativeModel} />
                <span class="radio-name">{model.label}</span>
                <span class="radio-hint">{model.hint}</span>
            </label>
        {/each}
    </fieldset>
</details>

<style>
    label {
        font-size: 0.8rem;
        color: #a8a29e;
    }
    .label-muted {
        color: #78716c;
    }
    .checkbox-field {
        display: flex;
        align-items: flex-start;
        gap: 0.55rem;
        padding: 0.5rem 0.55rem;
        border-radius: 0.375rem;
        border: 1px solid #57534e;
        background: #292524;
    }
    .checkbox-field-muted {
        opacity: 0.55;
    }
    .checkbox-field input[type='checkbox'] {
        margin-top: 0.15rem;
        width: 1rem;
        height: 1rem;
        flex-shrink: 0;
        accent-color: #38bdf8;
    }
    .checkbox-hint {
        margin: 0;
        font-size: 0.85rem;
        line-height: 1.4;
        color: #d6d3d1;
    }
    .subsection {
        display: flex;
        flex-direction: column;
        gap: 0.65rem;
    }
    .subsection-title,
    .media-section .subsection-title {
        margin: 0;
        font-size: 0.85rem;
        color: #d6d3d1;
        font-weight: 500;
    }
    .expandable-section {
        margin: 0;
        border: 1px solid #44403c;
        border-radius: 0.375rem;
    }
    .expandable-summary {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        padding: 0.65rem 0.75rem;
        font-size: 0.85rem;
        font-weight: 500;
        color: #d6d3d1;
        cursor: pointer;
        list-style: none;
        user-select: none;
    }
    .expandable-summary::-webkit-details-marker {
        display: none;
    }
    .expandable-summary::before {
        content: '▶';
        display: inline-block;
        width: 0.75rem;
        flex-shrink: 0;
        font-size: 0.65rem;
        color: #a8a29e;
        transition: transform 0.15s ease;
    }
    .expandable-section[open] .expandable-summary::before {
        transform: rotate(90deg);
    }
    .expandable-summary:focus-visible {
        outline: 2px solid #38bdf8;
        outline-offset: 2px;
        border-radius: 0.25rem;
    }
    .expandable-body {
        padding: 0 0.75rem 0.65rem;
    }
    .expandable-body.radio-fieldset {
        margin: 0;
        padding: 0 0 0.65rem;
        border: none;
        border-radius: 0;
    }
    .radio-fieldset {
        margin: 0;
        padding: 0.65rem 0.75rem;
        border: 1px solid #44403c;
        border-radius: 0.375rem;
    }
    .radio-option {
        display: grid;
        grid-template-columns: auto 1fr;
        grid-template-rows: auto auto;
        column-gap: 0.5rem;
        row-gap: 0.15rem;
        align-items: start;
        margin-top: 0.5rem;
        cursor: pointer;
    }
    .radio-option:first-of-type {
        margin-top: 0.35rem;
    }
    .radio-option input {
        margin-top: 0.15rem;
    }
    .radio-name {
        font-weight: 600;
        color: #fafaf9;
    }
    .radio-hint {
        grid-column: 2;
        font-size: 0.8rem;
        color: #a8a29e;
        line-height: 1.35;
    }
    .media-section {
        margin-top: 0;
    }
    .media-buttons {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 0.5rem;
    }
    .media-btn {
        padding: 0.35rem 0.6rem;
        font-size: 0.8rem;
        background: #44403c;
        border: 1px solid #57534e;
        border-radius: 0.375rem;
        color: #d6d3d1;
        cursor: pointer;
    }
    .media-btn:hover {
        background: #57534e;
    }
</style>
