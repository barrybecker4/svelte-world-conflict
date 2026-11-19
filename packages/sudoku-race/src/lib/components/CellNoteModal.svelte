<script lang="ts">
    import { Button, Modal } from 'shared-ui';
    import { CELL_NOTE_MAX_LENGTH } from '#lib/client/cellNotesStorage.js';

    interface Props {
        isOpen: boolean;
        initialText?: string;
        row: number;
        col: number;
        onSave: (text: string) => void;
        onClear: () => void;
        onClose: () => void;
    }

    let { isOpen, initialText = '', row, col, onSave, onClear, onClose }: Props = $props();

    let draft = $state('');

    $effect(() => {
        if (isOpen) {
            draft = initialText;
        }
    });

    function handleSave() {
        onSave(draft);
    }

    function handleClear() {
        onClear();
    }
</script>

<Modal
    {isOpen}
    title="Cell note"
    width="22rem"
    height="auto"
    onclose={onClose}
    customClass="cell-note-modal"
>
    <p class="hint">Private note for row {row + 1}, column {col + 1}. Only you can see this.</p>
    <label class="field">
        <span class="sr-only">Note text</span>
        <textarea
            class="note-input"
            bind:value={draft}
            maxlength={CELL_NOTE_MAX_LENGTH}
            rows="3"
            placeholder="e.g. 2, 4, or 6"
            data-testid="cell-note-input"
        ></textarea>
        <span class="char-count">{draft.length}/{CELL_NOTE_MAX_LENGTH}</span>
    </label>

    {#snippet footer()}
        <div class="actions">
            <Button variant="ghost" size="sm" onclick={handleClear} data-testid="cell-note-clear">Clear</Button>
            <div class="actions-end">
                <Button variant="ghost" size="sm" onclick={onClose}>Cancel</Button>
                <Button variant="primary" size="sm" onclick={handleSave} data-testid="cell-note-save">Save</Button>
            </div>
        </div>
    {/snippet}
</Modal>

<style>
    .hint {
        margin: 0 0 0.75rem;
        font-size: 0.8125rem;
        color: var(--color-text-muted, #9ca3af);
    }

    .field {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
    }

    .note-input {
        width: 100%;
        resize: vertical;
        min-height: 4.5rem;
        border-radius: 0.375rem;
        border: 1px solid var(--color-border, #374151);
        background: var(--color-surface, #18181b);
        color: var(--color-text, #f4f4f5);
        padding: 0.5rem 0.65rem;
        font-size: 0.9375rem;
        box-sizing: border-box;
    }

    .note-input:focus-visible {
        outline: 2px solid var(--game-accent-primary, #34d399);
        outline-offset: 1px;
    }

    .char-count {
        align-self: flex-end;
        font-size: 0.75rem;
        color: var(--color-text-muted, #9ca3af);
        font-variant-numeric: tabular-nums;
    }

    .actions {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        width: 100%;
    }

    .actions-end {
        display: flex;
        gap: 0.5rem;
    }

    .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
    }
</style>
