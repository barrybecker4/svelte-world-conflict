<script lang="ts">
    import { Button } from 'shared-ui';

    interface Props {
        words: string[];
        draft?: string;
        disabled?: boolean;
        /** Return false to restore the word into the input after a failed submit. */
        onsubmit: (word: string) => boolean | void | Promise<boolean | void>;
        ondraftinput?: () => void;
        lastError?: string | null;
    }

    let { words, draft = $bindable(''), disabled = false, onsubmit, ondraftinput, lastError = null }: Props = $props();

    async function handleSubmit(e: Event) {
        e.preventDefault();
        const word = draft.trim();
        if (!word || disabled) return;
        draft = '';
        try {
            const ok = await onsubmit(word);
            if (ok === false && !draft.trim()) {
                draft = word;
            }
        } catch {
            if (!draft.trim()) {
                draft = word;
            }
        }
    }
</script>

<div class="word-panel">
    <form class="word-entry" onsubmit={handleSubmit}>
        <label class="sr-only" for="word-input">Enter a word</label>
        <input
            id="word-input"
            type="text"
            autocomplete="off"
            autocapitalize="characters"
            spellcheck="false"
            placeholder="Drag, tap, or type…"
            bind:value={draft}
            oninput={() => ondraftinput?.()}
            {disabled}
            data-testid="word-input"
        />
        <Button variant="primary" type="submit" {disabled} data-testid="word-submit">Add</Button>
    </form>

    {#if lastError}
        <p class="error" data-testid="word-error">{lastError}</p>
    {/if}

    {#if words.length > 0}
        <div class="word-list" data-testid="my-words">
            <h3>My words ({words.length})</h3>
            <ul>
                {#each words as word}
                    <li>{word}</li>
                {/each}
            </ul>
        </div>
    {/if}
</div>

<style>
    .word-panel {
        width: 100%;
        min-width: 0;
        flex-shrink: 0;
    }

    .word-entry {
        display: flex;
        gap: 0.5rem;
        margin-top: 0;
        width: 100%;
        min-width: 0;
        flex-shrink: 0;
    }

    .word-entry input {
        flex: 1;
        min-width: 0;
        min-height: 2.75rem;
        padding: 0.5rem 0.75rem;
        border-radius: 0.5rem;
        border: 1px solid #3f3f46;
        background: #18181b;
        color: #fafafa;
        font-size: 1rem;
    }

    .word-entry :global(.btn-base) {
        flex-shrink: 0;
    }

    .word-entry input:focus-visible {
        outline: 2px solid var(--game-accent-primary, #a78bfa);
        outline-offset: 2px;
    }

    .error {
        margin-top: 0.5rem;
        color: #f87171;
        font-size: 1rem;
    }

    .word-list {
        margin-top: 1rem;
        min-width: 0;
        overflow-wrap: anywhere;
    }

    @media (min-width: 1025px) {
        .word-list {
            margin-top: 1.25rem;
            padding: 1rem;
            border-radius: 0.75rem;
            border: 1px solid #3f3f46;
            background: rgba(24, 24, 27, 0.6);
        }

        .word-list h3 {
            margin-bottom: 0.75rem;
        }
    }

    .word-list h3 {
        font-size: 1rem;
        color: #a1a1aa;
        margin-bottom: 0.5rem;
    }

    .word-list ul {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem 0.75rem;
        list-style: none;
        padding: 0;
        margin: 0;
    }

    .word-list li {
        font-family: ui-monospace, monospace;
        font-size: 1.0625rem;
    }

    .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        border: 0;
    }
</style>
