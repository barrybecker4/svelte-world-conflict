<script lang="ts">
    import { goto } from '$app/navigation';
    import { Button, Panel } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { defaultScenarioId } from '@dnd/game-core/scenario/scenarios';
    import { MIN_PLAYERS } from '@dnd/game-core/player/limits';
    import type { CharacterClass, CharacterGender, CharacterRace } from '@dnd/game-core/character/characterOptions';
    import { allowedClassesForRace } from '@dnd/game-core/character/raceClassRestrictions';
    import CharacterImagesModal from '$lib/components/configure/CharacterImagesModal.svelte';
    import ConfigureBasicTab from '$lib/components/configure/ConfigureBasicTab.svelte';
    import ConfigureAdvancedTab from '$lib/components/configure/ConfigureAdvancedTab.svelte';
    import { DEFAULT_GAME_DIFFICULTY } from '@dnd/game-core/game/difficulty';
    import { DEFAULT_NARRATIVE_VERBOSITY } from '@dnd/game-core/game/narrativeVerbosity';
    import type { GameDifficulty, NarrativeVerbosity } from '@dnd/game-core/types';
    import { DEFAULT_CONFIGURABLE_NARRATIVE_MODEL } from '@dnd/game-core/display/chat/configureNarrativeModels';
    import { createGameAndNavigate, getCreateGameErrorMessage } from '$lib/client/configure/createGameAndNavigate';

    let { data } = $props();

    const storage = createClientStorage({ prefix: 'dnd_' });

    let playerName = $state('');
    let characterName = $state('');
    let selectedRace: CharacterRace = $state('Human');
    let selectedClass: CharacterClass = $state('Fighter');
    let selectedGender: CharacterGender = $state('Male');
    // Default to a solo adventure so a single player can start immediately
    let maxPlayers = $state(MIN_PLAYERS);
    let scenarioId = $state(defaultScenarioId);
    let difficulty: GameDifficulty = $state(DEFAULT_GAME_DIFFICULTY);
    let narrativeVerbosity: NarrativeVerbosity = $state(DEFAULT_NARRATIVE_VERBOSITY);
    let narrativeModel = $state(DEFAULT_CONFIGURABLE_NARRATIVE_MODEL);
    let consistentSceneImages = $state(false);
    let largeSceneImages = $state(false);
    let creating = $state(false);
    let error = $state<string | null>(null);
    let showCharacterImagesModal = $state(false);
    let activeTab = $state<'basic' | 'advanced'>('basic');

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
        playerName = name;
        characterName = name;
    });

    async function createGame() {
        creating = true;
        error = null;
        try {
            await createGameAndNavigate(
                {
                    playerName,
                    characterName,
                    selectedRace,
                    selectedClass,
                    selectedGender,
                    maxPlayers,
                    scenarioId,
                    difficulty,
                    narrativeVerbosity,
                    consistentSceneImages,
                    largeSceneImages,
                    narrativeModel
                },
                crypto.randomUUID()
            );
        } catch (e) {
            error = getCreateGameErrorMessage(e);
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
                <ConfigureBasicTab
                    bind:scenarioId
                    bind:characterName
                    bind:selectedRace
                    bind:selectedClass
                    bind:selectedGender
                    bind:maxPlayers
                    {allowedClasses}
                />
            </div>
        {:else}
            <div
                id="configure-panel-advanced"
                role="tabpanel"
                aria-labelledby="configure-tab-advanced"
                class="tab-panel"
            >
                <ConfigureAdvancedTab
                    bind:difficulty
                    bind:narrativeVerbosity
                    bind:consistentSceneImages
                    bind:largeSceneImages
                    bind:narrativeModel
                    onOpenCharacterImages={() => (showCharacterImagesModal = true)}
                />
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
</style>
