<script lang="ts">
    import type { SubSkill } from '@mastery-quest/game-core/types';
    import { Button } from 'shared-ui';

    interface Props {
        subSkills: SubSkill[];
        onConfirm: (skills: SubSkill[]) => void;
        onRegenerate: () => void;
        loading?: boolean;
    }

    let { subSkills = $bindable(), onConfirm, onRegenerate, loading = false }: Props = $props();

    let editing = $state<number | null>(null);
    let editName = $state('');
    let editDesc = $state('');

    function startEdit(idx: number) {
        editing = idx;
        editName = subSkills[idx]!.name;
        editDesc = subSkills[idx]!.description;
    }

    function saveEdit() {
        if (editing == null) return;
        subSkills[editing] = { ...subSkills[editing]!, name: editName.trim(), description: editDesc.trim() };
        editing = null;
    }

    function moveUp(idx: number) {
        if (idx === 0) return;
        const arr = [...subSkills];
        [arr[idx - 1], arr[idx]] = [arr[idx]!, arr[idx - 1]!];
        arr.forEach((s, i) => (s.order = i + 1));
        subSkills = arr;
    }

    function moveDown(idx: number) {
        if (idx === subSkills.length - 1) return;
        const arr = [...subSkills];
        [arr[idx], arr[idx + 1]] = [arr[idx + 1]!, arr[idx]!];
        arr.forEach((s, i) => (s.order = i + 1));
        subSkills = arr;
    }

    function removeSkill(idx: number) {
        if (subSkills.length <= 1) return;
        subSkills = subSkills.filter((_, i) => i !== idx).map((s, i) => ({ ...s, order: i + 1 }));
    }
</script>

<div class="sub-skill-preview">
    <div class="preview-header">
        <h3>Sub-Skills to Master ({subSkills.length})</h3>
        <button class="regen-btn" onclick={onRegenerate} disabled={loading} type="button">
            {loading ? 'Generating…' : 'Regenerate'}
        </button>
    </div>
    <p class="preview-hint">
        Review and edit the sub-skills. Reorder by using the arrows. Click a skill name to edit it.
    </p>

    <ol class="skill-list">
        {#each subSkills as skill, idx (skill.id)}
            <li class="skill-row">
                <span class="skill-order">{skill.order}</span>
                {#if editing === idx}
                    <div class="skill-edit">
                        <input
                            bind:value={editName}
                            class="edit-input edit-name"
                            placeholder="Skill name"
                            onkeydown={e => e.key === 'Enter' && saveEdit()}
                        />
                        <input
                            bind:value={editDesc}
                            class="edit-input edit-desc"
                            placeholder="Description"
                            onkeydown={e => e.key === 'Enter' && saveEdit()}
                        />
                        <button class="icon-btn save" onclick={saveEdit} type="button">Save</button>
                    </div>
                {:else}
                    <button class="skill-name-btn" onclick={() => startEdit(idx)} type="button" title="Click to edit">
                        <span class="skill-name">{skill.name}</span>
                        <span class="skill-desc">{skill.description}</span>
                    </button>
                {/if}
                <div class="skill-actions">
                    <button
                        class="icon-btn"
                        onclick={() => moveUp(idx)}
                        disabled={idx === 0}
                        type="button"
                        title="Move up">↑</button
                    >
                    <button
                        class="icon-btn"
                        onclick={() => moveDown(idx)}
                        disabled={idx === subSkills.length - 1}
                        type="button"
                        title="Move down">↓</button
                    >
                    <button
                        class="icon-btn danger"
                        onclick={() => removeSkill(idx)}
                        disabled={subSkills.length <= 1}
                        type="button"
                        title="Remove">✕</button
                    >
                </div>
            </li>
        {/each}
    </ol>

    <div class="confirm-section">
        <Button variant="primary" onclick={() => onConfirm(subSkills)}>Confirm Sub-Skills & Create Game</Button>
    </div>
</div>

<style>
    .sub-skill-preview {
        background: oklch(0.16 0.01 240);
        border: 1px solid oklch(0.28 0.02 240);
        border-radius: 0.5rem;
        padding: 1.25rem;
    }
    .preview-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 0.5rem;
    }
    .preview-header h3 {
        font-size: 1rem;
        font-weight: 600;
        color: oklch(0.9 0.02 240);
    }
    .preview-hint {
        font-size: 0.8rem;
        color: oklch(0.55 0.02 240);
        margin-bottom: 0.75rem;
    }
    .regen-btn {
        font-size: 0.8rem;
        padding: 0.25rem 0.75rem;
        background: oklch(0.22 0.03 270);
        border: 1px solid oklch(0.35 0.05 270);
        border-radius: 0.375rem;
        color: oklch(0.8 0.08 270);
        cursor: pointer;
    }
    .regen-btn:hover:not(:disabled) {
        background: oklch(0.28 0.04 270);
    }
    .regen-btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }
    .skill-list {
        list-style: none;
        padding: 0;
        margin: 0 0 1rem;
        display: flex;
        flex-direction: column;
        gap: 0.375rem;
    }
    .skill-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        background: oklch(0.13 0.01 240);
        border-radius: 0.375rem;
        padding: 0.5rem 0.625rem;
    }
    .skill-order {
        font-size: 0.75rem;
        color: oklch(0.5 0.02 240);
        min-width: 1.25rem;
        text-align: center;
    }
    .skill-name-btn {
        flex: 1;
        text-align: left;
        background: none;
        border: none;
        cursor: pointer;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.125rem;
    }
    .skill-name {
        font-size: 0.875rem;
        color: oklch(0.88 0.02 240);
        font-weight: 500;
    }
    .skill-desc {
        font-size: 0.75rem;
        color: oklch(0.55 0.02 240);
    }
    .skill-name-btn:hover .skill-name {
        color: oklch(0.72 0.18 210);
    }
    .skill-edit {
        flex: 1;
        display: flex;
        gap: 0.375rem;
        flex-wrap: wrap;
    }
    .edit-input {
        background: oklch(0.18 0.01 240);
        border: 1px solid oklch(0.35 0.03 240);
        border-radius: 0.25rem;
        padding: 0.25rem 0.5rem;
        font-size: 0.8rem;
        color: oklch(0.88 0.02 240);
    }
    .edit-name {
        flex: 1;
        min-width: 8rem;
    }
    .edit-desc {
        flex: 2;
        min-width: 12rem;
    }
    .skill-actions {
        display: flex;
        gap: 0.25rem;
    }
    .icon-btn {
        font-size: 0.75rem;
        padding: 0.2rem 0.4rem;
        background: oklch(0.2 0.02 240);
        border: 1px solid oklch(0.32 0.03 240);
        border-radius: 0.25rem;
        color: oklch(0.7 0.02 240);
        cursor: pointer;
        line-height: 1;
    }
    .icon-btn:hover:not(:disabled) {
        background: oklch(0.28 0.03 240);
    }
    .icon-btn:disabled {
        opacity: 0.35;
        cursor: not-allowed;
    }
    .icon-btn.save {
        color: oklch(0.72 0.18 210);
        border-color: oklch(0.45 0.1 210);
    }
    .icon-btn.danger:hover:not(:disabled) {
        background: oklch(0.22 0.1 20);
        color: #f87171;
    }
    .confirm-section {
        display: flex;
        justify-content: flex-end;
        margin-top: 1rem;
    }
</style>
