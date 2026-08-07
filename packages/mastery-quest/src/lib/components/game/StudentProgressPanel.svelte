<script lang="ts">
    import type { MasteryQuestGameRecord, StudentState } from '@mastery-quest/game-core/types';
    import { getStudentSlotIndices } from '@mastery-quest/game-core/mastery';

    interface Props {
        game: MasteryQuestGameRecord;
        mySlotIndex: number;
        latestConceptImageUrl?: string | null;
    }

    let { game, mySlotIndex, latestConceptImageUrl = null }: Props = $props();

    const myState = $derived(game.mq.studentStates[String(mySlotIndex)]);

    function masteryColor(pct: number): string {
        if (pct >= game.mq.masteryThreshold) return 'oklch(0.72 0.22 145)';
        if (pct >= 60) return 'oklch(0.72 0.18 210)';
        if (pct >= 30) return 'oklch(0.72 0.18 60)';
        return 'oklch(0.6 0.15 30)';
    }

    const peerSlots = $derived(getStudentSlotIndices(game).filter(i => i !== mySlotIndex));
</script>

<aside class="progress-panel" aria-label="Progress">
    {#if myState}
        <div class="my-progress">
            <h3>Your Progress</h3>
            <ul class="skill-list">
                {#each game.mq.subSkills as skill}
                    {@const pct = myState.subSkillMastery[skill.id] ?? 0}
                    {@const mastered = pct >= game.mq.masteryThreshold}
                    <li class="skill-row">
                        <div class="skill-header">
                            <span class="skill-name" class:current={skill.id === myState.currentSubSkillId}>
                                {skill.name}
                            </span>
                            <span class="skill-pct" style="color: {masteryColor(pct)}">
                                {#if mastered}✓{:else}{pct}%{/if}
                            </span>
                        </div>
                        <div class="mastery-bar">
                            <div
                                class="mastery-bar-fill"
                                class:mastered
                                style="width: {pct}%; background: {masteryColor(pct)};"
                            ></div>
                        </div>
                    </li>
                {/each}
            </ul>
            <div class="overall-row">
                <span>Overall</span>
                {#if myState.masteredAt}
                    <strong class="mastered-label">Mastered</strong>
                {:else}
                    <strong style="color: {masteryColor(myState.overallMastery)}"
                        >{myState.overallMastery}%</strong
                    >
                {/if}
            </div>
            {#if !myState.masteredAt}
                <p class="overall-hint">Master each skill (≥{game.mq.masteryThreshold}%) to finish</p>
            {/if}
        </div>
    {/if}

    {#if latestConceptImageUrl}
        <div class="concept-image-section">
            <h3>Concept</h3>
            <img src={latestConceptImageUrl} alt="Concept diagram" class="concept-image" />
        </div>
    {/if}

    {#if game.mq.showPeerProgress && peerSlots.length > 0}
        <div class="peer-progress">
            <h4>Classmates</h4>
            <ul class="peer-list">
                {#each peerSlots as slot}
                    {@const peerState = game.mq.studentStates[String(slot)]}
                    {@const peerName = game.players[slot]?.name ?? `Student ${slot + 1}`}
                    {#if peerState}
                        <li class="peer-row">
                            <span class="peer-name" title={peerName}>{peerName.slice(0, 10)}</span>
                            <div class="peer-bar">
                                <div class="peer-bar-fill" style="width: {peerState.overallMastery}%"></div>
                            </div>
                            <span class="peer-pct">{peerState.overallMastery}%</span>
                        </li>
                    {/if}
                {/each}
            </ul>
        </div>
    {/if}
</aside>

<style>
    .progress-panel {
        background: oklch(0.14 0.01 240);
        border: 1px solid oklch(0.25 0.02 240);
        border-radius: 0.5rem;
        padding: 0.875rem;
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }
    h3 {
        font-size: 0.8rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: oklch(0.55 0.02 240);
        margin-bottom: 0.5rem;
    }
    h4 {
        font-size: 0.75rem;
        font-weight: 600;
        color: oklch(0.5 0.02 240);
        margin-bottom: 0.375rem;
    }
    .skill-list {
        list-style: none;
        padding: 0;
        margin: 0;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }
    .skill-row {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
    }
    .skill-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
    }
    .skill-name {
        font-size: 0.78rem;
        color: oklch(0.72 0.02 240);
    }
    .skill-name.current {
        color: oklch(0.88 0.08 210);
        font-weight: 600;
    }
    .skill-pct {
        font-size: 0.75rem;
        font-weight: 600;
    }
    .mastery-bar {
        height: 5px;
        border-radius: 3px;
        background: oklch(0.22 0.01 240);
        overflow: hidden;
    }
    .mastery-bar-fill {
        height: 100%;
        border-radius: 3px;
        transition: width 0.5s ease;
    }
    .overall-row {
        display: flex;
        justify-content: space-between;
        padding-top: 0.5rem;
        border-top: 1px solid oklch(0.22 0.01 240);
        font-size: 0.85rem;
        color: oklch(0.7 0.02 240);
    }
    .mastered-label {
        color: oklch(0.72 0.22 145);
        font-weight: 700;
    }
    .overall-hint {
        margin: 0.25rem 0 0;
        font-size: 0.7rem;
        color: oklch(0.55 0.02 240);
        line-height: 1.3;
    }
    .concept-image-section {
        display: flex;
        flex-direction: column;
        gap: 0.375rem;
    }
    .concept-image {
        width: 100%;
        border-radius: 0.375rem;
        border: 1px solid oklch(0.28 0.02 240);
        display: block;
    }
    .peer-list {
        list-style: none;
        padding: 0;
        margin: 0;
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
    }
    .peer-row {
        display: flex;
        align-items: center;
        gap: 0.375rem;
    }
    .peer-name {
        font-size: 0.75rem;
        color: oklch(0.6 0.02 240);
        min-width: 5rem;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .peer-bar {
        flex: 1;
        height: 4px;
        background: oklch(0.22 0.01 240);
        border-radius: 2px;
        overflow: hidden;
    }
    .peer-bar-fill {
        height: 100%;
        background: oklch(0.55 0.1 240);
        border-radius: 2px;
        transition: width 0.5s ease;
    }
    .peer-pct {
        font-size: 0.7rem;
        color: oklch(0.5 0.02 240);
        min-width: 2.25rem;
        text-align: right;
    }
</style>
