<script lang="ts">
    import { MetricTooltip } from 'shared-ui';
    import { CHARACTER_GENDERS, CHARACTER_RACES } from '@dnd/game-core/character/characterOptions';
    import type { CharacterClass, CharacterGender, CharacterRace } from '@dnd/game-core/character/characterOptions';
    import {
        classCreationTooltip,
        genderCreationTooltip,
        raceCreationTooltip
    } from '@dnd/game-core/character/creation/creationTooltips';
    import CharacterPortrait from './CharacterPortrait.svelte';

    let {
        selectedRace = $bindable(),
        selectedClass = $bindable(),
        selectedGender = $bindable(),
        allowedClasses,
        characterName,
        tooltipPlacement = 'top',
        raceSelectId = 'dnd-race',
        classSelectId = 'dnd-class',
        genderSelectId = 'dnd-gender',
        selectClass = ''
    }: {
        selectedRace: CharacterRace;
        selectedClass: CharacterClass;
        selectedGender: CharacterGender;
        allowedClasses: CharacterClass[];
        characterName: string;
        tooltipPlacement?: 'top' | 'bottom';
        raceSelectId?: string;
        classSelectId?: string;
        genderSelectId?: string;
        /** Extra class on each select (e.g. join dialog "select"). */
        selectClass?: string;
    } = $props();

    const raceTooltip = $derived(raceCreationTooltip(selectedRace));
    const classTooltip = $derived(classCreationTooltip(selectedClass));
    const genderTooltip = $derived(genderCreationTooltip(selectedGender));
</script>

<div class="character-grid">
    <div class="character-field-header">
        <label for={raceSelectId} class="character-field-label">Race</label>
        <MetricTooltip text={raceTooltip} placement={tooltipPlacement}>
            <span class="info-icon" aria-hidden="true">i</span>
        </MetricTooltip>
    </div>
    <div class="character-field-header">
        <label for={classSelectId} class="character-field-label">Class</label>
        <MetricTooltip text={classTooltip} placement={tooltipPlacement}>
            <span class="info-icon" aria-hidden="true">i</span>
        </MetricTooltip>
    </div>
    <div class="character-field-header">
        <label for={genderSelectId} class="character-field-label">Gender</label>
        <MetricTooltip text={genderTooltip} placement={tooltipPlacement}>
            <span class="info-icon" aria-hidden="true">i</span>
        </MetricTooltip>
    </div>
    <span class="character-portrait-gap" aria-hidden="true"></span>

    <select id={raceSelectId} class={selectClass} bind:value={selectedRace}>
        {#each CHARACTER_RACES as race}
            <option value={race}>{race}</option>
        {/each}
    </select>
    <select id={classSelectId} class={selectClass} bind:value={selectedClass}>
        {#each allowedClasses as charClass}
            <option value={charClass}>{charClass}</option>
        {/each}
    </select>
    <select id={genderSelectId} class={selectClass} bind:value={selectedGender}>
        {#each CHARACTER_GENDERS as gender}
            <option value={gender}>{gender}</option>
        {/each}
    </select>
    <div class="character-portrait-slot">
        <CharacterPortrait race={selectedRace} charClass={selectedClass} gender={selectedGender} {characterName} />
    </div>
</div>

<style>
    .character-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr)) auto;
        grid-template-rows: auto auto;
        column-gap: 0.65rem;
        row-gap: 0.35rem;
        align-items: center;
    }
    .character-field-header {
        display: flex;
        align-items: center;
        gap: 0.35rem;
        min-width: 0;
    }
    .character-field-header :global(.metric-tooltip-container) {
        flex-shrink: 0;
    }
    .info-icon {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 1rem;
        height: 1rem;
        border-radius: 9999px;
        border: 1px solid #78716c;
        color: #a8a29e;
        font-size: 0.65rem;
        font-weight: 700;
        font-style: italic;
        line-height: 1;
        font-family: Georgia, 'Times New Roman', serif;
    }
    :global(.metric-tooltip-trigger:hover) .info-icon,
    :global(.metric-tooltip-trigger:focus-visible) .info-icon {
        border-color: #d97706;
        color: #fbbf24;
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
    .character-grid :global(select) {
        width: 100%;
        min-width: 0;
        padding: 0.45rem 0.55rem;
        border-radius: 0.375rem;
        border: 1px solid #57534e;
        background: #292524;
        color: #fafaf9;
        font-family: inherit;
    }
</style>
