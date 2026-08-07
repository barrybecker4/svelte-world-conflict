<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { page } from '$app/stores';
    import { goto } from '$app/navigation';
    import { createGamePageSession } from '$lib/client/composables/useGamePageSession.svelte';
    import GamePlayingView from '$lib/components/game/GamePlayingView.svelte';
    import ObserverDashboard from '$lib/components/game/ObserverDashboard.svelte';
    import type { MasteryQuestGameRecord } from '@mastery-quest/game-core/types';
    import { GAME_TITLE } from '$lib/config/gameBranding';

    let { data } = $props();

    const gameId = $page.params.gameId;

    let slotIndex = $state<number | null>(null);
    let claimId = $state<string | null>(null);
    let isObserver = $state(false);
    let initError = $state<string | null>(null);

    let session = $state<ReturnType<typeof createGamePageSession> | null>(null);

    onMount(() => {
        if (!gameId) {
            goto('/');
            return;
        }
        const stored = localStorage.getItem(`mq_claim_${gameId}`);
        if (!stored) {
            goto(`/?join=${gameId}`);
            return;
        }
        try {
            const parsed = JSON.parse(stored) as { slotIndex: number; claimId: string };
            slotIndex = parsed.slotIndex;
            claimId = parsed.claimId;
        } catch {
            goto('/');
            return;
        }

        session = createGamePageSession({
            gameId,
            slotIndex: slotIndex!,
            claimId: claimId!,
            sessionWorkerUrl: data.sessionWorkerUrl
        });
    });

    $effect(() => {
        if (session?.game && slotIndex != null) {
            const role = session.game.playerRoles[String(slotIndex)];
            isObserver = role === 'observer';
        }
    });

    onDestroy(() => {
        session?.destroy();
    });

    async function startGame() {
        await fetch(`/api/game/${gameId}/start`, { method: 'POST' });
    }
</script>

<svelte:head>
    <title>{session?.game ? `${session.game.mq.topic} — ${GAME_TITLE}` : GAME_TITLE}</title>
</svelte:head>

{#if initError}
    <div class="error-screen">
        <p>{initError}</p>
        <a href="/">Home</a>
    </div>
{:else if !session || session.phase === 'loading'}
    <div class="loading-screen">
        <p>Connecting to classroom…</p>
    </div>
{:else if session.phase === 'lobby' && session.game}
    <div class="lobby-screen">
        <h2>Waiting for students to join…</h2>
        <p class="lobby-topic">Topic: <strong>{session.game.mq.topic}</strong></p>
        <div class="lobby-id">
            <span class="lobby-id-label">Game ID</span>
            <code class="lobby-id-code">{gameId}</code>
        </div>
        <ul class="lobby-players">
            {#each session.game.players as player}
                {#if (session.game.playerRoles[String(player.slotIndex)] ?? 'student') === 'student'}
                    {@const joined = (session.game.claimedSlots ?? []).includes(String(player.slotIndex))}
                    <li class:you={player.slotIndex === slotIndex} class:joined>
                        <span class="lobby-dot" class:joined></span>
                        {player.name || `Slot ${player.slotIndex + 1}`}
                        {#if player.slotIndex === slotIndex}
                            (you){/if}
                    </li>
                {/if}
            {/each}
        </ul>
        {#if slotIndex === 0}
            <button class="start-btn" onclick={() => startGame()}>Start now</button>
        {/if}
    </div>
{:else if session.phase === 'completed' && session.game}
    <div class="completed-screen">
        <h2>Classroom Complete!</h2>
        <p>Topic: {session.game.mq.topic}</p>
        <ol>
            {#each session.game.mq.winnersInOrder as winnerSlot, i}
                <li>{i + 1}. {session.game.players[winnerSlot]?.name ?? `Student ${winnerSlot + 1}`}</li>
            {/each}
        </ol>
        <a href="/">Home</a>
    </div>
{:else if session.game && slotIndex != null}
    {#if isObserver}
        <ObserverDashboard game={session.game} />
    {:else}
        <GamePlayingView
            game={session.game}
            mySlotIndex={slotIndex}
            streamingMsg={session.streamingMsg}
            broadcastStreamingMsg={session.broadcastStreamingMsg}
            celebratingSubSkill={session.celebratingSubSkill}
            celebratingMastered={session.celebratingMastered}
            latestConceptImageUrl={session.latestConceptImageUrl}
            onSend={(text, kind) => {
                if (kind === 'question') session?.sendQuestion(text);
                else session?.sendAnswer(text);
            }}
        />
    {/if}
    {#if session.error}
        <div class="toast-error">{session.error}</div>
    {/if}
{/if}

<style>
    .loading-screen,
    .error-screen,
    .lobby-screen,
    .completed-screen {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        min-height: 100dvh;
        padding: 2rem;
        gap: 1rem;
        text-align: center;
    }
    .lobby-topic {
        color: oklch(0.7 0.02 240);
        font-size: 0.95rem;
    }
    .lobby-id {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.375rem;
        background: oklch(0.14 0.01 240);
        border: 1px solid oklch(0.28 0.02 240);
        border-radius: 0.5rem;
        padding: 0.75rem 1.5rem;
    }
    .lobby-id-label {
        font-size: 0.7rem;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        color: oklch(0.5 0.02 240);
    }
    .lobby-id-code {
        font-size: 1.1rem;
        font-family: monospace;
        color: oklch(0.88 0.08 210);
        letter-spacing: 0.04em;
    }
    .lobby-players {
        list-style: none;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        min-width: 200px;
    }
    .lobby-players li {
        display: flex;
        align-items: center;
        gap: 0.625rem;
        padding: 0.5rem 0.75rem;
        background: oklch(0.14 0.01 240);
        border: 1px solid oklch(0.22 0.01 240);
        border-radius: 0.375rem;
        font-size: 0.9rem;
        color: oklch(0.65 0.02 240);
    }
    .lobby-players li.joined {
        color: oklch(0.85 0.02 240);
        border-color: oklch(0.35 0.08 145);
    }
    .lobby-players li.you {
        color: oklch(0.8 0.12 210);
    }
    .lobby-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: oklch(0.35 0.02 240);
        flex-shrink: 0;
    }
    .lobby-dot.joined {
        background: oklch(0.65 0.18 145);
    }
    .start-btn {
        padding: 0.6rem 1.5rem;
        background: oklch(0.55 0.18 210);
        border: none;
        border-radius: 0.375rem;
        color: white;
        font-size: 0.9rem;
        font-weight: 600;
        cursor: pointer;
        margin-top: 0.5rem;
    }
    .start-btn:hover {
        background: oklch(0.62 0.2 210);
    }
    .toast-error {
        position: fixed;
        bottom: 1rem;
        left: 50%;
        transform: translateX(-50%);
        background: oklch(0.3 0.15 20);
        border: 1px solid #f87171;
        color: #fca5a5;
        padding: 0.6rem 1.25rem;
        border-radius: 0.5rem;
        font-size: 0.85rem;
        z-index: 200;
    }
</style>
