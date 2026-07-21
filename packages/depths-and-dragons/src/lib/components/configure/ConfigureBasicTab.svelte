<script lang="ts">
    import { listScenarios } from '@dnd/game-core/scenario/scenarios';
    import { MIN_PLAYERS, MAX_PLAYERS } from '@dnd/game-core/player/limits';
    import type { CharacterClass, CharacterGender, CharacterRace } from '@dnd/game-core/character/characterOptions';
    import CharacterIdentityFields from '$lib/components/character/CharacterIdentityFields.svelte';
    import { PLAYER_NAME_MAX_LENGTH } from 'multiplayer-framework/shared';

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

<p class="hint">Pick a scenario and how many adventurers can join your table (including you).</p>

<label for="dnd-scenario">Scenario</label>
<select id="dnd-scenario" bind:value={scenarioId}>
    {#each scenarios as s (s.id)}
        <option value={s.id}>{s.title}</option>
    {/each}
</select>

<label for="dnd-character-name">Character name</label>
<input id="dnd-character-name" type="text" bind:value={characterName} maxlength={PLAYER_NAME_MAX_LENGTH} />

<CharacterIdentityFields
    bind:selectedRace
    bind:selectedClass
    bind:selectedGender
    {allowedClasses}
    {characterName}
/>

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
