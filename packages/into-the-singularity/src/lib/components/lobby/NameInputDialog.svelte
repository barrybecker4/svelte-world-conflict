<script lang="ts">
    import { onMount } from 'svelte';
    import { BackToGamesLink } from 'shared-ui';
    import { PLAYER_NAME_MAX_LENGTH } from 'multiplayer-framework/shared';

    interface Props {
        playerName: string;
        onSubmit: (name: string) => void;
    }

    let { playerName = $bindable(), onSubmit }: Props = $props();

    let nameInput: HTMLInputElement;

    onMount(() => {
        if (nameInput) {
            nameInput.focus();
        }
    });
</script>

<div class="name-input-overlay">
    <BackToGamesLink variant="overlay" />
    <div class="name-input-container">
        <h2>Enter Your Name</h2>
        <form
            onsubmit={e => {
                e.preventDefault();
                onSubmit(playerName);
            }}
            class="name-form"
        >
            <input
                type="text"
                bind:value={playerName}
                bind:this={nameInput}
                placeholder="Your name"
                class="name-input"
                data-testid="player-name-input"
                maxlength={PLAYER_NAME_MAX_LENGTH}
                required
            />
            <button type="submit" class="submit-btn" data-testid="player-name-submit">Continue</button>
        </form>
    </div>
</div>

<style>
    .name-input-overlay {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: linear-gradient(135deg, #0f0f1a 0%, #1a1a2e 100%);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 1000;
    }

    .name-input-container {
        background: linear-gradient(145deg, #1e1e2e, #2a2a3e);
        border: 2px solid #4c1d95;
        border-radius: 16px;
        padding: 2rem;
        min-width: 300px;
    }

    .name-input-container h2 {
        margin: 0 0 1.5rem;
        color: #a78bfa;
        text-align: center;
    }

    .name-form {
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }

    .name-input {
        padding: 0.75rem;
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid #4b5563;
        border-radius: 8px;
        color: #e5e7eb;
        font-size: 1rem;
    }

    .name-input:focus {
        outline: none;
        border-color: #a855f7;
    }

    .submit-btn {
        padding: 0.75rem;
        background: linear-gradient(135deg, #7c3aed, #a855f7);
        border: none;
        border-radius: 8px;
        color: white;
        font-weight: 600;
        cursor: pointer;
    }

    .submit-btn:hover {
        background: linear-gradient(135deg, #6d28d9, #9333ea);
    }
</style>
