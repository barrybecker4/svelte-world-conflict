<script lang="ts">
    import { goto } from '$app/navigation';
    import { Button, MetricTooltip, Panel } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';
    import { listScenarios, defaultScenarioId } from '@dnd/game-core/scenario/scenarios';
    import { DEFAULT_MAX_PLAYERS, MIN_PLAYERS, MAX_PLAYERS } from '@dnd/game-core/player/limits';
    import { CHARACTER_GENDERS, CHARACTER_RACES } from '@dnd/game-core/character/characterOptions';
    import type { CharacterClass, CharacterGender, CharacterRace } from '@dnd/game-core/character/characterOptions';
    import { allowedClassesForRace } from '@dnd/game-core/character/raceClassRestrictions';
    import CharacterPortrait from '$lib/components/character/CharacterPortrait.svelte';
    import CharacterImagesModal from '$lib/components/configure/CharacterImagesModal.svelte';
    import { buildCreateGameRequest } from '$lib/client/configure/createGameRequest';
    import { DEFAULT_GAME_DIFFICULTY, GAME_DIFFICULTIES, difficultyLabel } from '@dnd/game-core/game/difficulty';
    import type { GameDifficulty } from '@dnd/game-core/types';
    import {
        CONFIGURABLE_NARRATIVE_MODELS,
        DEFAULT_CONFIGURABLE_NARRATIVE_MODEL
    } from '@dnd/game-core/display/chat/configureNarrativeModels';

    let { data } = $props();

    const storage = createClientStorage({ prefix: 'dnd_' });

    const scenarios = listScenarios();

    let playerName = $state('');
    let characterName = $state('');
    let selectedRace: CharacterRace = $state('Human');
    let selectedClass: CharacterClass = $state('Fighter');
    let selectedGender: CharacterGender = $state('Male');
    let maxPlayers = $state(DEFAULT_MAX_PLAYERS);
    let scenarioId = $state(defaultScenarioId);
    let difficulty: GameDifficulty = $state(DEFAULT_GAME_DIFFICULTY);
    let narrativeModel = $state(DEFAULT_CONFIGURABLE_NARRATIVE_MODEL);
    let consistentSceneImages = $state(false);
    let largeSceneImages = $state(false);
    let creating = $state(false);
    let error = $state<string | null>(null);
    let showCharacterImagesModal = $state(false);
    let activeTab = $state<'basic' | 'advanced'>('basic');
    let difficultyOpen = $state(false);
    let characterArtOpen = $state(false);
    let apiModelOpen = $state(false);

    const allowedClasses = $derived(allowedClassesForRace(selectedRace));

    $effect(() => {
        if (!allowedClasses.includes(selectedClass)) {
            selectedClass = allowedClasses[0] ?? 'Fighter';
        }
    });

    $effect(() => {
        if (!consistentSceneImages) {
            largeSceneImages = false;
        }
    });

    $effect(() => {
        const name = storage.loadPlayerName()?.trim();
        if (!name) {
            goto('/');
            return;
        }
        if (!data.hostEmail) {
            goto('/login?next=/configure');
            return;
        }
        playerName = name;
        characterName = name;
    });

    async function createGame() {
        creating = true;
        error = null;
        try {
            const claimId = crypto.randomUUID();
            const request = buildCreateGameRequest(
                {
                    playerName,
                    characterName,
                    selectedRace,
                    selectedClass,
                    selectedGender,
                    maxPlayers,
                    scenarioId,
                    difficulty,
                    consistentSceneImages,
                    largeSceneImages,
                    narrativeModel
                },
                claimId
            );
            maxPlayers = request.maxPlayers;
            const result = await GameApiClient.createGame(request);
            storage.saveGameCreator(result.gameId, {
                playerId: String(result.playerSlotIndex),
                playerSlotIndex: result.playerSlotIndex,
                playerName: request.characterName,
                claimId: result.claimId
            });
            await goto(`/game/${result.gameId}`);
        } catch (e) {
            error = e instanceof Error ? e.message : 'Failed to create game';
        } finally {
            creating = false;
        }
    }
</script>

<main class="configure-page">
    <header class="configure-header">
        <h1>New adventure</h1>
        {#if data.hostEmail}
            <p class="configure-host">Hosting as {data.hostEmail}</p>
        {/if}
    </header>

    <Panel variant="dark" size="md" customClass="configure-panel">
        <div class="tab-list" role="tablist" aria-label="Game configuration">
            <button
                type="button"
                role="tab"
                id="configure-tab-basic"
                aria-selected={activeTab === 'basic'}
                aria-controls="configure-panel-basic"
                class="tab-btn"
                class:active={activeTab === 'basic'}
                onclick={() => (activeTab = 'basic')}
            >
                Basic
            </button>
            <button
                type="button"
                role="tab"
                id="configure-tab-advanced"
                aria-selected={activeTab === 'advanced'}
                aria-controls="configure-panel-advanced"
                class="tab-btn"
                class:active={activeTab === 'advanced'}
                onclick={() => (activeTab = 'advanced')}
            >
                Advanced
            </button>
        </div>

        {#if activeTab === 'basic'}
            <div
                id="configure-panel-basic"
                role="tabpanel"
                aria-labelledby="configure-tab-basic"
                class="tab-panel"
            >
                <p class="hint">
                    Pick a scenario and how many adventurers can join your table (including you).
                </p>

                <label for="dnd-scenario">Scenario</label>
                <select id="dnd-scenario" bind:value={scenarioId}>
                    {#each scenarios as s (s.id)}
                        <option value={s.id}>{s.title}</option>
                    {/each}
                </select>

                <label for="dnd-character-name">Character name</label>
                <input id="dnd-character-name" type="text" bind:value={characterName} />

                <div class="character-grid">
                    <label for="dnd-race" class="character-field-label">Race</label>
                    <label for="dnd-class" class="character-field-label">Class</label>
                    <label for="dnd-gender" class="character-field-label">Gender</label>
                    <span class="character-portrait-gap" aria-hidden="true"></span>

                    <select id="dnd-race" bind:value={selectedRace}>
                        {#each CHARACTER_RACES as race}
                            <option value={race}>{race}</option>
                        {/each}
                    </select>
                    <select id="dnd-class" bind:value={selectedClass}>
                        {#each allowedClasses as charClass}
                            <option value={charClass}>{charClass}</option>
                        {/each}
                    </select>
                    <select id="dnd-gender" bind:value={selectedGender}>
                        {#each CHARACTER_GENDERS as gender}
                            <option value={gender}>{gender}</option>
                        {/each}
                    </select>
                    <div class="character-portrait-slot">
                        <CharacterPortrait
                            race={selectedRace}
                            charClass={selectedClass}
                            gender={selectedGender}
                            characterName={characterName}
                        />
                    </div>
                </div>

                <label for="dnd-max-players">Player seats</label>
                <input
                    id="dnd-max-players"
                    type="number"
                    bind:value={maxPlayers}
                    min={MIN_PLAYERS}
                    max={MAX_PLAYERS}
                />
            </div>
        {:else}
            <div
                id="configure-panel-advanced"
                role="tabpanel"
                aria-labelledby="configure-tab-advanced"
                class="tab-panel"
            >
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

                <details class="expandable-section" bind:open={characterArtOpen}>
                    <summary class="expandable-summary">Character art config</summary>
                    <div class="subsection expandable-body">
                        <label for="dnd-consistent-scene-images">Consistent character art</label>
                        <div class="checkbox-field">
                            <input
                                id="dnd-consistent-scene-images"
                                type="checkbox"
                                bind:checked={consistentSceneImages}
                            />
                            <p class="checkbox-hint">
                                Flux 2 + dedicated reference sheets for stable PC and creature looks. First
                                appearance of each character or creature adds an extra image generation step
                                (slower, higher cost).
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
                                Default is 512×512. Only applies when consistent art is enabled (~4× output
                                cost).
                            </p>
                        </div>
                    </div>
                </details>

                <section class="media-section">
                    <h2 class="subsection-title">Media</h2>
                    <div class="media-buttons">
                        <MetricTooltip text="Preview all race/class/gender portrait sheets">
                            <button
                                type="button"
                                class="media-btn"
                                onclick={() => (showCharacterImagesModal = true)}
                            >
                                Character images
                            </button>
                        </MetricTooltip>
                    </div>
                </section>

                <details class="expandable-section" bind:open={apiModelOpen}>
                    <summary class="expandable-summary">API model</summary>
                    <fieldset class="radio-fieldset expandable-body" aria-label="API model">
                        {#each CONFIGURABLE_NARRATIVE_MODELS as model (model.id)}
                            <label class="radio-option">
                                <input
                                    type="radio"
                                    name="dnd-narrative-model"
                                    value={model.id}
                                    bind:group={narrativeModel}
                                />
                                <span class="radio-name">{model.label}</span>
                                <span class="radio-hint">{model.hint}</span>
                            </label>
                        {/each}
                    </fieldset>
                </details>
            </div>
        {/if}

        {#if error}
            <p class="err">{error}</p>
        {/if}

        <div class="actions">
            <Button variant="ghost" onclick={() => goto('/')}>Cancel</Button>
            <Button variant="primary" onclick={createGame} disabled={creating}>
                {creating ? 'Creating…' : 'Create game'}
            </Button>
        </div>
    </Panel>
</main>

{#if showCharacterImagesModal}
    <CharacterImagesModal
        isOpen={showCharacterImagesModal}
        onclose={() => (showCharacterImagesModal = false)}
    />
{/if}

<style>
    .configure-page {
        min-height: 100vh;
        padding: 1.25rem;
        max-width: 38rem;
        margin: 0 auto;
        color: #f5f5f4;
    }
    .configure-header {
        margin-bottom: 1.25rem;
    }
    .configure-header h1 {
        margin: 0;
        font-size: 1.35rem;
        color: #fde68a;
    }
    .configure-host {
        margin: 0.2rem 0 0;
        font-size: 0.85rem;
        color: #a8a29e;
    }
    :global(.configure-panel) {
        display: flex;
        flex-direction: column;
        gap: 0.65rem;
    }
    .tab-list {
        display: flex;
        gap: 0.35rem;
        border-bottom: 1px solid #44403c;
        padding-bottom: 0.25rem;
    }
    .tab-btn {
        flex: 1;
        padding: 0.4rem 0.55rem;
        font-size: 0.85rem;
        font-weight: 500;
        color: #a8a29e;
        border: 1px solid transparent;
        border-bottom: none;
        border-radius: 0.375rem 0.375rem 0 0;
        background: transparent;
        cursor: pointer;
    }
    .tab-btn:hover {
        color: #e7e5e4;
        background: rgba(41, 37, 36, 0.6);
    }
    .tab-btn.active {
        color: #fde68a;
        border-color: #44403c;
        background: #292524;
    }
    .tab-panel {
        display: flex;
        flex-direction: column;
        gap: 0.65rem;
    }
    .hint {
        margin: 0;
        font-size: 0.85rem;
        line-height: 1.45;
        color: #a8a29e;
    }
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
    .character-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr)) auto;
        grid-template-rows: auto auto;
        column-gap: 0.65rem;
        row-gap: 0.35rem;
        align-items: center;
    }
    .character-field-label {
        display: block;
        margin: 0;
        font-size: 0.8rem;
        color: #a8a29e;
    }
    .character-portrait-gap {
        grid-column: 4;
        grid-row: 1;
    }
    .character-portrait-slot {
        grid-column: 4;
        grid-row: 2;
        display: flex;
        align-items: center;
        justify-content: flex-start;
    }
    .character-grid select {
        width: 100%;
        min-width: 0;
    }
    select,
    input[type='text'],
    input[type='number'] {
        padding: 0.45rem 0.55rem;
        border-radius: 0.375rem;
        border: 1px solid #57534e;
        background: #292524;
        color: #fafaf9;
    }
    .err {
        margin: 0;
        font-size: 0.85rem;
        color: #f87171;
    }
    .actions {
        display: flex;
        justify-content: flex-end;
        gap: 0.5rem;
        flex-wrap: wrap;
        margin-top: 0.35rem;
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
