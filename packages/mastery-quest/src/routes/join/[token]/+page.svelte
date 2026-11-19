<script lang="ts">
    import { goto } from '$app/navigation';
    import { page } from '$app/state';
    import { Button, Panel } from 'shared-ui';
    import { GAME_TITLE } from '#lib/config/gameBranding.js';
    import { PLAYER_NAME_MAX_LENGTH } from 'multiplayer-framework/shared';
    import { onMount } from 'svelte';

    let token = $derived(page.params.token ?? '');
    let playerName = $state('');
    let loading = $state(true);
    let joining = $state(false);
    let error = $state<string | null>(null);
    let meta = $state<{
        gameId: string;
        role: 'student' | 'observer';
        topic: string;
        canJoin: boolean;
        status: string;
    } | null>(null);

    onMount(() => {
        try {
            playerName = localStorage.getItem('mq_player_name') ?? '';
        } catch {}
        void loadInvite();
    });

    async function loadInvite() {
        loading = true;
        error = null;
        try {
            const res = await fetch(`/api/invite/${token}`);
            const data = (await res.json()) as {
                gameId?: string;
                role?: 'student' | 'observer';
                topic?: string;
                canJoin?: boolean;
                status?: string;
                error?: string;
            };
            if (!res.ok || !data.gameId || !data.role) {
                error = data.error ?? 'Invalid invite link';
                meta = null;
                return;
            }
            meta = {
                gameId: data.gameId,
                role: data.role,
                topic: data.topic ?? '',
                canJoin: !!data.canJoin,
                status: data.status ?? ''
            };
        } catch {
            error = 'Failed to load invite';
        } finally {
            loading = false;
        }
    }

    async function join() {
        if (!meta) return;
        const name = playerName.trim();
        if (!name) {
            error = 'Enter your name';
            return;
        }
        joining = true;
        error = null;
        try {
            localStorage.setItem('mq_player_name', name);
            const claimId = crypto.randomUUID();
            const res = await fetch(`/api/game/${meta.gameId}/join`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ playerName: name, claimId, inviteToken: token })
            });
            const result = (await res.json()) as {
                playerSlotIndex?: number;
                claimId?: string;
                gameId?: string;
                error?: string;
            };
            if (!res.ok || result.playerSlotIndex == null || !result.gameId) {
                error = result.error ?? 'Failed to join';
                return;
            }
            localStorage.setItem(
                `mq_claim_${result.gameId}`,
                JSON.stringify({ slotIndex: result.playerSlotIndex, claimId: result.claimId })
            );
            goto(`/game/${result.gameId}`);
        } catch {
            error = 'Failed to join classroom';
        } finally {
            joining = false;
        }
    }
</script>

<svelte:head>
    <title>Join Classroom — {GAME_TITLE}</title>
</svelte:head>

<main class="join-page">
    <Panel>
        <h1>Join Classroom</h1>
        {#if loading}
            <p class="hint">Loading invite…</p>
        {:else if error && !meta}
            <p class="error-msg">{error}</p>
            <a href="/">Back to home</a>
        {:else if meta}
            <p class="topic">{meta.topic}</p>
            <p class="role-hint">
                Joining as <strong>{meta.role === 'observer' ? 'Observer' : 'Student'}</strong>
            </p>
            {#if !meta.canJoin}
                <p class="error-msg">
                    {meta.status === 'COMPLETED'
                        ? 'This classroom has ended.'
                        : 'No open seats for this role.'}
                </p>
                <a href="/">Back to home</a>
            {:else}
                <div class="name-row">
                    <input
                        bind:value={playerName}
                        placeholder="Your name"
                        class="text-input"
                        maxlength={PLAYER_NAME_MAX_LENGTH}
                        onkeydown={e => e.key === 'Enter' && join()}
                    />
                    <Button variant="primary" onclick={join} disabled={joining}>
                        {joining ? 'Joining…' : 'Join'}
                    </Button>
                </div>
                {#if error}
                    <p class="error-msg">{error}</p>
                {/if}
            {/if}
        {/if}
    </Panel>
</main>

<style>
    .join-page {
        max-width: 480px;
        margin: 3rem auto;
        padding: 0 1rem;
    }
    h1 {
        font-size: 1.35rem;
        font-weight: 700;
        margin-bottom: 0.75rem;
    }
    .topic {
        font-size: 1.05rem;
        font-weight: 600;
        margin-bottom: 0.35rem;
    }
    .role-hint,
    .hint {
        font-size: 0.9rem;
        color: oklch(0.65 0.02 240);
        margin-bottom: 1rem;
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
        color: oklch(0.9 0.02 240);
    }
    .error-msg {
        color: #f87171;
        font-size: 0.9rem;
        margin-top: 0.75rem;
    }
</style>
