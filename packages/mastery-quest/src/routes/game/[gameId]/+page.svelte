<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { page } from '$app/state';
    import { goto } from '$app/navigation';
    import { createGamePageSession } from '#lib/client/composables/useGamePageSession.svelte';
    import GamePlayingView from '#lib/components/game/GamePlayingView.svelte';
    import ObserverDashboard from '#lib/components/game/ObserverDashboard.svelte';
    import { GAME_TITLE } from '#lib/config/gameBranding.js';

    let { data } = $props();

    const gameId = $derived(page.params.gameId);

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
        {#if session?.error}
            <p class="hint">{session.error}</p>
        {/if}
    </div>
{:else if session.phase === 'error'}
    <div class="error-screen">
        <p>{session.error ?? 'Could not connect to the classroom session.'}</p>
        <p class="hint">Is the session worker running on port 8790?</p>
        <a href="/">Home</a>
    </div>
{:else if session.phase === 'completed' && session.game}
    {#if isObserver}
        <ObserverDashboard game={session.game} readOnly />
    {:else}
        <div class="completed-screen">
            <h2>Classroom ended</h2>
            <p>Topic: {session.game.mq.topic}</p>
            <p class="hint">This classroom is read-only until it is purged.</p>
            {#if session.game.mq.winnersInOrder.length > 0}
                <ol>
                    {#each session.game.mq.winnersInOrder as winnerSlot, i}
                        <li>{i + 1}. {session.game.players[winnerSlot]?.name ?? `Student ${winnerSlot + 1}`}</li>
                    {/each}
                </ol>
            {/if}
            <a href="/">Home</a>
        </div>
    {/if}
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
    .hint {
        color: oklch(0.6 0.02 240);
        font-size: 0.9rem;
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
