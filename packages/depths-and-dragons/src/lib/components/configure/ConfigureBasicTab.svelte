<script lang="ts">
    import { listScenarios } from '@dnd/game-core/scenario/scenarios';
    import { MIN_PLAYERS, MAX_PLAYERS } from '@dnd/game-core/player/limits';
    import { CHARACTER_GENDERS, CHARACTER_RACES } from '@dnd/game-core/character/characterOptions';
    import type { CharacterClass, CharacterGender, CharacterRace } from '@dnd/game-core/character/characterOptions';
    import CharacterPortrait from '$lib/components/character/CharacterPortrait.svelte';

    let {
        scenarioId = $bindable(),
        characterName = $bindable(),
        selectedRace = $bindable(),
        selectedClass = $bindable(),
        selectedGender = $bindable(),
        maxPlayers = $bindable(),
        allowedClasses
    }: {
        scenarioId: string;
        characterName: string;
        selectedRace: CharacterRace;
        selectedClass: CharacterClass;
        selectedGender: CharacterGender;
        maxPlayers: number;
        allowedClasses: CharacterClass[];
    } = $props();

    const scenarios = listScenarios();
</script>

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
            {characterName}
        />
    </div>
</div>

<label for="dnd-max-players">Player seats</label>
<input id="dnd-max-players" type="number" bind:value={maxPlayers} min={MIN_PLAYERS} max={MAX_PLAYERS} />

<style>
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
</style>
