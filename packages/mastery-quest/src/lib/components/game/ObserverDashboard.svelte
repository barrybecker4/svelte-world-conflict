<script lang="ts">
    import type { MasteryQuestGameRecord, TeachingMessage } from '@mastery-quest/game-core/types';
    import { getStudentSlotIndices, isStruggling, getStrugglingSubSkillIds } from '@mastery-quest/game-core/mastery';
    import { getLeaderboardStandings } from '@mastery-quest/game-core/leaderboard';
    import { GAME_TITLE } from '$lib/config/gameBranding';

    interface Props {
        game: MasteryQuestGameRecord;
    }

    let { game }: Props = $props();

    const studentSlots = $derived(getStudentSlotIndices(game));
    const standings = $derived(getLeaderboardStandings(game));

    function allMessages(): TeachingMessage[] {
        const msgs: TeachingMessage[] = [...game.mq.broadcastMessages];
        for (const [slot, state] of Object.entries(game.mq.studentStates)) {
            for (const msg of state.chatHistory) {
                if (!msgs.find(m => m.id === msg.id)) {
                    msgs.push(msg);
                }
            }
        }
        return msgs.sort((a, b) => a.timestamp - b.timestamp);
    }

    function masteryColor(pct: number, threshold: number): string {
        if (pct >= threshold) return 'oklch(0.72 0.22 145)';
        if (pct >= 60) return 'oklch(0.72 0.18 210)';
        if (pct >= 30) return 'oklch(0.72 0.18 60)';
        return 'oklch(0.65 0.18 30)';
    }
</script>

<div class="observer-dashboard">
    <header class="obs-header">
        <h1>{GAME_TITLE}: <span class="topic">{game.mq.topic}</span></h1>
        <span class="observer-badge">Observer View</span>
    </header>

    <div class="obs-body">
        <!-- Student progress grid -->
        <section class="student-grid">
            <h2>Student Progress</h2>
            <div class="grid">
                {#each studentSlots as slot}
                    {@const state = game.mq.studentStates[String(slot)]}
                    {@const player = game.players[slot]}
                    {@const struggling = state ? isStruggling(state) : false}
                    {@const strugglingSkills = state ? getStrugglingSubSkillIds(state) : []}
                    {#if state}
                        <div class="student-card" class:struggling>
                            <div class="card-header">
                                <span class="student-name">{player?.name ?? `Student ${slot + 1}`}</span>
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
                                        <span class="skill-label" title={skill.description}>
                                            {#if isStrugglingSkill}
                                                <span class="warn-dot" title="Struggling here">⚠</span>
                                            {/if}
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
                        </div>
                    {/if}
                {/each}
            </div>
        </section>

        <!-- Chat feed + leaderboard -->
        <aside class="obs-sidebar">
            <div class="leaderboard-section">
                <h2>Leaderboard</h2>
                <ol class="standings">
                    {#each standings as s}
                        <li class="standing">
                            <span class="rank">#{s.rank}</span>
                            <span class="name">{s.name}</span>
                            <span class="pct" style="color: {masteryColor(s.overallMastery, game.mq.masteryThreshold)}">
                                {#if s.masteredAt}★{:else}{s.overallMastery}%{/if}
                            </span>
                        </li>
                    {/each}
                </ol>
            </div>

            <div class="chat-feed-section">
                <h2>All Messages</h2>
                <div class="chat-feed">
                    {#each allMessages() as msg (msg.id)}
                        {@const sender =
                            msg.role === 'teacher'
                                ? msg.broadcast
                                    ? '[Teacher → All]'
                                    : `[Teacher → ${game.players[msg.targetSlot ?? 0]?.name ?? 'Student'}]`
                                : msg.studentKind === 'question'
                                  ? `[${game.players[msg.targetSlot ?? 0]?.name ?? 'Student'} · question]`
                                  : `[${game.players[msg.targetSlot ?? 0]?.name ?? 'Student'}]`}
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
                </div>
            </div>
        </aside>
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
        gap: 1rem;
        padding: 0.625rem 1rem;
        background: oklch(0.12 0.01 240);
        border-bottom: 1px solid oklch(0.22 0.02 240);
        flex-shrink: 0;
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
    .observer-badge {
        font-size: 0.7rem;
        background: oklch(0.25 0.08 270);
        color: oklch(0.8 0.12 270);
        border: 1px solid oklch(0.38 0.12 270);
        border-radius: 0.25rem;
        padding: 0.15rem 0.5rem;
        font-weight: 700;
        text-transform: uppercase;
    }
    .obs-body {
        flex: 1;
        display: flex;
        overflow: hidden;
        gap: 0;
    }
    .student-grid {
        flex: 1;
        overflow-y: auto;
        padding: 0.75rem;
    }
    h2 {
        font-size: 0.78rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: oklch(0.5 0.02 240);
        margin-bottom: 0.5rem;
    }
    .grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
        gap: 0.75rem;
    }
    .student-card {
        background: oklch(0.14 0.01 240);
        border: 1px solid oklch(0.25 0.02 240);
        border-radius: 0.5rem;
        padding: 0.75rem;
    }
    .student-card.struggling {
        border-color: oklch(0.55 0.15 30);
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
    .warn-dot {
        color: oklch(0.72 0.18 50);
        margin-right: 0.2rem;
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
    .obs-sidebar {
        width: 280px;
        flex-shrink: 0;
        border-left: 1px solid oklch(0.22 0.02 240);
        display: flex;
        flex-direction: column;
        overflow: hidden;
    }
    .leaderboard-section {
        padding: 0.75rem;
        border-bottom: 1px solid oklch(0.22 0.02 240);
        flex-shrink: 0;
    }
    .standings {
        list-style: none;
        padding: 0;
        margin: 0;
    }
    .standing {
        display: flex;
        gap: 0.375rem;
        align-items: center;
        padding: 0.2rem 0;
        font-size: 0.8rem;
    }
    .rank {
        color: oklch(0.5 0.02 240);
        min-width: 1.5rem;
    }
    .name {
        flex: 1;
        color: oklch(0.8 0.02 240);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .pct {
        font-variant-numeric: tabular-nums;
    }
    .chat-feed-section {
        flex: 1;
        overflow-y: auto;
        padding: 0.75rem;
        display: flex;
        flex-direction: column;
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
