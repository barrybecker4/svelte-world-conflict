<script lang="ts">
    import { PLAYER_NAME_MAX_LENGTH } from 'multiplayer-framework/shared';

    interface Props {
        playerName: string;
        onNameChange: (name: string) => void;
        placeholder?: string;
        maxlength?: number;
    }

    let {
        playerName,
        onNameChange,
        placeholder = 'Enter your name',
        maxlength = PLAYER_NAME_MAX_LENGTH
    }: Props = $props();

    let isEditing = $state(false);
    let editingName = $state('');
    let nameInputElement = $state<HTMLInputElement | undefined>(undefined);

    function startEditing() {
        isEditing = true;
        editingName = playerName;
        setTimeout(() => nameInputElement?.focus(), 0);
    }

    function cancelEditing() {
        isEditing = false;
        editingName = '';
    }

    function saveEdit() {
        const trimmedName = editingName.trim();
        if (trimmedName && trimmedName !== playerName) {
            onNameChange(trimmedName);
        }
        isEditing = false;
        editingName = '';
    }

    function handleKeydown(event: KeyboardEvent) {
        if (event.key === 'Enter') {
            event.preventDefault();
            saveEdit();
        } else if (event.key === 'Escape') {
            event.preventDefault();
            cancelEditing();
        }
    }
</script>

{#if isEditing}
    <input
        bind:this={nameInputElement}
        bind:value={editingName}
        onblur={saveEdit}
        onkeydown={handleKeydown}
        class="name-edit-input"
        type="text"
        {maxlength}
        {placeholder}
    />
{:else}
    <span
        class="player-name-display"
        onclick={startEditing}
        onkeydown={e => e.key === 'Enter' && startEditing()}
        role="button"
        tabindex="0"
        title="Click to edit your name"
    >
        {playerName}
    </span>
{/if}

<style>
    .player-name-display {
        color: var(--game-accent-soft);
        font-weight: 600;
        cursor: pointer;
        padding: 2px 0;
        border-radius: 4px;
        transition: background-color 0.2s;
        display: inline-block;
    }

    .player-name-display:hover {
        background: rgba(168, 85, 247, 0.2);
    }

    .name-edit-input {
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid var(--game-accent);
        border-radius: 4px;
        color: #e5e7eb;
        padding: 4px 8px;
        font-size: inherit;
        font-family: inherit;
        min-width: 100px;
        text-align: center;
    }

    .name-edit-input:focus {
        outline: none;
        border-color: var(--game-accent-soft);
        background: rgba(0, 0, 0, 0.4);
    }
</style>
