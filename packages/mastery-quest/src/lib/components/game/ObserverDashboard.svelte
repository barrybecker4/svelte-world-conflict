<script lang="ts">
    import { onMount } from 'svelte';
    import type { MasteryQuestGameRecord, TeachingMessage } from '@mastery-quest/game-core/types';
    import { getStudentSlotIndices, isStruggling, getStrugglingSubSkillIds } from '@mastery-quest/game-core/mastery';
    import { getLeaderboardStandings } from '@mastery-quest/game-core/leaderboard';
    import { countClaimedStudents, isSlotClaimed } from '@mastery-quest/game-core/gameRecord';
    import { GAME_TITLE } from '#lib/config/gameBranding.js';
    import { visibleChatForSlot } from '@mastery-quest/game-core/visibility';

    interface Props {
        game: MasteryQuestGameRecord;
        readOnly?: boolean;
    }

    let { game, readOnly = false }: Props = $props();

    type TabId = 'overview' | number;
    let activeTab = $state<TabId>('overview');
    let copyFeedback = $state<string | null>(null);
    let inviteUrls = $state<{ student?: string; observer?: string }>({});

    const studentSlots = $derived(getStudentSlotIndices(game));
    const claimedStudents = $derived(studentSlots.filter(slot => isSlotClaimed(game, slot)));
    const standings = $derived(getLeaderboardStandings(game));
    const claimedCount = $derived(countClaimedStudents(game));

    onMount(() => {
        let student: string | undefined;
        let observer: string | undefined;
        try {
            const stored = localStorage.getItem(`mq_invites_${game.gameId}`);
            if (stored) {
                const parsed = JSON.parse(stored) as {
                    studentInviteUrl?: string;
                    observerInviteUrl?: string;
                };
                student = parsed.studentInviteUrl;
                observer = parsed.observerInviteUrl;
            }
        } catch {}
        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        if (!student && game.studentInviteToken && origin) {
            student = `${origin}/join/${game.studentInviteToken}`;
        }
        if (!observer && game.observerInviteToken && origin) {
            observer = `${origin}/join/${game.observerInviteToken}`;
        }
        inviteUrls = { student, observer };
    });

    function studentMessages(slot: number): TeachingMessage[] {
        return visibleChatForSlot(game, slot);
    }

    function masteryColor(pct: number, threshold: number): string {
        if (pct >= threshold) return 'oklch(0.72 0.22 145)';
        if (pct >= 60) return 'oklch(0.72 0.18 210)';
        if (pct >= 30) return 'oklch(0.72 0.18 60)';
        return 'oklch(0.65 0.18 30)';
    }

    async function copyLink(kind: 'student' | 'observer') {
        const url = kind === 'student' ? inviteUrls.student : inviteUrls.observer;
        if (!url) return;
        try {
            await navigator.clipboard.writeText(url);
            copyFeedback = kind === 'student' ? 'Student invite copied' : 'Observer invite copied';
            setTimeout(() => {
                copyFeedback = null;
            }, 2000);
        } catch {
            copyFeedback = 'Could not copy';
        }
    }
</script>

<div class="observer-dashboard">
    <header class="obs-header">
        <a href="/" class="back-link" data-testid="observer-home-link">← Home</a>
        <h1>{GAME_TITLE}: <span class="topic">{game.mq.topic}</span></h1>
        <span class="observer-badge">Observer View</span>
        {#if readOnly}
            <span class="readonly-badge">Read-only</span>
        {/if}
        <span class="meta">
            {claimedCount}/{game.maxStudents} students · {game.visibility}
            {#if game.status === 'PENDING'} · waiting for students{/if}
        </span>
    </header>

    {#if !readOnly && (inviteUrls.student || inviteUrls.observer)}
        <div class="invite-bar">
            {#if inviteUrls.student}
                <button type="button" class="invite-btn" onclick={() => copyLink('student')}>
                    Copy student invite
                </button>
            {/if}
            {#if inviteUrls.observer}
                <button type="button" class="invite-btn" onclick={() => copyLink('observer')}>
                    Copy observer invite
                </button>
            {/if}
            {#if copyFeedback}
                <span class="copy-feedback">{copyFeedback}</span>
            {/if}
        </div>
    {/if}

    <nav class="tabs" aria-label="Observer tabs">
        <button
            type="button"
            class="tab"
            class:active={activeTab === 'overview'}
            onclick={() => (activeTab = 'overview')}
        >
            Overview
        </button>
        {#each claimedStudents as slot}
            {@const player = game.players[slot]}
            <button
                type="button"
                class="tab"
                class:active={activeTab === slot}
                onclick={() => (activeTab = slot)}
            >
                {player?.name || `Student ${slot + 1}`}
            </button>
        {/each}
    </nav>

    <div class="obs-body">
        {#if activeTab === 'overview'}
            <section class="overview">
                <div class="leaderboard-section">
                    <h2>Leaderboard</h2>
                    {#if standings.length === 0}
                        <p class="empty-hint">No students have joined yet. Share the student invite link.</p>
                    {:else}
                        <ol class="standings">
                            {#each standings as s}
                                <li class="standing">
                                    <span class="rank">#{s.rank}</span>
                                    <span class="name">{s.name}</span>
                                    <span
                                        class="pct"
                                        style="color: {masteryColor(s.overallMastery, game.mq.masteryThreshold)}"
                                    >
                                        {#if s.masteredAt}★{:else}{s.overallMastery}%{/if}
                                    </span>
                                </li>
                            {/each}
                        </ol>
                    {/if}
                </div>

                <div class="student-grid">
                    <h2>Scores</h2>
                    <div class="grid">
                        {#each claimedStudents as slot}
                            {@const state = game.mq.studentStates[String(slot)]}
                            {@const player = game.players[slot]}
                            {@const struggling = state ? isStruggling(state) : false}
                            {@const strugglingSkills = state ? getStrugglingSubSkillIds(state) : []}
                            {#if state}
                                <button
                                    type="button"
                                    class="student-card"
                                    class:struggling
                                    onclick={() => (activeTab = slot)}
                                >
                                    <div class="card-header">
                                        <span class="student-name">{player?.name ?? `Student ${slot + 1}`}</span>
                                        {#if state.masteredAt}
                                            <span class="mastered-badge">✓ Mastered</span>
                                        {:else if struggling}
                                            <span class="struggling-badge">Struggling</span>
                                        {/if}
                                        <span
                                            class="overall-pct"
                                            style="color: {masteryColor(
                                                state.overallMastery,
                                                game.mq.masteryThreshold
                                            )}"
                                        >
                                            {state.overallMastery}%
                                        </span>
                                    </div>
                                    <ul class="skill-bars">
                                        {#each game.mq.subSkills as skill}
                                            {@const pct = state.subSkillMastery[skill.id] ?? 0}
                                            {@const isStrugglingSkill = strugglingSkills.includes(skill.id)}
                                            <li class="skill-bar-row" class:struggling-skill={isStrugglingSkill}>
                                                <span class="skill-label" title={skill.description}>
                                                    {skill.name.slice(0, 18)}
                                                </span>
                                                <div class="bar-track">
                                                    <div
                                                        class="bar-fill"
                                                        style="width: {pct}%; background: {masteryColor(
                                                            pct,
                                                            game.mq.masteryThreshold
                                                        )};"
                                                    ></div>
                                                </div>
                                                <span class="bar-pct">{pct}%</span>
                                            </li>
                                        {/each}
                                    </ul>
                                </button>
                            {/if}
                        {/each}
                    </div>
                </div>

                {#if game.mq.broadcastMessages.length > 0}
                    <div class="broadcast-section">
                        <h2>Class announcements</h2>
                        <div class="chat-feed">
                            {#each game.mq.broadcastMessages as msg (msg.id)}
                                <div class="feed-msg teacher broadcast">
                                    <span class="feed-sender">[Teacher → All]</span>
                                    <p class="feed-content">{msg.content}</p>
                                </div>
                            {/each}
                        </div>
                    </div>
                {/if}
            </section>
        {:else}
            {@const slot = activeTab as number}
            {@const state = game.mq.studentStates[String(slot)]}
            {@const player = game.players[slot]}
            {@const struggling = state ? isStruggling(state) : false}
            {@const strugglingSkills = state ? getStrugglingSubSkillIds(state) : []}
            <section class="student-tab">
                <div class="student-score-panel">
                    <h2>{player?.name ?? `Student ${slot + 1}`}</h2>
                    {#if state}
                        <div class="card-header">
                            {#if state.masteredAt}
                                <span class="mastered-badge">✓ Mastered</span>
                            {:else if struggling}
                                <span class="struggling-badge">Struggling</span>
                            {/if}
                            <span
                                class="overall-pct"
                                style="color: {masteryColor(state.overallMastery, game.mq.masteryThreshold)}"
                            >
                                {state.overallMastery}%
                            </span>
                        </div>
                        <ul class="skill-bars">
                            {#each game.mq.subSkills as skill}
                                {@const pct = state.subSkillMastery[skill.id] ?? 0}
                                {@const isStrugglingSkill = strugglingSkills.includes(skill.id)}
                                <li class="skill-bar-row" class:struggling-skill={isStrugglingSkill}>
                                    <span class="skill-label" title={skill.description}>{skill.name}</span>
                                    <div class="bar-track">
                                        <div
                                            class="bar-fill"
                                            style="width: {pct}%; background: {masteryColor(
                                                pct,
                                                game.mq.masteryThreshold
                                            )};"
                                        ></div>
                                    </div>
                                    <span class="bar-pct">{pct}%</span>
                                </li>
                            {/each}
                        </ul>
                    {/if}
                </div>
                <div class="thread-panel">
                    <h2>Discussion</h2>
                    <div class="chat-feed">
                        {#each studentMessages(slot) as msg (msg.id)}
                            {@const sender =
                                msg.role === 'teacher'
                                    ? msg.broadcast
                                        ? '[Teacher → All]'
                                        : '[Teacher]'
                                    : msg.studentKind === 'question'
                                      ? `[${player?.name ?? 'Student'} · question]`
                                      : `[${player?.name ?? 'Student'}]`}
                            <div
                                class="feed-msg"
                                class:teacher={msg.role === 'teacher'}
                                class:student={msg.role === 'student'}
                                class:question={msg.role === 'student' && msg.studentKind === 'question'}
                                class:broadcast={msg.broadcast}
                            >
                                <span class="feed-sender">{sender}</span>
                                <p class="feed-content">{msg.content}</p>
                                {#if msg.imageUrl}
                                    <img src={msg.imageUrl} alt="Concept diagram" class="feed-image" />
                                {/if}
                            </div>
                        {/each}
                        {#if studentMessages(slot).length === 0}
                            <p class="empty-hint">No messages yet for this student.</p>
                        {/if}
                    </div>
                </div>
            </section>
        {/if}
    </div>
</div>

<style>
    .observer-dashboard {
        display: flex;
        flex-direction: column;
        height: 100dvh;
        overflow: hidden;
        background: oklch(0.1 0.01 240);
    }
    .obs-header {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        padding: 0.625rem 1rem;
        background: oklch(0.12 0.01 240);
        border-bottom: 1px solid oklch(0.22 0.02 240);
        flex-shrink: 0;
        flex-wrap: wrap;
    }
    .back-link {
        flex: 1 0 100%;
        font-size: 0.85rem;
        color: oklch(0.55 0.02 240);
        text-decoration: none;
        width: fit-content;
    }
    .back-link:hover {
        color: oklch(0.72 0.18 210);
    }
    h1 {
        font-size: 1rem;
        font-weight: 700;
        color: oklch(0.72 0.18 210);
    }
    .topic {
        color: oklch(0.82 0.03 240);
        font-weight: 500;
    }
    .observer-badge,
    .readonly-badge {
        font-size: 0.7rem;
        border-radius: 0.25rem;
        padding: 0.15rem 0.5rem;
        font-weight: 700;
        text-transform: uppercase;
    }
    .observer-badge {
        background: oklch(0.25 0.08 270);
        color: oklch(0.8 0.12 270);
        border: 1px solid oklch(0.38 0.12 270);
    }
    .readonly-badge {
        background: oklch(0.22 0.04 60);
        color: oklch(0.8 0.1 60);
        border: 1px solid oklch(0.4 0.08 60);
    }
    .meta {
        font-size: 0.75rem;
        color: oklch(0.55 0.02 240);
        margin-left: auto;
    }
    .invite-bar {
        display: flex;
        gap: 0.5rem;
        align-items: center;
        padding: 0.5rem 1rem;
        border-bottom: 1px solid oklch(0.22 0.02 240);
        flex-shrink: 0;
        flex-wrap: wrap;
    }
    .invite-btn {
        font-size: 0.8rem;
        font-weight: 600;
        padding: 0.35rem 0.75rem;
        border-radius: 0.375rem;
        border: 1px solid oklch(0.4 0.12 210);
        background: oklch(0.22 0.08 210);
        color: oklch(0.88 0.08 210);
        cursor: pointer;
    }
    .invite-btn:hover {
        background: oklch(0.28 0.1 210);
    }
    .copy-feedback {
        font-size: 0.8rem;
        color: oklch(0.72 0.14 145);
    }
    .tabs {
        display: flex;
        gap: 0.25rem;
        padding: 0.5rem 1rem 0;
        overflow-x: auto;
        flex-shrink: 0;
        border-bottom: 1px solid oklch(0.22 0.02 240);
    }
    .tab {
        font-size: 0.8rem;
        font-weight: 600;
        padding: 0.45rem 0.85rem;
        border: none;
        border-bottom: 2px solid transparent;
        background: transparent;
        color: oklch(0.6 0.02 240);
        cursor: pointer;
        white-space: nowrap;
    }
    .tab.active {
        color: oklch(0.85 0.1 210);
        border-bottom-color: oklch(0.65 0.16 210);
    }
    .obs-body {
        flex: 1;
        overflow: hidden;
    }
    .overview,
    .student-tab {
        height: 100%;
        overflow-y: auto;
        padding: 0.75rem 1rem 1.5rem;
    }
    .student-tab {
        display: grid;
        grid-template-columns: minmax(220px, 320px) 1fr;
        gap: 1rem;
    }
    @media (max-width: 800px) {
        .student-tab {
            grid-template-columns: 1fr;
        }
    }
    h2 {
        font-size: 0.78rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: oklch(0.5 0.02 240);
        margin-bottom: 0.5rem;
    }
    .empty-hint {
        font-size: 0.85rem;
        color: oklch(0.5 0.02 240);
        padding: 0.5rem 0;
    }
    .grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
        gap: 0.75rem;
    }
    .student-card {
        text-align: left;
        background: oklch(0.14 0.01 240);
        border: 1px solid oklch(0.25 0.02 240);
        border-radius: 0.5rem;
        padding: 0.75rem;
        cursor: pointer;
        color: inherit;
        width: 100%;
    }
    .student-card.struggling {
        border-color: oklch(0.55 0.15 30);
    }
    .student-score-panel {
        background: oklch(0.14 0.01 240);
        border: 1px solid oklch(0.25 0.02 240);
        border-radius: 0.5rem;
        padding: 0.75rem;
        height: fit-content;
    }
    .thread-panel {
        background: oklch(0.14 0.01 240);
        border: 1px solid oklch(0.25 0.02 240);
        border-radius: 0.5rem;
        padding: 0.75rem;
        min-height: 280px;
    }
    .card-header {
        display: flex;
        align-items: center;
        gap: 0.375rem;
        margin-bottom: 0.5rem;
    }
    .student-name {
        font-size: 0.9rem;
        font-weight: 600;
        color: oklch(0.85 0.02 240);
        flex: 1;
    }
    .mastered-badge {
        font-size: 0.7rem;
        background: oklch(0.22 0.1 145);
        color: oklch(0.75 0.18 145);
        border-radius: 0.25rem;
        padding: 0.1rem 0.4rem;
    }
    .struggling-badge {
        font-size: 0.7rem;
        background: oklch(0.22 0.1 30);
        color: oklch(0.75 0.18 30);
        border-radius: 0.25rem;
        padding: 0.1rem 0.4rem;
    }
    .overall-pct {
        font-size: 0.85rem;
        font-weight: 700;
    }
    .skill-bars {
        list-style: none;
        padding: 0;
        margin: 0;
        display: flex;
        flex-direction: column;
        gap: 0.3rem;
    }
    .skill-bar-row {
        display: flex;
        align-items: center;
        gap: 0.375rem;
    }
    .skill-bar-row.struggling-skill {
        background: oklch(0.16 0.08 30);
        border-radius: 0.25rem;
        padding: 0.1rem 0.25rem;
    }
    .skill-label {
        font-size: 0.72rem;
        color: oklch(0.6 0.02 240);
        min-width: 7rem;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .bar-track {
        flex: 1;
        height: 4px;
        background: oklch(0.22 0.01 240);
        border-radius: 2px;
        overflow: hidden;
    }
    .bar-fill {
        height: 100%;
        border-radius: 2px;
        transition: width 0.5s ease;
    }
    .bar-pct {
        font-size: 0.68rem;
        color: oklch(0.5 0.02 240);
        min-width: 2rem;
        text-align: right;
    }
    .leaderboard-section,
    .broadcast-section,
    .student-grid {
        margin-bottom: 1.25rem;
    }
    .standings {
        list-style: none;
        padding: 0;
        margin: 0;
        max-width: 360px;
    }
    .standing {
        display: flex;
        gap: 0.375rem;
        align-items: center;
        padding: 0.25rem 0;
        font-size: 0.85rem;
    }
    .rank {
        color: oklch(0.5 0.02 240);
        min-width: 1.5rem;
    }
    .name {
        flex: 1;
        color: oklch(0.8 0.02 240);
    }
    .pct {
        font-variant-numeric: tabular-nums;
    }
    .chat-feed {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }
    .feed-msg {
        display: flex;
        flex-direction: column;
        gap: 0.125rem;
    }
    .feed-sender {
        font-size: 0.7rem;
        font-weight: 700;
    }
    .feed-msg.teacher.broadcast .feed-sender {
        color: oklch(0.7 0.12 270);
    }
    .feed-msg.teacher:not(.broadcast) .feed-sender {
        color: oklch(0.65 0.12 210);
    }
    .feed-msg.student .feed-sender {
        color: oklch(0.65 0.12 145);
    }
    .feed-msg.question .feed-sender {
        color: oklch(0.78 0.12 55);
    }
    .feed-content {
        font-size: 0.8rem;
        color: oklch(0.78 0.02 240);
        line-height: 1.45;
        margin: 0;
        white-space: pre-wrap;
    }
    .feed-image {
        max-width: 100%;
        border-radius: 0.25rem;
        margin-top: 0.25rem;
    }
</style>
