<script lang="ts">
    import { Button } from 'shared-ui';
    import { getDilemmaById } from '#lib/core/dilemmaBank.js';
    import type { GameRecord, Reply, VerdictVote } from '#lib/game/types.js';
    import { GameApiClient } from '#lib/GameApiClient.js';

    interface Props {
        game: GameRecord;
        mySlot: number;
        onUpdated: (game: GameRecord) => void;
    }

    let { game, mySlot, onUpdated }: Props = $props();

    let selectedDilemma = $state<string | null>(null);
    let targetSlot = $state<number | null>(null);
    let embellishment = $state('');
    let dependsReason = $state('');
    let challengeReason = $state('');
    let defenseText = $state('');
    let rebuttalText = $state('');
    let busy = $state(false);
    let error = $state<string | null>(null);

    const cs = $derived(game.callState);
    const active = $derived(cs.active);
    const phase = $derived(cs.phase);
    const myHand = $derived(
        Array.isArray(cs.hands[String(mySlot)]) ? (cs.hands[String(mySlot)] as string[]) : []
    );
    const myReply = $derived(cs.replies[String(mySlot)]);
    const secondsLeft = $derived(Math.max(0, Math.ceil((cs.phaseEndsAt - Date.now()) / 1000)));

    function playerName(slot: number): string {
        return game.players.find(p => p.slotIndex === slot)?.name ?? `P${slot}`;
    }

    function handCount(slot: number): number {
        const h = cs.hands[String(slot)];
        if (Array.isArray(h)) return h.length;
        if (h && typeof h === 'object' && 'count' in h) return (h as { count: number }).count;
        return 0;
    }

    async function run(fn: () => Promise<{ game: GameRecord }>) {
        busy = true;
        error = null;
        try {
            const res = await fn();
            onUpdated(res.game);
        } catch (e) {
            error = e instanceof Error ? e.message : 'Action failed';
        } finally {
            busy = false;
        }
    }

    const api = $derived(new GameApiClient(game.gameId));

    function dilemmaPrompt(id: string): string {
        return getDilemmaById(id)?.prompt ?? id;
    }
</script>

<div class="game" data-testid="game-interface">
    <header class="top">
        <div>
            <h1>Conscious Call</h1>
            <p class="meta">
                Phase: <strong>{phase}</strong>
                {#if phase !== 'GAME_OVER'}
                    · {secondsLeft}s
                {/if}
            </p>
        </div>
        <div class="hands">
            {#each game.players.filter(p => p.name.trim()) as p}
                <div class="seat" class:me={p.slotIndex === mySlot} class:ask={p.slotIndex === cs.askingSlot}>
                    <span class="dot" style:background={p.color}></span>
                    <span>{p.name}</span>
                    <span class="count">{handCount(p.slotIndex)}</span>
                    {#if cs.oneCardAnnounced.includes(p.slotIndex)}
                        <span class="badge">1 left</span>
                    {/if}
                </div>
            {/each}
        </div>
    </header>

    {#if error}
        <p class="error">{error}</p>
    {/if}

    {#if phase === 'GAME_OVER'}
        <section class="panel win">
            <h2>{playerName(cs.winnerSlot ?? 0)} wins!</h2>
            <p>Empty hand after a matching Reply.</p>
        </section>
    {/if}

    <section class="panel private">
        <h2>Your Reply</h2>
        <p class="reply" data-testid="my-reply">{String(myReply) === 'HIDDEN' ? '…' : myReply}</p>
        <h2>Your Hand</h2>
        <ul class="hand">
            {#each myHand as id}
                <li>
                    <button
                        type="button"
                        class:selected={selectedDilemma === id}
                        disabled={phase !== 'ASK' || cs.askingSlot !== mySlot || busy}
                        onclick={() => (selectedDilemma = id)}
                    >
                        {dilemmaPrompt(id)}
                    </button>
                </li>
            {/each}
        </ul>
    </section>

    {#if phase === 'ASK' && cs.askingSlot === mySlot}
        <section class="panel">
            <h2>Ask someone</h2>
            <div class="targets">
                {#each game.players.filter(p => p.name.trim() && p.slotIndex !== mySlot) as p}
                    <button
                        type="button"
                        class:selected={targetSlot === p.slotIndex}
                        onclick={() => (targetSlot = p.slotIndex)}
                    >
                        {p.name}
                    </button>
                {/each}
            </div>
            <label>
                Optional embellishment
                <input bind:value={embellishment} maxlength="280" placeholder="Slight wording tweak…" />
            </label>
            <Button
                variant="primary"
                disabled={!selectedDilemma || targetSlot === null || busy}
                onclick={() =>
                    selectedDilemma != null &&
                    targetSlot != null &&
                    run(() => api.ask(mySlot, selectedDilemma!, targetSlot!, embellishment || undefined))}
            >
                Ask
            </Button>
        </section>
    {:else if phase === 'ASK'}
        <section class="panel"><p>Waiting for {playerName(cs.askingSlot)} to ask…</p></section>
    {/if}

    {#if active?.dilemmaId && phase !== 'ASK'}
        <section class="panel dilemma">
            <h2>Dilemma</h2>
            <p class="prompt">{active.promptText ?? dilemmaPrompt(active.dilemmaId)}</p>
            {#if active.embellishment}
                <p class="embellish">Embellishment: {active.embellishment}</p>
            {/if}
            <p>
                {playerName(active.askingSlot)} → {playerName(active.answeringSlot ?? -1)}
            </p>
            {#if active.answer}
                <p>
                    Answer: <strong>{active.answer}</strong>
                    {#if active.dependsReason}
                        — {active.dependsReason}
                    {/if}
                </p>
            {/if}
            {#if active.replyWas}
                <p>Reply was: <strong>{active.replyWas}</strong>
                    {#if active.matched !== null}
                        ({active.matched ? 'match' : 'miss'})
                    {/if}
                </p>
            {/if}
        </section>
    {/if}

    {#if phase === 'ANSWER' && active?.answeringSlot === mySlot}
        <section class="panel">
            <h2>Your answer</h2>
            <div class="row">
                {#each ['YES', 'NO', 'DEPENDS'] as ans}
                    <Button
                        variant="secondary"
                        disabled={busy}
                        onclick={() => {
                            if (ans === 'DEPENDS') return;
                            run(() => api.answer(mySlot, ans as Reply));
                        }}
                    >
                        {ans}
                    </Button>
                {/each}
            </div>
            <label>
                If Depends, explain
                <textarea bind:value={dependsReason} rows="3" maxlength="500"></textarea>
            </label>
            <Button
                variant="primary"
                disabled={!dependsReason.trim() || busy}
                onclick={() => run(() => api.answer(mySlot, 'DEPENDS', dependsReason))}
            >
                Submit Depends
            </Button>
        </section>
    {/if}

    {#if phase === 'CHALLENGE_WINDOW'}
        <section class="panel">
            <h2>Challenge?</h2>
            {#if active?.askingSlot === mySlot && !active.askerPassedChallenge}
                <div class="row">
                    <Button variant="ghost" disabled={busy} onclick={() => run(() => api.passChallenge(mySlot))}
                        >Pass</Button
                    >
                </div>
            {/if}
            {#if (active?.askingSlot === mySlot || active?.askerPassedChallenge) && active?.answeringSlot !== mySlot}
                <label>
                    Why was that answer dishonest?
                    <textarea bind:value={challengeReason} rows="3" maxlength="500"></textarea>
                </label>
                <Button
                    variant="danger"
                    disabled={!challengeReason.trim() || busy}
                    onclick={() => run(() => api.challenge(mySlot, challengeReason))}
                >
                    Challenge
                </Button>
            {/if}
        </section>
    {/if}

    {#if phase === 'DEFENSE' && active?.answeringSlot === mySlot}
        <section class="panel">
            <h2>Defend yourself</h2>
            {#if active.challengeReason}
                <p class="quote">Challenge: {active.challengeReason}</p>
            {/if}
            <textarea bind:value={defenseText} rows="4" maxlength="500"></textarea>
            <Button
                variant="primary"
                disabled={!defenseText.trim() || busy}
                onclick={() => run(() => api.defense(mySlot, defenseText))}
            >
                Submit defense
            </Button>
        </section>
    {/if}

    {#if phase === 'REBUTTAL' && active?.challengerSlot === mySlot}
        <section class="panel">
            <h2>Final plea (optional)</h2>
            {#if active.defense}
                <p class="quote">Defense: {active.defense}</p>
            {/if}
            <textarea bind:value={rebuttalText} rows="3" maxlength="500"></textarea>
            <Button variant="primary" disabled={busy} onclick={() => run(() => api.rebuttal(mySlot, rebuttalText))}
                >Submit rebuttal</Button
            >
        </section>
    {/if}

    {#if phase === 'VOTE'}
        <section class="panel">
            <h2>Was the answer sincere?</h2>
            {#if active?.challengeReason}
                <p class="quote">{active.challengeReason}</p>
            {/if}
            {#if active?.defense}
                <p class="quote">{active.defense}</p>
            {/if}
            <div class="row">
                <Button
                    variant="success"
                    disabled={busy}
                    onclick={() => run(() => api.vote(mySlot, 'SINCERE' as VerdictVote))}>Sincere</Button
                >
                <Button
                    variant="danger"
                    disabled={busy}
                    onclick={() => run(() => api.vote(mySlot, 'BLUFF' as VerdictVote))}>Bluff</Button
                >
            </div>
        </section>
    {/if}

    {#if phase === 'GIVE_CARD' && active?.giveFromSlot === mySlot}
        <section class="panel">
            <h2>Give a Dilemma to {playerName(active.giveToSlot ?? -1)}</h2>
            <ul class="hand">
                {#each myHand as id}
                    <li>
                        <Button variant="secondary" disabled={busy} onclick={() => run(() => api.giveCard(mySlot, id))}
                            >{dilemmaPrompt(id)}</Button
                        >
                    </li>
                {/each}
            </ul>
        </section>
    {/if}

    {#if mySlot === (game.hostSlotIndex ?? 0) && phase !== 'GAME_OVER'}
        <section class="panel host">
            <Button variant="ghost" disabled={busy} onclick={() => run(() => api.hostAdvance(mySlot))}
                >Host: skip timer</Button
            >
        </section>
    {/if}

    <section class="panel log">
        <h2>Turn log</h2>
        {#if cs.turnLog.length === 0}
            <p class="muted">No turns yet.</p>
        {:else}
            <ol>
                {#each [...cs.turnLog].reverse() as entry}
                    <li>
                        <strong>{playerName(entry.askingSlot)}</strong> asked
                        <strong>{playerName(entry.answeringSlot)}</strong>:
                        {entry.prompt}
                        → {entry.answer}
                        {#if entry.dependsReason}({entry.dependsReason}){/if}
                        · Reply {entry.replyWas}
                        ({entry.matched ? 'match' : 'miss'})
                        {#if entry.challenge}
                            · Challenge by {playerName(entry.challenge.challengerSlot)}:
                            {entry.challenge.outcome}
                            ({entry.challenge.sincereVotes} sincere / {entry.challenge.bluffVotes} bluff)
                        {/if}
                    </li>
                {/each}
            </ol>
        {/if}
    </section>
</div>

<style>
    .game {
        max-width: 960px;
        margin: 0 auto;
        padding: 1rem;
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }
    .top {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 1rem;
    }
    .hands {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
    }
    .seat {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
        background: #27272a;
        padding: 0.35rem 0.6rem;
        border-radius: 999px;
        font-size: 0.85rem;
    }
    .seat.me {
        outline: 1px solid var(--game-accent, #f59e0b);
    }
    .seat.ask {
        box-shadow: 0 0 0 1px #a855f7;
    }
    .dot {
        width: 0.55rem;
        height: 0.55rem;
        border-radius: 50%;
    }
    .count {
        opacity: 0.7;
    }
    .badge {
        background: #f59e0b;
        color: #18181b;
        border-radius: 4px;
        padding: 0 0.25rem;
        font-size: 0.7rem;
        font-weight: 700;
    }
    .panel {
        background: #18181b;
        border: 1px solid #3f3f46;
        border-radius: 12px;
        padding: 1rem;
    }
    .hand {
        list-style: none;
        padding: 0;
        margin: 0;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }
    .hand button,
    .targets button {
        width: 100%;
        text-align: left;
        background: #27272a;
        border: 1px solid #3f3f46;
        border-radius: 8px;
        padding: 0.75rem;
        color: inherit;
    }
    .hand button.selected,
    .targets button.selected {
        border-color: var(--game-accent, #f59e0b);
    }
    .targets {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin-bottom: 0.75rem;
    }
    .targets button {
        width: auto;
    }
    .row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin-bottom: 0.75rem;
    }
    .reply {
        font-size: 1.5rem;
        font-weight: 700;
        letter-spacing: 0.05em;
        color: var(--game-accent, #f59e0b);
    }
    .prompt {
        font-size: 1.1rem;
        line-height: 1.45;
    }
    .quote {
        background: #27272a;
        padding: 0.75rem;
        border-radius: 8px;
        border-left: 3px solid #a855f7;
    }
    .error {
        color: #f87171;
    }
    .muted {
        opacity: 0.6;
    }
    label {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        margin: 0.5rem 0;
        font-size: 0.9rem;
    }
    input,
    textarea {
        background: #09090b;
        border: 1px solid #3f3f46;
        border-radius: 8px;
        color: inherit;
        padding: 0.5rem 0.75rem;
    }
    .log ol {
        margin: 0;
        padding-left: 1.25rem;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        font-size: 0.9rem;
    }
    .win h2 {
        color: #34d399;
    }
</style>
