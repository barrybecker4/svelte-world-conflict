<script lang="ts">
    import type { MasteryQuestGameRecord, StudentMessageKind } from '@mastery-quest/game-core/types';
    import TeacherChat from './TeacherChat.svelte';
    import StudentProgressPanel from './StudentProgressPanel.svelte';
    import Leaderboard from './Leaderboard.svelte';
    import MasteryUnlockOverlay from './MasteryUnlockOverlay.svelte';
    import { GAME_TITLE } from '#lib/config/gameBranding.js';

    interface StreamingMsg {
        id?: string;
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
        onSend: (text: string, kind: StudentMessageKind) => void;
    }

    let {
        game,
        mySlotIndex,
        streamingMsg,
        broadcastStreamingMsg,
        celebratingSubSkill,
        celebratingMastered,
        latestConceptImageUrl,
        onSend
    }: Props = $props();

    let showSubSkillCelebration = $state(false);
    let showMasteredCelebration = $state(false);
    let celebrationSubSkillName = $state('');

    $effect(() => {
        if (celebratingSubSkill) {
            const skill = game.mq.subSkills.find(s => s.id === celebratingSubSkill);
            celebrationSubSkillName = skill?.name ?? celebratingSubSkill;
            showSubSkillCelebration = true;
        }
    });

    $effect(() => {
        if (celebratingMastered) showMasteredCelebration = true;
    });

    const myPlayer = $derived(game.players[mySlotIndex]);
    const streaming = $derived(
        !!(streamingMsg && !streamingMsg.complete) || !!(broadcastStreamingMsg && !broadcastStreamingMsg.complete)
    );

    const PANEL_MIN = 200;
    const PANEL_MAX = 600;
    const PANEL_STEP = 20;
    let panelWidth = $state(300);
    let dragging = $state(false);

    function clampPanelWidth(width: number) {
        return Math.min(PANEL_MAX, Math.max(PANEL_MIN, width));
    }

    function onResizeStart(e: MouseEvent) {
        e.preventDefault();
        dragging = true;
        const startX = e.clientX;
        const startWidth = panelWidth;

        function onMove(ev: MouseEvent) {
            const delta = startX - ev.clientX;
            panelWidth = clampPanelWidth(startWidth + delta);
        }

        function onUp() {
            dragging = false;
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
        }

        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
    }

    function onResizeKeydown(e: KeyboardEvent) {
        if (e.key === 'ArrowLeft') {
            e.preventDefault();
            panelWidth = clampPanelWidth(panelWidth + PANEL_STEP);
        } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            panelWidth = clampPanelWidth(panelWidth - PANEL_STEP);
        } else if (e.key === 'Home') {
            e.preventDefault();
            panelWidth = PANEL_MAX;
        } else if (e.key === 'End') {
            e.preventDefault();
            panelWidth = PANEL_MIN;
        }
    }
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
    <main class="game-main" class:dragging>
        <div class="chat-area">
            <TeacherChat
                {game}
                {mySlotIndex}
                {streamingMsg}
                {broadcastStreamingMsg}
                {onSend}
                disabled={streaming}
            />
        </div>
        <div
            class="resize-handle"
            role="slider"
            tabindex="0"
            aria-label="Resize panel"
            aria-orientation="horizontal"
            aria-valuemin={PANEL_MIN}
            aria-valuemax={PANEL_MAX}
            aria-valuenow={panelWidth}
            onmousedown={onResizeStart}
            onkeydown={onResizeKeydown}
        ></div>
        <aside class="side-panel" style="width: {panelWidth}px">
            <StudentProgressPanel {game} {mySlotIndex} {latestConceptImageUrl} />
        </aside>
    </main>

    {#if showSubSkillCelebration && !showMasteredCelebration}
        <MasteryUnlockOverlay
            type="subSkill"
            name={celebrationSubSkillName}
            onDismiss={() => {
                showSubSkillCelebration = false;
            }}
        />
    {/if}

    {#if showMasteredCelebration}
        <MasteryUnlockOverlay
            type="overall"
            name={game.mq.topic}
            onDismiss={() => {
                showMasteredCelebration = false;
            }}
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
    .topic {
        color: oklch(0.85 0.04 240);
        font-weight: 500;
    }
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
    .resize-handle {
        width: 5px;
        flex-shrink: 0;
        cursor: col-resize;
        background: oklch(0.22 0.02 240);
        transition: background 0.15s;
    }
    .resize-handle:hover,
    .resize-handle:focus-visible,
    .dragging .resize-handle {
        background: oklch(0.55 0.18 210);
    }
    .resize-handle:focus-visible {
        outline: 2px solid oklch(0.55 0.18 210);
        outline-offset: 1px;
    }
    .dragging {
        cursor: col-resize;
        user-select: none;
    }
    .side-panel {
        flex-shrink: 0;
        padding: 0.5rem 0.5rem 0.5rem 0;
        overflow-y: auto;
    }
    @media (max-width: 640px) {
        .resize-handle {
            display: none;
        }
        .game-main {
            flex-direction: column;
        }
        .side-panel {
            width: 100% !important;
            padding: 0 0.5rem 0.5rem;
        }
    }
</style>
