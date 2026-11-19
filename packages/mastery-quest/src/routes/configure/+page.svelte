<script lang="ts">
    import { goto } from '$app/navigation';
    import { Accordion, AccordionItem, Button } from 'shared-ui';
    import SubSkillPreview from '#lib/components/configure/SubSkillPreview.svelte';
    import { CURATED_TOPICS } from '@mastery-quest/game-core/topics';
    import type { ClassroomVisibility, SubSkill, TeacherStyle } from '@mastery-quest/game-core/types';
    import {
        GAME_TITLE,
        MAX_STUDENTS,
        MIN_STUDENTS,
        DEFAULT_MASTERY_THRESHOLD,
        MIN_EXPIRATION_DAYS,
        MAX_EXPIRATION_DAYS,
        DEFAULT_EXPIRATION_DAYS
    } from '#lib/config/gameBranding.js';
    import { PLAYER_NAME_MAX_LENGTH } from 'multiplayer-framework/shared';

    let { data } = $props();

    let openSection = $state<string | null>('topic');
    let topic = $state('');
    let curatedId = $state('');
    let teacherStyle = $state<TeacherStyle>('encouraging');
    let masteryThreshold = $state(DEFAULT_MASTERY_THRESHOLD);
    let showPeerProgress = $state(true);
    let imageGenerationEnabled = $state(true);
    let maxStudents = $state(6);
    let visibility = $state<ClassroomVisibility>('private');
    let expirationDays = $state(DEFAULT_EXPIRATION_DAYS);
    let hostName = $state(
        (() => {
            try {
                return localStorage.getItem('mq_player_name') ?? '';
            } catch {
                return '';
            }
        })()
    );

    let subSkills = $state<SubSkill[]>([]);
    let generatedForTopic = $state<string | null>(null);
    let generatingSubSkills = $state(false);
    let generating = $state(false);
    let error = $state<string | null>(null);

    const curatedTopicOptions = CURATED_TOPICS.map(t => ({
        value: t.id,
        label: `${t.label} (${t.category})`
    }));

    const effectiveTopic = $derived(
        topic.trim() || (curatedId ? (CURATED_TOPICS.find(t => t.id === curatedId)?.label ?? '') : '')
    );

    const subSkillsGenerated = $derived(generatedForTopic !== null && generatedForTopic === effectiveTopic);

    const canGenerate = $derived(!generatingSubSkills && effectiveTopic.length > 0);

    const observerSeats = $derived(maxStudents + 1);

    $effect(() => {
        if (curatedId) topic = '';
    });

    async function generateSubSkills() {
        const topicToUse = effectiveTopic;
        if (!topicToUse) {
            error = 'Enter a topic first';
            return;
        }
        generatingSubSkills = true;
        error = null;
        try {
            const res = await fetch('/api/sub-skills/generate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ topic: topicToUse, curatedId: curatedId || undefined })
            });
            const json = (await res.json()) as { subSkills?: SubSkill[]; error?: string };
            if (!res.ok || !json.subSkills) {
                error = json.error ?? 'Failed to generate sub-skills';
                return;
            }
            subSkills = json.subSkills;
            generatedForTopic = topicToUse;
            if (!topic.trim() && curatedId) {
                topic = CURATED_TOPICS.find(t => t.id === curatedId)?.label ?? '';
            }
        } catch {
            error = 'Could not connect to session worker. Is it running?';
        } finally {
            generatingSubSkills = false;
        }
    }

    async function createGame(confirmedSkills: SubSkill[]) {
        generating = true;
        error = null;
        try {
            const name = hostName.trim() || 'Host';
            try {
                localStorage.setItem('mq_player_name', name);
            } catch {}

            const claimId = crypto.randomUUID();
            const res = await fetch('/api/game/new', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    topic: topic.trim(),
                    subSkills: confirmedSkills,
                    hostName: name,
                    maxStudents,
                    visibility,
                    expirationDays,
                    teacherStyle,
                    masteryThreshold,
                    showPeerProgress,
                    imageGenerationEnabled,
                    claimId
                })
            });
            const result = (await res.json()) as {
                gameId?: string;
                error?: string;
                studentInviteUrl?: string;
                observerInviteUrl?: string;
            };
            if (!res.ok || !result.gameId) {
                error = result.error ?? 'Failed to create classroom';
                return;
            }
            localStorage.setItem(`mq_claim_${result.gameId}`, JSON.stringify({ slotIndex: 0, claimId }));
            if (result.studentInviteUrl && result.observerInviteUrl) {
                localStorage.setItem(
                    `mq_invites_${result.gameId}`,
                    JSON.stringify({
                        studentInviteUrl: result.studentInviteUrl,
                        observerInviteUrl: result.observerInviteUrl
                    })
                );
            }
            goto(`/game/${result.gameId}`);
        } catch {
            error = 'Failed to create classroom. Please try again.';
        } finally {
            generating = false;
        }
    }
</script>

<svelte:head>
    <title>Create Classroom — {GAME_TITLE}</title>
</svelte:head>

<main class="configure-page">
    <header class="configure-header">
        <a href="/" class="back-link">← Home</a>
        <h1>Create a New Classroom</h1>
        <p class="host-hint">Hosting as {data.hostEmail}</p>
    </header>

    <form class="configure-form" onsubmit={e => e.preventDefault()}>
        <Accordion bind:value={openSection}>
            <AccordionItem id="topic" title="Topic">
                <div class="field">
                    <label for="curated">Choose a preset topic</label>
                    <select id="curated" bind:value={curatedId}>
                        <option value="">— Custom topic —</option>
                        {#each curatedTopicOptions as opt (opt.value)}
                            <option value={opt.value}>{opt.label}</option>
                        {/each}
                    </select>
                </div>
                {#if !curatedId}
                    <div class="field">
                        <label for="topic">Or enter your own topic</label>
                        <input
                            id="topic"
                            bind:value={topic}
                            placeholder="e.g. Photosynthesis, JavaScript closures, World War II causes"
                            class="text-input"
                        />
                    </div>
                {/if}
                <Button variant="secondary" onclick={generateSubSkills} disabled={!canGenerate}>
                    {generatingSubSkills ? 'Generating sub-skills…' : 'Generate Sub-Skills'}
                </Button>

                {#if subSkillsGenerated && subSkills.length > 0}
                    <div class="sub-skill-slot">
                        <SubSkillPreview
                            bind:subSkills
                            onRegenerate={generateSubSkills}
                            loading={generatingSubSkills || generating}
                        />
                    </div>
                {/if}
            </AccordionItem>

            <AccordionItem id="classroom" title="Classroom">
                <div class="field">
                    <label for="host-name">Your name (you join as Observer)</label>
                    <input
                        id="host-name"
                        bind:value={hostName}
                        placeholder="Your name"
                        class="text-input"
                        maxlength={PLAYER_NAME_MAX_LENGTH}
                    />
                </div>
                <div class="field-row">
                    <div class="field">
                        <label for="max-students">Max students (1–{MAX_STUDENTS})</label>
                        <input
                            id="max-students"
                            type="number"
                            bind:value={maxStudents}
                            min={MIN_STUDENTS}
                            max={MAX_STUDENTS}
                            class="number-input"
                        />
                    </div>
                    <div class="field">
                        <label for="expiration">Expires after (days)</label>
                        <input
                            id="expiration"
                            type="number"
                            bind:value={expirationDays}
                            min={MIN_EXPIRATION_DAYS}
                            max={MAX_EXPIRATION_DAYS}
                            class="number-input"
                        />
                    </div>
                </div>
                <p class="join-hint">
                    Observer seats: {observerSeats} (you + one parent/guardian per student). Range
                    {MIN_EXPIRATION_DAYS}–{MAX_EXPIRATION_DAYS} days.
                </p>
                <fieldset class="visibility-fieldset">
                    <legend>Visibility</legend>
                    <label class="radio-row">
                        <input type="radio" name="visibility" value="private" bind:group={visibility} />
                        Private — join only via invite links (default)
                    </label>
                    <label class="radio-row">
                        <input type="radio" name="visibility" value="public" bind:group={visibility} />
                        Public — listed in the open classroom lobby
                    </label>
                </fieldset>
            </AccordionItem>

            <AccordionItem id="teacher" title="Teacher Settings">
                <div class="field">
                    <label for="teacher-style">Teaching style</label>
                    <select id="teacher-style" bind:value={teacherStyle}>
                        <option value="encouraging">Encouraging — warm and positive</option>
                        <option value="neutral">Neutral — clear and direct</option>
                        <option value="socratic">Socratic — guiding questions</option>
                        <option value="gameshow">Game-show — energetic and fun</option>
                    </select>
                </div>
                <div class="field">
                    <label for="threshold">Mastery threshold ({masteryThreshold}%)</label>
                    <input
                        id="threshold"
                        type="range"
                        bind:value={masteryThreshold}
                        min={60}
                        max={95}
                        step={5}
                        class="range-input"
                    />
                    <span class="threshold-hint">{masteryThreshold}% correct required per sub-skill</span>
                </div>
                <div class="toggle-row">
                    <label>
                        <input type="checkbox" bind:checked={showPeerProgress} />
                        Show students each other's overall progress
                    </label>
                </div>
                <div class="toggle-row">
                    <label>
                        <input type="checkbox" bind:checked={imageGenerationEnabled} />
                        Enable concept image generation (uses AI credits)
                    </label>
                </div>
            </AccordionItem>
        </Accordion>

        {#if error}
            <p class="error-msg">{error}</p>
        {/if}

        {#if subSkillsGenerated && subSkills.length > 0}
            <div class="create-actions">
                <Button
                    variant="primary"
                    onclick={() => createGame(subSkills)}
                    disabled={generatingSubSkills || generating}
                    loading={generating}
                >
                    Create classroom
                </Button>
            </div>
        {:else}
            <p class="generate-hint">Generate sub-skills first to proceed to classroom creation.</p>
        {/if}
    </form>
</main>

<style>
    .configure-page {
        max-width: 640px;
        margin: 0 auto;
        padding: 2rem 1rem;
        display: flex;
        flex-direction: column;
        gap: 1.25rem;
    }
    .configure-header {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
    }
    .back-link {
        font-size: 0.85rem;
        color: oklch(0.55 0.02 240);
        text-decoration: none;
    }
    .back-link:hover {
        color: oklch(0.72 0.18 210);
    }
    h1 {
        font-size: 1.5rem;
        font-weight: 700;
    }
    .host-hint {
        font-size: 0.8rem;
        color: oklch(0.55 0.02 240);
    }
    .configure-form {
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }
    .sub-skill-slot {
        margin-top: 1rem;
    }
    .field {
        display: flex;
        flex-direction: column;
        gap: 0.375rem;
        margin-bottom: 0.75rem;
    }
    .field-row {
        display: flex;
        gap: 1rem;
    }
    .field-row .field {
        flex: 1;
    }
    label {
        font-size: 0.85rem;
        color: oklch(0.7 0.02 240);
        font-weight: 500;
    }
    .text-input,
    select {
        background: oklch(0.16 0.01 240);
        border: 1px solid oklch(0.3 0.02 240);
        border-radius: 0.375rem;
        padding: 0.5rem 0.75rem;
        font-size: 0.9rem;
        color: oklch(0.9 0.02 240);
    }
    .number-input {
        background: oklch(0.16 0.01 240);
        border: 1px solid oklch(0.3 0.02 240);
        border-radius: 0.375rem;
        padding: 0.5rem 0.75rem;
        font-size: 0.9rem;
        color: oklch(0.9 0.02 240);
        width: 5rem;
    }
    .range-input {
        width: 100%;
    }
    .threshold-hint {
        font-size: 0.75rem;
        color: oklch(0.55 0.02 240);
    }
    .toggle-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        margin-bottom: 0.5rem;
        font-size: 0.875rem;
    }
    .toggle-row label {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        cursor: pointer;
    }
    .join-hint {
        font-size: 0.8rem;
        color: oklch(0.5 0.02 240);
        margin-top: 0.25rem;
    }
    .visibility-fieldset {
        border: 1px solid oklch(0.3 0.02 240);
        border-radius: 0.375rem;
        padding: 0.75rem 1rem;
        margin-top: 0.5rem;
    }
    .visibility-fieldset legend {
        font-size: 0.85rem;
        font-weight: 500;
        padding: 0 0.25rem;
    }
    .radio-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        margin: 0.35rem 0;
        cursor: pointer;
        font-size: 0.875rem;
        color: oklch(0.85 0.02 240);
    }
    .error-msg {
        color: #f87171;
        font-size: 0.9rem;
    }
    .create-actions {
        display: flex;
        justify-content: flex-end;
    }
    .generate-hint {
        font-size: 0.85rem;
        color: oklch(0.55 0.02 240);
        text-align: center;
    }
</style>
