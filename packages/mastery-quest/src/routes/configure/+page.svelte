<script lang="ts">
    import { goto } from '$app/navigation';
    import { untrack } from 'svelte';
    import { Button, Panel } from 'shared-ui';
    import SubSkillPreview from '$lib/components/configure/SubSkillPreview.svelte';
    import { CURATED_TOPICS } from '@mastery-quest/game-core/topics';
    import type { SubSkill, PlayerRole, TeacherStyle } from '@mastery-quest/game-core/types';
    import {
        GAME_TITLE,
        MAX_STUDENTS,
        MIN_STUDENTS,
        MAX_OBSERVERS,
        DEFAULT_MASTERY_THRESHOLD
    } from '$lib/config/gameBranding';

    let { data } = $props();

    let topic = $state('');
    let curatedId = $state('');
    let teacherStyle = $state<TeacherStyle>('encouraging');
    let masteryThreshold = $state(DEFAULT_MASTERY_THRESHOLD);
    let showPeerProgress = $state(true);
    let imageGenerationEnabled = $state(true);
    let numStudents = $state(2);
    let numObservers = $state(0);
    let studentNames = $state<string[]>(['', '']);
    let observerNames = $state<string[]>([]);

    let subSkills = $state<SubSkill[]>([]);
    let generatedForTopic = $state<string | null>(null);
    let generatingSubSkills = $state(false);
    let generating = $state(false);
    let error = $state<string | null>(null);

    const curatedTopicOptions = CURATED_TOPICS.map((t) => ({
        value: t.id,
        label: `${t.label} (${t.category})`
    }));

    const effectiveTopic = $derived(
        topic.trim() || (curatedId ? (CURATED_TOPICS.find((t) => t.id === curatedId)?.label ?? '') : '')
    );

    const subSkillsGenerated = $derived(
        generatedForTopic !== null && generatedForTopic === effectiveTopic
    );

    const canGenerate = $derived(!generatingSubSkills && effectiveTopic.length > 0);

    // When a curated topic is selected, clear any custom topic text.
    $effect(() => {
        const id = curatedId;
        if (id) {
            untrack(() => { topic = ''; });
        }
    });

    // Resize student names array without tracking studentNames (prevents infinite loop).
    $effect(() => {
        const n = numStudents;
        untrack(() => {
            studentNames = Array.from({ length: n }, (_, i) => studentNames[i] ?? '');
        });
    });

    // Resize observer names array without tracking observerNames.
    $effect(() => {
        const n = numObservers;
        untrack(() => {
            observerNames = Array.from({ length: n }, (_, i) => observerNames[i] ?? '');
        });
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
            const json = await res.json() as { subSkills?: SubSkill[]; error?: string };
            if (!res.ok || !json.subSkills) {
                error = json.error ?? 'Failed to generate sub-skills';
                return;
            }
            subSkills = json.subSkills;
            generatedForTopic = topicToUse;
            // Materialise the topic text so it travels with the game payload.
            if (!topic.trim() && curatedId) {
                topic = CURATED_TOPICS.find((t) => t.id === curatedId)?.label ?? '';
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
            const players: Array<{ name: string; role: PlayerRole }> = [
                ...studentNames.map((n, i) => ({
                    name: n.trim() || `Student ${i + 1}`,
                    role: 'student' as PlayerRole
                })),
                ...observerNames.map((n, i) => ({
                    name: n.trim() || `Observer ${i + 1}`,
                    role: 'observer' as PlayerRole
                }))
            ];

            const res = await fetch('/api/game/new', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    topic: topic.trim(),
                    subSkills: confirmedSkills,
                    players,
                    maxStudents: numStudents,
                    maxObservers: numObservers,
                    teacherStyle,
                    masteryThreshold,
                    showPeerProgress,
                    imageGenerationEnabled,
                    claimId: crypto.randomUUID()
                })
            });
            const result = await res.json() as { gameId?: string; error?: string };
            if (!res.ok || !result.gameId) {
                error = result.error ?? 'Failed to create game';
                return;
            }
            localStorage.setItem(`mq_claim_${result.gameId}`, JSON.stringify({
                slotIndex: 0,
                claimId: result.claimId
            }));
            goto(`/game/${result.gameId}`);
        } catch {
            error = 'Failed to create game. Please try again.';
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

    <form class="configure-form" onsubmit={(e) => e.preventDefault()}>
        <!-- Topic -->
        <Panel>
            <h2>Topic</h2>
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
            <Button
                variant="secondary"
                onclick={generateSubSkills}
                disabled={!canGenerate}
            >
                {generatingSubSkills ? 'Generating sub-skills…' : 'Generate Sub-Skills'}
            </Button>
        </Panel>

        <!-- Sub-skill preview/edit (shown after generation) -->
        {#if subSkillsGenerated && subSkills.length > 0}
            <SubSkillPreview
                bind:subSkills
                onConfirm={createGame}
                onRegenerate={generateSubSkills}
                loading={generatingSubSkills || generating}
            />
        {/if}

        <!-- Students & Observers -->
        <Panel>
            <h2>Participants</h2>
            <div class="field-row">
                <div class="field">
                    <label for="num-students">Students (1–{MAX_STUDENTS})</label>
                    <input
                        id="num-students"
                        type="number"
                        bind:value={numStudents}
                        min={MIN_STUDENTS}
                        max={MAX_STUDENTS}
                        class="number-input"
                    />
                </div>
                <div class="field">
                    <label for="num-observers">Observers (0–{MAX_OBSERVERS})</label>
                    <input
                        id="num-observers"
                        type="number"
                        bind:value={numObservers}
                        min={0}
                        max={MAX_OBSERVERS}
                        class="number-input"
                    />
                </div>
            </div>
            <div class="player-names">
                {#each studentNames as _, idx}
                    <div class="field">
                        <label>Student {idx + 1} name</label>
                        <input
                            bind:value={studentNames[idx]}
                            placeholder="Student {idx + 1}"
                            class="text-input compact"
                        />
                    </div>
                {/each}
                {#each observerNames as _, idx}
                    <div class="field">
                        <label>Observer {idx + 1} name</label>
                        <input
                            bind:value={observerNames[idx]}
                            placeholder="Observer {idx + 1}"
                            class="text-input compact"
                        />
                    </div>
                {/each}
            </div>
        </Panel>

        <!-- Teacher Settings -->
        <Panel>
            <h2>Teacher Settings</h2>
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
        </Panel>

        {#if error}
            <p class="error-msg">{error}</p>
        {/if}

        {#if !subSkillsGenerated}
            <p class="generate-hint">Generate sub-skills first to proceed to game creation.</p>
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
    .back-link:hover { color: oklch(0.72 0.18 210); }
    h1 { font-size: 1.5rem; font-weight: 700; }
    h2 { font-size: 1rem; font-weight: 600; margin-bottom: 0.75rem; }
    .host-hint { font-size: 0.8rem; color: oklch(0.55 0.02 240); }
    .configure-form {
        display: flex;
        flex-direction: column;
        gap: 1rem;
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
    .field-row .field { flex: 1; }
    label { font-size: 0.85rem; color: oklch(0.7 0.02 240); font-weight: 500; }
    .text-input, select {
        background: oklch(0.16 0.01 240);
        border: 1px solid oklch(0.3 0.02 240);
        border-radius: 0.375rem;
        padding: 0.5rem 0.75rem;
        font-size: 0.9rem;
        color: oklch(0.9 0.02 240);
    }
    .text-input.compact { padding: 0.375rem 0.625rem; font-size: 0.85rem; }
    .number-input {
        background: oklch(0.16 0.01 240);
        border: 1px solid oklch(0.3 0.02 240);
        border-radius: 0.375rem;
        padding: 0.5rem 0.75rem;
        font-size: 0.9rem;
        color: oklch(0.9 0.02 240);
        width: 5rem;
    }
    .range-input { width: 100%; }
    .threshold-hint { font-size: 0.75rem; color: oklch(0.55 0.02 240); }
    .toggle-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        margin-bottom: 0.5rem;
        font-size: 0.875rem;
    }
    .toggle-row label { display: flex; align-items: center; gap: 0.5rem; cursor: pointer; }
    .player-names {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 0.5rem 1rem;
        margin-top: 0.5rem;
    }
    .error-msg { color: #f87171; font-size: 0.9rem; }
    .generate-hint { font-size: 0.85rem; color: oklch(0.55 0.02 240); text-align: center; }
</style>
