<script lang="ts">
    import { clampFieldValue } from './clampField.js';

    interface Props {
        label: string;
        min: number;
        max: number;
        value: number;
        testid?: string;
    }

    let { label, min, max, value = $bindable(), testid }: Props = $props();

    let note = $state<string | null>(null);
    const noteId = $props.id();

    function commit() {
        const result = clampFieldValue(value, min, max);
        value = result.value;
        note = result.note;
    }
</script>

<label>
    {label} ({min}–{max})
    <input
        type="number"
        {min}
        {max}
        bind:value
        onblur={commit}
        onchange={commit}
        oninput={() => (note = null)}
        aria-describedby={note ? noteId : undefined}
        data-testid={testid}
    />
    {#if note}
        <span class="note" id={noteId} role="status">{note}</span>
    {/if}
</label>

<style>
    label {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        font-size: 0.85rem;
        color: #cbd5e1;
    }
    input {
        background: rgb(15 23 42);
        border: 1px solid rgb(148 163 184 / 0.35);
        border-radius: 0.35rem;
        padding: 0.35rem 0.5rem;
        color: inherit;
    }
    .note {
        font-size: 0.75rem;
        color: #fbbf24;
    }
</style>
