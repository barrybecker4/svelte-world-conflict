<script lang="ts">
    import { goto } from '$app/navigation';
    import { AccountPanel } from 'shared-ui';
    import type { AccountUser } from 'shared-ui';
    import type { PlatformActivity, PlatformMilestone } from 'multiplayer-framework/shared';

    let { data } = $props();

    let user = $state<AccountUser | null>(null);
    let logoutError = $state<string | null>(null);

    const activity = $derived(data.activity as PlatformActivity);
    const milestones = $derived(data.milestones as PlatformMilestone[]);
    const byGameEntries = $derived(Object.entries(activity.byGame).sort(([a], [b]) => a.localeCompare(b)));

    $effect(() => {
        user = data.user;
    });

    async function logout() {
        logoutError = null;
        const response = await fetch('/api/auth/logout', { method: 'POST' });
        if (!response.ok) {
            logoutError = 'Failed to sign out';
            return;
        }
        await goto('/');
    }

    function formatGameId(gameId: string): string {
        return gameId
            .split('-')
            .map(part => part.charAt(0).toUpperCase() + part.slice(1))
            .join(' ');
    }
</script>

<svelte:head>
    <title>Profile — Multiplayer Games</title>
</svelte:head>

<main class="profile-page">
    <h1>Your profile</h1>
    {#if !user?.emailVerified}
        <p class="need-signin">
            <a href="/login?next=/profile">Sign in</a> to set your display name and newsletter preference.
        </p>
    {:else}
        {#if logoutError}
            <p class="logout-err">{logoutError}</p>
        {/if}
        {#if data.returnTo}
            <p class="return-hint" data-testid="profile-return-hint">
                After you save, you can return to the game that sent you here.
            </p>
        {/if}
        <AccountPanel
            {user}
            showProfileEditors={true}
            returnToUrl={data.returnTo}
            onLogout={logout}
            onProfileSaved={saved => {
                user = saved;
            }}
        />

        <section class="profile-section" data-testid="play-activity">
            <h2>Play activity</h2>
            <p class="section-hint">
                Counts for games you started or finished while signed in. Guests still play — these totals only track
                signed-in seats.
            </p>
            <dl class="activity-totals">
                <div>
                    <dt>Games started</dt>
                    <dd>{activity.gamesStarted}</dd>
                </div>
                <div>
                    <dt>Games completed</dt>
                    <dd>{activity.gamesCompleted}</dd>
                </div>
            </dl>
            {#if byGameEntries.length === 0}
                <p class="empty">No signed-in games yet. Jump into any lobby and play.</p>
            {:else}
                <ul class="by-game">
                    {#each byGameEntries as [gameId, counts] (gameId)}
                        <li>
                            <span class="game-label">{formatGameId(gameId)}</span>
                            <span class="game-counts">{counts.started} started · {counts.completed} completed</span>
                        </li>
                    {/each}
                </ul>
            {/if}
        </section>

        <section class="profile-section" data-testid="milestones">
            <h2>Milestones</h2>
            <p class="section-hint">Unlocked from completed games while signed in.</p>
            <ul class="milestones">
                {#each milestones as milestone (milestone.id)}
                    <li class:unlocked={milestone.unlocked} class:locked={!milestone.unlocked}>
                        <strong>{milestone.label}</strong>
                        <span>{milestone.description}</span>
                    </li>
                {/each}
            </ul>
        </section>

        <section class="profile-section" data-testid="invite-friends">
            <h2>Invite friends</h2>
            <p class="section-hint">
                From any waiting room, use the invite / share link button to copy a join URL. Friends can open it as
                guests — no account required. There is no separate friend list.
            </p>
        </section>

        <section class="profile-section" data-testid="notify-me">
            <h2>Notify me</h2>
            <p class="section-hint">
                Opt in to the newsletter above to hear about product updates, including new game launches. Unsubscribe
                anytime from your profile or the email footer.
            </p>
        </section>
    {/if}
    <p class="back-link">
        {#if data.returnTo}
            <a href={data.returnTo} data-testid="profile-return-link">Return to game</a>
            <span class="back-sep" aria-hidden="true">·</span>
        {/if}
        <a href="/">Account home</a>
    </p>
</main>

<style>
    .profile-page {
        max-width: 32rem;
        margin: 0 auto;
        padding: 2rem 1rem 3rem;
    }
    h1 {
        font-size: 1.5rem;
        margin: 0 0 1.25rem;
    }
    h2 {
        font-size: 1.1rem;
        margin: 0 0 0.5rem;
    }
    .need-signin {
        color: #cbd5e1;
    }
    .logout-err {
        color: #f87171;
        margin-bottom: 1rem;
        font-size: 0.9rem;
    }
    .return-hint {
        margin: 0 0 1rem;
        font-size: 0.9rem;
        color: #94a3b8;
        line-height: 1.45;
    }
    .back-link {
        margin-top: 1.5rem;
        font-size: 0.9rem;
    }
    .back-sep {
        margin: 0 0.4rem;
        color: #64748b;
    }
    .profile-section {
        margin-top: 1.75rem;
        padding-top: 1.25rem;
        border-top: 1px solid rgba(148, 163, 184, 0.25);
    }
    .section-hint {
        margin: 0 0 0.85rem;
        font-size: 0.85rem;
        color: #94a3b8;
        line-height: 1.45;
    }
    .activity-totals {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 0.75rem;
        margin: 0 0 1rem;
    }
    .activity-totals div {
        background: rgba(15, 23, 42, 0.45);
        border: 1px solid rgba(71, 85, 105, 0.5);
        border-radius: 0.5rem;
        padding: 0.75rem;
    }
    .activity-totals dt {
        font-size: 0.75rem;
        color: #94a3b8;
        margin: 0;
    }
    .activity-totals dd {
        margin: 0.25rem 0 0;
        font-size: 1.35rem;
        font-weight: 600;
    }
    .empty {
        font-size: 0.9rem;
        color: #94a3b8;
    }
    .by-game {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }
    .by-game li {
        display: flex;
        justify-content: space-between;
        gap: 0.75rem;
        font-size: 0.9rem;
    }
    .game-label {
        font-weight: 500;
    }
    .game-counts {
        color: #94a3b8;
        text-align: right;
    }
    .milestones {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.65rem;
    }
    .milestones li {
        display: flex;
        flex-direction: column;
        gap: 0.15rem;
        padding: 0.65rem 0.75rem;
        border-radius: 0.5rem;
        border: 1px solid rgba(71, 85, 105, 0.5);
        font-size: 0.85rem;
    }
    .milestones li strong {
        font-size: 0.95rem;
    }
    .milestones li.unlocked {
        border-color: rgba(52, 211, 153, 0.45);
        background: rgba(6, 78, 59, 0.25);
    }
    .milestones li.locked {
        opacity: 0.55;
    }
</style>
