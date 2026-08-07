<script lang="ts">
    import { goto } from '$app/navigation';
    import { page } from '$app/stores';
    import { onMount } from 'svelte';
    import { Button, Panel, HostSignInPrompt, BackToGamesLink } from 'shared-ui';
    import type { MasteryQuestGameRecord } from '@mastery-quest/game-core/types';
    import { GAME_TITLE } from '$lib/config/gameBranding';
    import { PLAYER_NAME_MAX_LENGTH } from 'multiplayer-framework/shared';
    import { countClaimedStudents, hasOpenStudentSeat } from '@mastery-quest/game-core/gameRecord';

    let { data } = $props();

    const initialName = loadStoredName();
    let playerName = $state(initialName);
    let nameConfirmed = $state(!!initialName);
    let openGames = $state<MasteryQuestGameRecord[]>([]);
    let loadingGames = $state(false);
    let joinError = $state<string | null>(null);
    let inviteToken = $state('');
    let pendingJoinGameId = $state<string | null>(null);

    function loadStoredName(): string {
        try {
            return localStorage.getItem('mq_player_name') ?? '';
        } catch {
            return '';
        }
    }

    onMount(() => {
        const joinParam = $page.url.searchParams.get('join');
        if (joinParam) {
            pendingJoinGameId = joinParam;
            if (nameConfirmed) void joinGame(joinParam);
        }
    });

    function confirmName() {
        const name = playerName.trim();
        if (!name) return;
        try {
            localStorage.setItem('mq_player_name', name);
        } catch {}
        nameConfirmed = true;
        void loadOpenGames();
        if (pendingJoinGameId) void joinGame(pendingJoinGameId);
    }

    async function loadOpenGames() {
        loadingGames = true;
        try {
            const res = await fetch('/api/games/open');
            if (res.ok) {
                const d = (await res.json()) as { games: MasteryQuestGameRecord[] };
                openGames = d.games;
            }
        } catch {
            // silently fail
        } finally {
            loadingGames = false;
        }
    }

    async function joinGame(gameId: string) {
        joinError = null;
        const name = playerName.trim() || 'Student';
        try {
            const claimId = crypto.randomUUID();
            const res = await fetch(`/api/game/${gameId}/join`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerName: name, claimId })
            });
            const result = (await res.json()) as { playerSlotIndex?: number; claimId?: string; error?: string };
            if (!res.ok || result.playerSlotIndex == null) {
                joinError = result.error ?? 'Failed to join';
                return;
            }
            localStorage.setItem(
                `mq_claim_${gameId}`,
                JSON.stringify({
                    slotIndex: result.playerSlotIndex,
                    claimId: result.claimId
                })
            );
            pendingJoinGameId = null;
            goto(`/game/${gameId}`);
        } catch {
            joinError = 'Failed to join classroom';
        }
    }

    function goToInvite() {
        const token = inviteToken.trim();
        if (!token) return;
        // Accept full URL or raw token
        const match = token.match(/\/join\/([A-Za-z0-9]+)/);
        goto(`/join/${match?.[1] ?? token}`);
    }

    const isSignedIn = $derived(!!data.user?.emailVerified);
</script>

<svelte:head>
    <title>{GAME_TITLE}</title>
</svelte:head>

<main class="home-page">
    <div class="home-back">
        <BackToGamesLink />
    </div>
    <header class="hero">
        <h1>Mastery Quest</h1>
        <p class="tagline">AI-powered classrooms. Learn at your own pace.</p>
    </header>

    {#if !nameConfirmed}
        <Panel customClass="name-panel">
            <h2>Enter your name to get started</h2>
            <div class="name-row">
                <input
                    bind:value={playerName}
                    placeholder="Your name"
                    class="text-input"
                    maxlength={PLAYER_NAME_MAX_LENGTH}
                    onkeydown={e => e.key === 'Enter' && confirmName()}
                    data-testid="player-name-input"
                />
                <Button variant="primary" onclick={confirmName}>Continue</Button>
            </div>
        </Panel>
    {:else}
        <div class="actions">
            {#if isSignedIn}
                <Button variant="primary" onclick={() => goto('/configure')} data-testid="new-game-btn">
                    Create New Classroom
                </Button>
            {:else}
                <HostSignInPrompt
                    message="Sign in with email to host a classroom"
                    loginPath="/login?next=/configure"
                />
            {/if}

            <div class="quick-join">
                <input
                    bind:value={inviteToken}
                    placeholder="Paste invite link or token"
                    class="text-input"
                    onkeydown={e => e.key === 'Enter' && goToInvite()}
                />
                <Button variant="secondary" onclick={goToInvite}>Join with invite</Button>
            </div>
        </div>

        {#if joinError}
            <p class="error-msg">{joinError}</p>
        {/if}

        <section class="open-games">
            <h2>Public Classrooms</h2>
            {#if loadingGames}
                <p class="loading-hint">Loading…</p>
            {:else if openGames.length === 0}
                <p class="empty-hint">No public classrooms with open seats. Create one or use an invite link.</p>
            {:else}
                <ul class="game-list">
                    {#each openGames as game}
                        <li class="game-row">
                            <div class="game-info">
                                <span class="game-topic">{game.mq.topic}</span>
                                <span class="game-meta">
                                    {countClaimedStudents(game)}/{game.maxStudents} students · {game.mq.subSkills
                                        .length} sub-skills
                                </span>
                            </div>
                            <div class="game-roster">
                                {#each game.players as player}
                                    {#if (game.playerRoles[String(player.slotIndex)] ?? 'student') === 'student'}
                                        {@const claimed = (game.claimedSlots ?? []).includes(String(player.slotIndex))}
                                        <span class="slot {claimed ? 'taken' : 'empty'}" title={player.name}>
                                            {claimed
                                                ? player.name.slice(0, 12) || `Student ${player.slotIndex + 1}`
                                                : 'Empty'}
                                        </span>
                                    {/if}
                                {/each}
                            </div>
                            {#if hasOpenStudentSeat(game)}
                                <button
                                    type="button"
                                    class="join-btn"
                                    data-testid="lobby-join-button"
                                    onclick={() => joinGame(game.gameId)}
                                >
                                    Join as student
                                </button>
                            {/if}
                        </li>
                    {/each}
                </ul>
            {/if}
            <button class="refresh-btn" onclick={loadOpenGames}>Refresh</button>
        </section>
    {/if}
</main>

<style>
    .home-page {
        position: relative;
        max-width: 640px;
        margin: 0 auto;
        padding: 2rem 1rem;
        display: flex;
        flex-direction: column;
        gap: 1.5rem;
    }
    .home-back {
        align-self: flex-start;
    }
    .hero {
        text-align: center;
    }
    h1 {
        font-size: 2.5rem;
        font-weight: 800;
        color: oklch(0.72 0.18 210);
    }
    .tagline {
        font-size: 1rem;
        color: oklch(0.6 0.03 240);
        margin-top: 0.25rem;
    }
    h2 {
        font-size: 1.1rem;
        font-weight: 600;
        margin-bottom: 0.75rem;
    }
    .name-row {
        display: flex;
        gap: 0.5rem;
    }
    .text-input {
        flex: 1;
        background: oklch(0.16 0.01 240);
        border: 1px solid oklch(0.3 0.02 240);
        border-radius: 0.375rem;
        padding: 0.5rem 0.75rem;
        font-size: 0.9rem;
        color: oklch(0.9 0.02 240);
    }
    .actions {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }
    .quick-join {
        display: flex;
        gap: 0.5rem;
    }
    .error-msg {
        color: #f87171;
        font-size: 0.9rem;
    }
    .open-games {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }
    .loading-hint,
    .empty-hint {
        font-size: 0.85rem;
        color: oklch(0.5 0.02 240);
        text-align: center;
        padding: 1rem;
    }
    .game-list {
        list-style: none;
        padding: 0;
        margin: 0;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }
    .game-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.75rem;
        background: oklch(0.15 0.01 240);
        border: 1px solid oklch(0.25 0.02 240);
        border-radius: 0.5rem;
        padding: 0.75rem 1rem;
        flex-wrap: wrap;
    }
    .game-info {
        display: flex;
        flex-direction: column;
        gap: 0.125rem;
    }
    .game-topic {
        font-size: 0.95rem;
        font-weight: 600;
        color: oklch(0.88 0.02 240);
    }
    .game-meta {
        font-size: 0.75rem;
        color: oklch(0.55 0.02 240);
    }
    .game-roster {
        display: flex;
        gap: 0.375rem;
        flex-wrap: wrap;
    }
    .slot {
        padding: 0.25rem 0.5rem;
        border-radius: 0.25rem;
        font-size: 0.75rem;
        border: 1px solid oklch(0.25 0.02 240);
    }
    .slot.taken {
        background: oklch(0.22 0.02 240);
        color: oklch(0.75 0.02 240);
    }
    .slot.empty {
        background: transparent;
        color: oklch(0.5 0.02 240);
        font-style: italic;
    }
    .join-btn {
        padding: 0.35rem 0.85rem;
        border-radius: 0.25rem;
        font-size: 0.8rem;
        font-weight: 600;
        background: oklch(0.25 0.12 210);
        color: oklch(0.88 0.1 210);
        cursor: pointer;
        border: 1px solid oklch(0.4 0.15 210);
    }
    .join-btn:hover {
        background: oklch(0.32 0.15 210);
    }
    .refresh-btn {
        align-self: flex-end;
        font-size: 0.8rem;
        background: none;
        border: none;
        color: oklch(0.55 0.02 240);
        cursor: pointer;
        text-decoration: underline;
    }
</style>
