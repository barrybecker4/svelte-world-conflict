<script lang="ts">
    import { Modal } from 'shared-ui';
    import type { PlayerSetup } from '@dnd/game-core/types';
    import type { CharacterClass, CharacterGender, CharacterRace } from '@dnd/game-core/character/characterOptions';
    import { CHARACTER_GENDERS, CHARACTER_RACES } from '@dnd/game-core/character/characterOptions';
    import { allowedClassesForRace } from '@dnd/game-core/character/raceClassRestrictions';
    import CharacterPortrait from '../character/CharacterPortrait.svelte';

    interface Props {
        isOpen?: boolean;
        playerName?: string;
        onsubmit?: (setup: PlayerSetup) => void;
        onclose?: () => void;
    }

    let { isOpen = false, playerName = '', onsubmit, onclose }: Props = $props();

    let characterNameInput: HTMLInputElement;

    let characterName = $state('');
    let selectedRace: CharacterRace = $state('Human');
    let selectedClass: CharacterClass = $state('Fighter');
    let selectedGender: CharacterGender = $state('Male');
    let error: string | null = $state(null);

    const allowedClasses = $derived(allowedClassesForRace(selectedRace));

    $effect(() => {
        if (!allowedClasses.includes(selectedClass)) {
            selectedClass = allowedClasses[0] ?? 'Fighter';
        }
    });

    $effect(() => {
        if (isOpen && characterNameInput) {
            setTimeout(() => characterNameInput.focus(), 0);
        }
    });

    $effect(() => {
        if (isOpen && playerName) {
            characterName = playerName;
        }
    });

    function handleSubmit() {
        error = null;
        if (!characterName.trim()) {
            error = 'Character name is required';
            return;
        }
        onsubmit?.({
            characterName: characterName.trim(),
            race: selectedRace,
            charClass: selectedClass,
            gender: selectedGender
        });
    }

    function handleCancel() {
        error = null;
        onclose?.();
    }

    function handleKeydown(event: KeyboardEvent) {
        if (event.key === 'Enter' && (event.target as HTMLElement).tagName !== 'TEXTAREA') {
            event.preventDefault();
            handleSubmit();
        }
    }
</script>

<svelte:window onkeydown={handleKeydown} />

<Modal isOpen={isOpen} title="Join adventure — create your character" width="580px" onclose={handleCancel}>
    <div class="join-dialog-content">
        {#if error}
            <div class="error-message">{error}</div>
        {/if}

        <form
            onsubmit={(e) => {
                e.preventDefault();
                handleSubmit();
            }}
            class="join-form"
        >
            <div class="form-group">
                <label for="characterName">Character name</label>
                <input
                    id="characterName"
                    type="text"
                    bind:value={characterName}
                    bind:this={characterNameInput}
                    placeholder="Adventurer name"
                    class="input"
                    required
                />
            </div>

            <div class="character-grid">
                <label for="race" class="character-field-label">Race</label>
                <label for="charClass" class="character-field-label">Class</label>
                <label for="gender" class="character-field-label">Gender</label>
                <span class="character-portrait-gap" aria-hidden="true"></span>

                <select id="race" bind:value={selectedRace} class="select">
                    {#each CHARACTER_RACES as race}
                        <option value={race}>{race}</option>
                    {/each}
                </select>
                <select id="charClass" bind:value={selectedClass} class="select">
                    {#each allowedClasses as charClass}
                        <option value={charClass}>{charClass}</option>
                    {/each}
                </select>
                <select id="gender" bind:value={selectedGender} class="select">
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

            <div class="form-actions">
                <button type="button" class="btn btn-cancel" onclick={handleCancel}>Cancel</button>
                <button type="submit" class="btn btn-submit">Join game</button>
            </div>
        </form>
    </div>
</Modal>

<style>
    .join-dialog-content {
        padding: 1.5rem;
        color: #f5f5f4;
    }

    .error-message {
        background: rgba(239, 68, 68, 0.12);
        border: 1px solid #ef4444;
        padding: 0.75rem;
        border-radius: 8px;
        color: #fca5a5;
        margin-bottom: 1rem;
    }

    .join-form {
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }

    .form-group {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }

    .character-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr)) auto;
        grid-template-rows: auto auto;
        column-gap: 1rem;
        row-gap: 0.5rem;
        align-items: center;
    }

    .character-field-label {
        display: block;
        margin: 0;
        font-size: 0.875rem;
        font-weight: 500;
        color: #d6d3d1;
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

    .character-grid .select {
        width: 100%;
        min-width: 0;
    }

    label {
        font-size: 0.875rem;
        font-weight: 500;
        color: #d6d3d1;
    }

    .input,
    .select {
        padding: 0.75rem;
        background: rgba(0, 0, 0, 0.35);
        border: 1px solid #57534e;
        border-radius: 8px;
        color: #fafaf9;
        font-size: 1rem;
        font-family: inherit;
    }

    .input:focus,
    .select:focus {
        outline: none;
        border-color: #d97706;
    }

    .select {
        cursor: pointer;
    }

    .form-actions {
        display: flex;
        gap: 1rem;
        justify-content: flex-end;
        margin-top: 0.5rem;
    }

    .btn {
        padding: 0.75rem 1.5rem;
        border: none;
        border-radius: 8px;
        font-size: 1rem;
        font-weight: 600;
        cursor: pointer;
    }

    .btn-cancel {
        background: rgba(87, 83, 78, 0.35);
        color: #e7e5e4;
        border: 1px solid #57534e;
    }

    .btn-cancel:hover {
        background: rgba(87, 83, 78, 0.55);
    }

    .btn-submit {
        background: linear-gradient(135deg, #b45309, #d97706);
        color: #fffbeb;
    }

    .btn-submit:hover {
        background: linear-gradient(135deg, #92400e, #b45309);
    }
</style>
