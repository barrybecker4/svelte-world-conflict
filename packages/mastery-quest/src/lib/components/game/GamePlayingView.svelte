<script lang="ts">
    import type { MasteryQuestGameRecord } from '@mastery-quest/game-core/types';
    import TeacherChat from './TeacherChat.svelte';
    import StudentProgressPanel from './StudentProgressPanel.svelte';
    import Leaderboard from './Leaderboard.svelte';
    import MasteryUnlockOverlay from './MasteryUnlockOverlay.svelte';
    import { GAME_TITLE } from '$lib/config/gameBranding';

    interface StreamingMsg {
        content: string;
        broadcast: boolean;
        imageUrl?: string;
        complete?: boolean;
    }

    interface Props {
        game: MasteryQuestGameRecord;
        mySlotIndex: number;
        streamingMsg: StreamingMsg | null;
        broadcastStreamingMsg: StreamingMsg | null;
        celebratingSubSkill: string | null;
        celebratingMastered: boolean;
        latestConceptImageUrl: string | null;
        onSend: (text: string) => void;
        onRaiseHand: () => void;
    }

    let {
        game,
        mySlotIndex,
        streamingMsg,
        broadcastStreamingMsg,
        celebratingSubSkill,
        celebratingMastered,
        latestConceptImageUrl,
        onSend,
        onRaiseHand
    }: Props = $props();

    let showSubSkillCelebration = $state(false);
    let showMasteredCelebration = $state(false);
    let celebrationSubSkillName = $state('');

    $effect(() => {
        if (celebratingSubSkill) {
            const skill = game.mq.subSkills.find((s) => s.id === celebratingSubSkill);
            celebrationSubSkillName = skill?.name ?? celebratingSubSkill;
            showSubSkillCelebration = true;
        }
    });

    $effect(() => {
        if (celebratingMastered) showMasteredCelebration = true;
    });

    const myPlayer = $derived(game.players[mySlotIndex]);
    const streaming = $derived(!!(streamingMsg?.content || broadcastStreamingMsg?.content));
</script>

<div class="game-view">
    <!-- Top bar -->
    <header class="game-topbar">
        <h1 class="game-title">{GAME_TITLE}: <span class="topic">{game.mq.topic}</span></h1>
        <div class="topbar-right">
            <Leaderboard {game} {mySlotIndex} />
        </div>
    </header>

    <!-- Main content -->
    <main class="game-main">
        <div class="chat-area">
            <TeacherChat
                {game}
                {mySlotIndex}
                {streamingMsg}
                {broadcastStreamingMsg}
                {onSend}
                onRaiseHand={onRaiseHand}
                disabled={streaming}
            />
        </div>
        <aside class="side-panel">
            <StudentProgressPanel {game} {mySlotIndex} {latestConceptImageUrl} />
        </aside>
    </main>

    {#if showSubSkillCelebration && !showMasteredCelebration}
        <MasteryUnlockOverlay
            type="subSkill"
            name={celebrationSubSkillName}
            onDismiss={() => { showSubSkillCelebration = false; }}
        />
    {/if}

    {#if showMasteredCelebration}
        <MasteryUnlockOverlay
            type="overall"
            name={game.mq.topic}
            onDismiss={() => { showMasteredCelebration = false; }}
        />
    {/if}
</div>

<style>
    .game-view {
        display: flex;
        flex-direction: column;
        height: 100dvh;
        overflow: hidden;
    }
    .game-topbar {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        padding: 0.625rem 1rem;
        background: oklch(0.12 0.01 240);
        border-bottom: 1px solid oklch(0.22 0.02 240);
        flex-shrink: 0;
        gap: 1rem;
    }
    .game-title {
        font-size: 1rem;
        font-weight: 700;
        color: oklch(0.72 0.18 210);
    }
    .topic { color: oklch(0.85 0.04 240); font-weight: 500; }
    .game-main {
        flex: 1;
        display: flex;
        gap: 0;
        overflow: hidden;
    }
    .chat-area {
        flex: 1;
        display: flex;
        flex-direction: column;
        padding: 0.5rem;
        overflow: hidden;
    }
    .side-panel {
        width: 220px;
        flex-shrink: 0;
        padding: 0.5rem 0.5rem 0.5rem 0;
        overflow-y: auto;
    }
    @media (max-width: 640px) {
        .game-main { flex-direction: column; }
        .side-panel { width: 100%; padding: 0 0.5rem 0.5rem; }
    }
</style>
