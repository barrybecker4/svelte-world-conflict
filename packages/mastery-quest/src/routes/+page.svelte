<script lang="ts">
    import { goto } from '$app/navigation';
    import { page } from '$app/state';
    import { onMount } from 'svelte';
    import { Button, Panel, HostSignInPrompt, BackToGamesLink, Modal } from 'shared-ui';
    import type { MasteryQuestGameRecord } from '@mastery-quest/game-core/types';
    import { GAME_TITLE } from '#lib/config/gameBranding.js';
    import { PLAYER_NAME_MAX_LENGTH } from 'multiplayer-framework/shared';
    import { countClaimedStudents, hasOpenStudentSeat } from '@mastery-quest/game-core/gameRecord';

    let { data } = $props();

    const initialName = loadStoredName();
    let playerName = $state(initialName);
    let nameConfirmed = $state(!!initialName);
    let openGames = $state<MasteryQuestGameRecord[]>([]);
    let myGames = $state<MasteryQuestGameRecord[]>([]);
    let loadingGames = $state(false);
    let loadingMine = $state(false);
    let joinError = $state<string | null>(null);
    let deleteError = $state<string | null>(null);
    let deleting = $state(false);
    let inviteToken = $state('');
    let pendingJoinGameId = $state<string | null>(null);
    let deleteTarget = $state<MasteryQuestGameRecord | null>(null);
    /** gameIds with a local seat claim (`mq_claim_*`) — Resume instead of Join */
    let claimedGameIds = $state<Set<string>>(new Set());

    const isSignedIn = $derived(!!data.user?.emailVerified);

    function loadStoredName(): string {
        try {
            return localStorage.getItem('mq_player_name') ?? '';
        } catch {
            return '';
        }
    }

    function loadClaimedGameIds(): Set<string> {
        const ids = new Set<string>();
        try {
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (key?.startsWith('mq_claim_')) {
                    ids.add(key.slice('mq_claim_'.length));
                }
            }
        } catch {
            // localStorage may be unavailable
        }
        return ids;
    }

    function hasLocalClaim(gameId: string): boolean {
        return claimedGameIds.has(gameId);
    }

    onMount(() => {
        const claims = loadClaimedGameIds();
        claimedGameIds = claims;
        const joinParam = page.url.searchParams.get('join');
        if (joinParam) {
            pendingJoinGameId = joinParam;
            if (nameConfirmed) {
                if (claims.has(joinParam)) {
                    goto(`/game/${joinParam}`);
                } else {
                    void joinGame(joinParam);
                }
            }
        }
        if (nameConfirmed) {
            void loadOpenGames();
            if (isSignedIn) void loadMyGames();
        }
    });

    function confirmName() {
        const name = playerName.trim();
        if (!name) return;
        try {
            localStorage.setItem('mq_player_name', name);
        } catch {}
        nameConfirmed = true;
        claimedGameIds = loadClaimedGameIds();
        void loadOpenGames();
        if (isSignedIn) void loadMyGames();
        if (pendingJoinGameId) {
            if (hasLocalClaim(pendingJoinGameId)) {
                goto(`/game/${pendingJoinGameId}`);
            } else {
                void joinGame(pendingJoinGameId);
            }
        }
    }

    function enterClassroom(gameId: string) {
        if (hasLocalClaim(gameId)) {
            goto(`/game/${gameId}`);
            return;
        }
        void joinGame(gameId);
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

    async function loadMyGames() {
        loadingMine = true;
        try {
            const res = await fetch('/api/games/mine');
            if (res.ok) {
                const d = (await res.json()) as { games: MasteryQuestGameRecord[] };
                myGames = d.games;
            }
        } catch {
            // silently fail
        } finally {
            loadingMine = false;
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
            claimedGameIds = new Set([...claimedGameIds, gameId]);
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

    function openDeleteModal(game: MasteryQuestGameRecord) {
        deleteError = null;
        deleteTarget = game;
    }

    function closeDeleteModal() {
        if (deleting) return;
        deleteTarget = null;
        deleteError = null;
    }

    async function confirmDelete() {
        if (!deleteTarget) return;
        deleting = true;
        deleteError = null;
        const gameId = deleteTarget.gameId;
        try {
            const res = await fetch(`/api/game/${gameId}`, { method: 'DELETE' });
            const result = (await res.json()) as { ok?: boolean; error?: string };
            if (!res.ok) {
                deleteError = result.error ?? 'Failed to delete classroom';
                return;
            }
            myGames = myGames.filter(g => g.gameId !== gameId);
            deleteTarget = null;
            void loadOpenGames();
        } catch {
            deleteError = 'Failed to delete classroom';
        } finally {
            deleting = false;
        }
    }

    const deleteStudentCount = $derived(deleteTarget ? countClaimedStudents(deleteTarget) : 0);
</script>

<svelte:head>
    <title>{GAME_TITLE}</title>
</svelte:head>

<main
    class="home-page"
    data-testid="home-screen"
    style="--home-bg-src: url('/images/mastery-quest-home-bg.png')"
>
    <div class="home-content">
        <Panel variant="glass" size="lg" blur={true} customClass="home-panel">
            <BackToGamesLink variant="overlay" />
            <header class="hero">
                <h1>Mastery Quest</h1>
                <p class="tagline">AI-powered classrooms. Learn at your own pace.</p>
            </header>

            {#if !nameConfirmed}
                <div class="name-gate">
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
                </div>
            {:else}
                <div class="actions">
                    {#if isSignedIn}
                        <Button variant="primary" onclick={() => goto('/configure')} data-testid="new-game-btn">
                            Create New Classroom
                        </Button>
                    {:else}
                        <HostSignInPrompt
                            message="Sign in with email to host a classroom"
                            loginPath={data.signInToConfigureUrl}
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

                {#if isSignedIn}
                    <section class="open-games" data-testid="my-classrooms">
                        <h2>My Classrooms</h2>
                        {#if loadingMine}
                            <p class="loading-hint">Loading…</p>
                        {:else if myGames.length === 0}
                            <p class="empty-hint">You have not created any classrooms yet.</p>
                        {:else}
                            <ul class="game-list">
                                {#each myGames as game (game.gameId)}
                                    <li class="game-row">
                                        <div class="game-info">
                                            <span class="game-topic">{game.mq.topic}</span>
                                            <span class="game-meta">
                                                {game.visibility} · {game.status.toLowerCase()} ·
                                                {countClaimedStudents(game)}/{game.maxStudents} students
                                            </span>
                                        </div>
                                        <div class="game-actions">
                                            <button
                                                type="button"
                                                class="join-btn"
                                                data-testid="open-classroom-button"
                                                onclick={() => goto(`/game/${game.gameId}`)}
                                            >
                                                Open
                                            </button>
                                            <button
                                                type="button"
                                                class="delete-btn"
                                                data-testid="delete-classroom-button"
                                                onclick={() => openDeleteModal(game)}
                                            >
                                                Delete
                                            </button>
                                        </div>
                                    </li>
                                {/each}
                            </ul>
                        {/if}
                        <button class="refresh-btn" type="button" onclick={loadMyGames}>Refresh</button>
                    </section>
                {/if}

                <section class="open-games">
                    <h2>Public Classrooms</h2>
                    {#if loadingGames}
                        <p class="loading-hint">Loading…</p>
                    {:else if openGames.length === 0}
                        <p class="empty-hint">
                            No public classrooms with open seats. Create one or use an invite link.
                        </p>
                    {:else}
                        <ul class="game-list">
                            {#each openGames as game (game.gameId)}
                                <li class="game-row">
                                    <div class="game-info">
                                        <span class="game-topic">{game.mq.topic}</span>
                                        <span class="game-meta">
                                            {countClaimedStudents(game)}/{game.maxStudents} students ·
                                            {game.mq.subSkills.length} sub-skills
                                        </span>
                                    </div>
                                    <div class="game-roster">
                                        {#each game.players as player}
                                            {#if (game.playerRoles[String(player.slotIndex)] ?? 'student') === 'student'}
                                                {@const claimed = (game.claimedSlots ?? []).includes(
                                                    String(player.slotIndex)
                                                )}
                                                <span class="slot {claimed ? 'taken' : 'empty'}" title={player.name}>
                                                    {claimed
                                                        ? player.name.slice(0, 12) ||
                                                          `Student ${player.slotIndex + 1}`
                                                        : 'Empty'}
                                                </span>
                                            {/if}
                                        {/each}
                                    </div>
                                    {#if hasLocalClaim(game.gameId) || hasOpenStudentSeat(game)}
                                        <button
                                            type="button"
                                            class="join-btn"
                                            data-testid="lobby-join-button"
                                            onclick={() => enterClassroom(game.gameId)}
                                        >
                                            {hasLocalClaim(game.gameId) ? 'Resume' : 'Join as student'}
                                        </button>
                                    {/if}
                                </li>
                            {/each}
                        </ul>
                    {/if}
                    <button class="refresh-btn" type="button" onclick={loadOpenGames}>Refresh</button>
                </section>
            {/if}
        </Panel>
    </div>
</main>

<Modal
    isOpen={!!deleteTarget}
    title="Delete classroom"
    width="420px"
    height="auto"
    onclose={closeDeleteModal}
>
    {#if deleteTarget}
        <p class="delete-confirm-body">
            Delete <strong>{deleteTarget.mq.topic}</strong>? This classroom has
            <strong>{deleteStudentCount}</strong>
            active {deleteStudentCount === 1 ? 'student' : 'students'}. This cannot be undone.
        </p>
        {#if deleteError}
            <p class="error-msg">{deleteError}</p>
        {/if}
    {/if}
    {#snippet footer()}
        <Button variant="secondary" onclick={closeDeleteModal} disabled={deleting}>Cancel</Button>
        <Button
            variant="danger"
            onclick={confirmDelete}
            disabled={deleting}
            data-testid="confirm-delete-classroom"
        >
            {deleting ? 'Deleting…' : 'Delete'}
        </Button>
    {/snippet}
</Modal>

<style>
    .home-page {
        min-height: 100vh;
        width: 100%;
        display: flex;
        align-items: flex-start;
        justify-content: center;
        padding: 2.5rem 1rem;
        background-image:
            linear-gradient(145deg, rgba(9, 9, 11, 0.48), rgba(15, 23, 42, 0.32)),
            var(--home-bg-src);
        background-size: cover;
        background-position: center;
        background-repeat: no-repeat;
    }
    .home-content {
        width: min(640px, 100%);
        position: relative;
    }
    :global(.home-panel) {
        display: flex;
        flex-direction: column;
        gap: 1.5rem;
        position: relative;
        padding-top: 2.75rem !important;
    }
    .hero {
        text-align: center;
    }
    h1 {
        font-size: 2.5rem;
        font-weight: 800;
        background: linear-gradient(120deg, oklch(0.78 0.16 210), oklch(0.72 0.2 270));
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
    }
    .tagline {
        font-size: 1rem;
        color: oklch(0.78 0.03 240);
        margin-top: 0.25rem;
    }
    h2 {
        font-size: 1.1rem;
        font-weight: 600;
        margin-bottom: 0.75rem;
    }
    .name-gate {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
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
        background: rgba(15, 23, 42, 0.45);
        border: 1px solid oklch(0.32 0.03 240);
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
    .game-actions {
        display: flex;
        gap: 0.5rem;
        align-items: center;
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
    .delete-btn {
        padding: 0.35rem 0.85rem;
        border-radius: 0.25rem;
        font-size: 0.8rem;
        font-weight: 600;
        background: oklch(0.28 0.08 25);
        color: oklch(0.85 0.08 25);
        cursor: pointer;
        border: 1px solid oklch(0.45 0.12 25);
    }
    .delete-btn:hover {
        background: oklch(0.35 0.1 25);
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
    .delete-confirm-body {
        margin: 0;
        font-size: 0.95rem;
        line-height: 1.45;
        color: oklch(0.82 0.02 240);
    }
</style>
