<script lang="ts">
    import type { Snippet } from 'svelte';
    import { Accordion, AccordionItem, Button } from 'shared-ui';
    import { getDilemmaById } from '#lib/core/dilemmaBank.js';
    import { isWouldYouRatherPrompt, WOULD_YOU_RATHER_HINT } from '#lib/core/promptFormat.js';
    import { audioSystem, playSoundSafe, SOUNDS } from '#lib/client/audio/index.js';
    import { attentionCueFromState, nextAttentionCue, type AttentionCueKind } from '#lib/game/attentionCue.js';
    import { cardMotionFromHands, resolvedTurnSnapshot, type CardMotion } from '#lib/game/cardMotion.js';
    import { waitingToChallengeOrPass } from '#lib/game/formatNames.js';
    import { playUiFromGameState } from '#lib/game/playUi.js';
    import type { GameRecord, Reply, VerdictVote } from '#lib/game/types.js';
    import { GameApiClient } from '#lib/GameApiClient.js';

    const DISCARD_MS = 720;
    const DRAW_MS = 640;

    interface Props {
        game: GameRecord;
        mySlot: number;
        onUpdated: (game: GameRecord) => void;
        onShowSummary?: () => void;
        footer?: Snippet;
    }

    let { game, mySlot, onUpdated, onShowSummary, footer }: Props = $props();

    let selectedDilemma = $state<string | null>(null);
    let targetSlot = $state<number | null>(null);
    let dependsReason = $state('');
    let wantsDepends = $state(false);
    let challengeReason = $state('');
    let defenseText = $state('');
    let rebuttalText = $state('');
    let busy = $state(false);
    let error = $state<string | null>(null);
    let turnLogOpen = $state<string | null>(null);
    let motionPhase = $state<'idle' | 'discard' | 'draw'>('idle');
    let motion = $state<CardMotion | null>(null);
    let heldHand = $state<string[] | null>(null);
    let seenResolvedKey = $state<string | null>(null);
    let previousHand = $state<string[]>([]);
    let hydratedMotion = $state(false);
    let motionTimers: ReturnType<typeof setTimeout>[] = [];
    let lastAttentionCueKey: string | null = null;
    let pendingAttentionPlay: AttentionCueKind | null = null;
    let now = $state(Date.now());

    const cs = $derived(game.ethicsState);
    const active = $derived(cs.active);
    const phase = $derived(cs.phase);
    const myHand = $derived(Array.isArray(cs.hands[String(mySlot)]) ? (cs.hands[String(mySlot)] as string[]) : []);
    const myReply = $derived(cs.replies[String(mySlot)]);
    const myVote = $derived(active?.votes?.[String(mySlot)]);
    const iAmAnswering = $derived(active?.answeringSlot === mySlot);
    const needsVote = $derived(phase === 'VOTE' && !iAmAnswering && myVote !== 'SINCERE' && myVote !== 'BLUFF');
    /** Jury table tied; Judge cast the deciding verdict (not two-human judgeMode). */
    const judgeBrokeTie = $derived(!cs.judgeMode && !!cs.judgeVerdict);
    const canAsk = $derived(phase === 'ASK' && cs.askingSlot === mySlot);
    const otherPlayers = $derived(game.players.filter(p => p.name.trim() && p.slotIndex !== mySlot));
    const soleTarget = $derived(otherPlayers.length === 1 ? otherPlayers[0]!.slotIndex : null);
    const resolvedTurn = $derived(resolvedTurnSnapshot(cs));
    const motionActive = $derived(motionPhase !== 'idle');
    const displayedHand = $derived(heldHand ?? myHand);
    const passedChallenge = $derived((active?.challengePassedSlots ?? []).includes(mySlot));
    const turnLogTitle = $derived(cs.turnLog.length > 0 ? `Turn log (${cs.turnLog.length})` : 'Turn log');
    const shownPrompt = $derived(active?.promptText ?? resolvedTurn?.prompt ?? dilemmaPrompt(active?.dilemmaId ?? ''));
    const challengeTimerActive = $derived(phase === 'CHALLENGE_WINDOW' && cs.phaseEndsAt > 0);
    const challengeSecondsLeft = $derived(
        challengeTimerActive ? Math.max(0, Math.ceil((cs.phaseEndsAt - now) / 1000)) : 0
    );

    $effect(() => {
        void phase;
        void cs.turnIndex;
        selectedDilemma = null;
        targetSlot = soleTarget;
        dependsReason = '';
        wantsDepends = false;
        challengeReason = '';
        defenseText = '';
        rebuttalText = '';
    });

    $effect(() => {
        if (!challengeTimerActive) return;
        const id = setInterval(() => {
            now = Date.now();
        }, 250);
        return () => clearInterval(id);
    });

    $effect(() => {
        void audioSystem.initializeAudio().then(() => playPendingAttentionCue());
    });

    function playPendingAttentionCue() {
        if (!pendingAttentionPlay) return;
        if (!audioSystem.getIsEnabled()) {
            pendingAttentionPlay = null;
            return;
        }
        if (!audioSystem.isAudioEnabled()) return;
        const sound = pendingAttentionPlay === 'ask' ? SOUNDS.YOUR_TURN : SOUNDS.QUESTION;
        pendingAttentionPlay = null;
        playSoundSafe(audioSystem, sound);
    }

    $effect(() => {
        const cue = attentionCueFromState(cs, mySlot);
        const next = nextAttentionCue(lastAttentionCueKey, cue);
        lastAttentionCueKey = next.lastKey;
        if (next.play) pendingAttentionPlay = next.play;
        else if (!cue) pendingAttentionPlay = null;
        playPendingAttentionCue();
    });

    $effect(() => {
        const retry = () => {
            void audioSystem.initializeAudio().then(() => playPendingAttentionCue());
        };
        window.addEventListener('pointerup', retry);
        window.addEventListener('keydown', retry);
        return () => {
            window.removeEventListener('pointerup', retry);
            window.removeEventListener('keydown', retry);
        };
    });

    $effect(() => {
        const handNow = myHand;
        const resolved = resolvedTurn;
        if (!hydratedMotion) {
            hydratedMotion = true;
            previousHand = [...handNow];
            seenResolvedKey = resolved?.key ?? null;
            return;
        }
        if (resolved && resolved.key !== seenResolvedKey) {
            seenResolvedKey = resolved.key;
            startCardMotion(resolved, previousHand, handNow);
        }
        if (!motionActive) {
            previousHand = [...handNow];
        }
    });

    $effect(() => {
        return () => clearMotionTimers();
    });

    function playerName(slot: number): string {
        return game.players.find(p => p.slotIndex === slot)?.name ?? `P${slot}`;
    }

    function replyLabel(reply: unknown): string {
        if (reply === 'YES') return 'Yes';
        if (reply === 'NO') return 'No';
        if (reply === 'DEPENDS') return 'Depends';
        return 'Hidden';
    }

    function handCount(slot: number): number {
        const hand = cs.hands[String(slot)];
        if (Array.isArray(hand)) return hand.length;
        if (hand && typeof hand === 'object' && 'count' in hand) return (hand as { count: number }).count;
        return 0;
    }

    function canChallengeNow(): boolean {
        if (!active || active.answeringSlot === null) return false;
        if (myHand.length === 1) return false;
        if (handCount(active.answeringSlot) === 1) return false;
        if (mySlot === active.answeringSlot) return false;
        if (mySlot === active.askingSlot && active.matched === true) return false;
        return true;
    }

    function slotCanStillChallenge(slot: number): boolean {
        if (!active || active.answeringSlot === null) return false;
        if ((active.challengePassedSlots ?? []).includes(slot)) return false;
        if (handCount(slot) === 1) return false;
        if (handCount(active.answeringSlot) === 1) return false;
        if (slot === active.answeringSlot) return false;
        if (slot === active.askingSlot && active.matched === true) return false;
        return true;
    }

    const waitingChallengerNames = $derived(
        game.players.filter(p => p.name.trim() && slotCanStillChallenge(p.slotIndex)).map(p => p.name)
    );
    const waitingChallengeStatus = $derived(waitingToChallengeOrPass(waitingChallengerNames));
    const playUi = $derived(playUiFromGameState(cs, mySlot, waitingChallengerNames));
    const showHand = $derived(!playUi.hideHand || motionActive);
    const handSelectable = $derived(playUi.actionKind === 'ask' && !motionActive);
    const handGiving = $derived(playUi.actionKind === 'give_card');
    const myChallengeTurn = $derived(playUi.actionKind === 'challenge' && !motionActive);

    function prefersReducedMotion(): boolean {
        return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    function clearMotionTimers() {
        for (const timer of motionTimers) clearTimeout(timer);
        motionTimers = [];
    }

    function finishMotion() {
        motionPhase = 'idle';
        motion = null;
        heldHand = null;
        previousHand = [...myHand];
    }

    function startCardMotion(resolved: NonNullable<typeof resolvedTurn>, handBefore: string[], handAfter: string[]) {
        clearMotionTimers();
        const nextMotion =
            resolved.askingSlot === mySlot
                ? cardMotionFromHands(handBefore, handAfter, resolved.dilemmaId, resolved.matched)
                : {
                      discardedId: resolved.dilemmaId,
                      drawnId: resolved.matched ? null : 'replacement',
                      matched: resolved.matched
                  };
        motion = nextMotion;
        heldHand = resolved.askingSlot === mySlot ? [...handBefore] : null;
        motionPhase = 'discard';
        if (resolved.askingSlot === mySlot && cs.phase !== 'GAME_OVER') {
            playSoundSafe(audioSystem, resolved.matched ? SOUNDS.MATCH : SOUNDS.MISS);
        }
        const discardWait = prefersReducedMotion() ? 0 : DISCARD_MS;
        const drawWait = prefersReducedMotion() ? 0 : DRAW_MS;
        motionTimers.push(
            setTimeout(() => {
                if (nextMotion?.drawnId) {
                    if (resolved.askingSlot === mySlot) {
                        heldHand = [...handAfter];
                    }
                    motionPhase = 'draw';
                    motionTimers.push(setTimeout(() => finishMotion(), drawWait));
                    return;
                }
                finishMotion();
            }, discardWait)
        );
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

    function onHandCardClick(id: string) {
        if (handGiving) {
            void run(() => api.giveCard(mySlot, id));
            return;
        }
        if (handSelectable) {
            selectedDilemma = id;
        }
    }
</script>

<div class="game">
    {#if playUi.bannerText && !motionActive}
        <div class="action-banner" data-testid="your-action-banner" role="status">
            {playUi.bannerText}
        </div>
    {/if}

    <div class="game-body">
        {#if error}
            <p class="error">{error}</p>
        {/if}

        {#if phase === 'GAME_OVER'}
            <section class="panel win" data-testid="game-over-panel">
                <p class="game-over-kicker">Game over</p>
                {#if cs.endedByLeave}
                    <h2>Match ended</h2>
                    <p class="status">A player left and too few people remained to continue.</p>
                {:else if cs.winnerSlot === mySlot}
                    <h2>You win!</h2>
                    <p class="status">You emptied your hand after a matching Reply.</p>
                {:else}
                    <h2>{playerName(cs.winnerSlot ?? 0)} wins!</h2>
                    <p class="status">Empty hand after a matching Reply.</p>
                {/if}
                {#if onShowSummary}
                    <Button variant="secondary" size="md" onclick={onShowSummary} data-testid="view-game-summary">
                        View summary
                    </Button>
                {/if}
            </section>
        {/if}

        {#if !playUi.hideReply && phase !== 'GAME_OVER'}
            <section class="panel private reply-bar">
                <div>
                    <h2>Desired Reply</h2>
                    <p class="hint">Aim for this answer when you ask a Dilemma.</p>
                </div>
                <p class="reply" data-testid="my-reply">{replyLabel(myReply)}</p>
            </section>
        {/if}

        {#snippet handPanel()}
            <section class="panel private" class:action-panel={handGiving} data-testid="your-hand">
                {#if handGiving}
                    <p class="action-label">Your action</p>
                {/if}
                <h2>Your Hand</h2>
                {#if handSelectable}
                    <p class="hint">Pick one Dilemma, then choose who to ask.</p>
                {:else if handGiving}
                    <p class="hint">
                        {cs.judgeMode || judgeBrokeTie
                            ? 'The judge ruled against you.'
                            : 'The challenge vote went against you.'}
                        Choose one card to give to {playerName(active?.giveToSlot ?? -1)}.
                    </p>
                {:else}
                    <p class="hint">These are your remaining Dilemma cards.</p>
                {/if}
                {#if displayedHand.length === 0}
                    <p class="muted" data-testid="empty-hand">No Dilemma cards in your hand.</p>
                {:else}
                    <ul class="hand">
                        {#each displayedHand as id (id)}
                            <li>
                                <button
                                    type="button"
                                    data-testid="hand-card"
                                    class:selected={handSelectable && selectedDilemma === id}
                                    class:discarding={motionPhase === 'discard' && motion?.discardedId === id}
                                    class:drawing={motionPhase === 'draw' && motion?.drawnId === id}
                                    disabled={(!handSelectable && !handGiving) || busy || motionActive}
                                    onclick={() => onHandCardClick(id)}
                                >
                                    {dilemmaPrompt(id)}
                                </button>
                            </li>
                        {/each}
                    </ul>
                {/if}
            </section>
        {/snippet}

        {#if phase === 'ASK' && cs.askingSlot === mySlot && !motionActive}
            {@render handPanel()}
            <section class="panel action-panel" data-testid="action-panel">
                <p class="action-label">Your action</p>
                <h2>Ask someone</h2>
                {#if selectedDilemma && isWouldYouRatherPrompt(dilemmaPrompt(selectedDilemma))}
                    <p class="format-hint" data-testid="would-you-rather-hint">{WOULD_YOU_RATHER_HINT}</p>
                {/if}
                {#if soleTarget !== null}
                    <p class="hint">
                        Ask {playerName(soleTarget)}. If their answer matches your Reply ({replyLabel(myReply)}), you
                        discard that Dilemma.
                    </p>
                {:else}
                    <p class="hint">
                        Choose a player. If their answer matches your Reply ({replyLabel(myReply)}), you discard that
                        Dilemma.
                    </p>
                    <div class="targets">
                        {#each otherPlayers as p}
                            <button
                                type="button"
                                class:selected={targetSlot === p.slotIndex}
                                onclick={() => (targetSlot = p.slotIndex)}
                            >
                                {p.name}
                            </button>
                        {/each}
                    </div>
                {/if}
                <Button
                    variant="primary"
                    size="lg"
                    disabled={!selectedDilemma || targetSlot === null || busy}
                    onclick={() =>
                        selectedDilemma != null &&
                        targetSlot != null &&
                        run(() => api.ask(mySlot, selectedDilemma!, targetSlot!))}
                >
                    Ask
                </Button>
            </section>
        {:else if phase === 'ASK' && !motionActive}
            <section class="panel">
                <p class="status">Waiting for {playerName(cs.askingSlot)} to pick a Dilemma and ask someone.</p>
            </section>
        {/if}

        {#if (active?.dilemmaId && phase !== 'ASK') || (resolvedTurn && (motionActive || phase === 'GAME_OVER'))}
            <section class="panel dilemma" class:match-panel={resolvedTurn?.matched === true}>
                <h2>Dilemma</h2>
                <p class="prompt">{shownPrompt}</p>
                {#if isWouldYouRatherPrompt(shownPrompt)}
                    <p class="format-hint" data-testid="would-you-rather-hint">{WOULD_YOU_RATHER_HINT}</p>
                {/if}
                {#if active?.answer || resolvedTurn}
                    <p class="result">
                        Answer: <strong>{replyLabel(active?.answer ?? resolvedTurn?.answer)}</strong>
                        {#if active?.dependsReason || resolvedTurn?.dependsReason}
                            — {active?.dependsReason ?? resolvedTurn?.dependsReason}
                        {/if}
                    </p>
                {/if}
                {#if resolvedTurn}
                    <p
                        class="result"
                        class:match-result={resolvedTurn.matched}
                        class:miss-result={!resolvedTurn.matched}
                    >
                        {#if resolvedTurn.matched}
                            <span class="match-check" data-testid="match-check" aria-hidden="true">✓</span>
                        {:else}
                            <span class="miss-x" data-testid="miss-x" aria-hidden="true">✗</span>
                        {/if}
                        Desired Reply was: <strong>{replyLabel(resolvedTurn.replyWas)}</strong>
                        ({resolvedTurn.matched ? 'match — Dilemma discarded' : 'miss — replacement drawn'})
                    </p>
                {/if}
                {#if motion && motionPhase !== 'idle'}
                    <div class="motion-stage" data-testid="card-motion">
                        {#if motionPhase === 'discard'}
                            <div class="motion-card discarding" data-testid="card-discard">
                                {resolvedTurn?.prompt ?? dilemmaPrompt(motion.discardedId)}
                            </div>
                            <p class="motion-caption">Discarding the asked Dilemma</p>
                        {:else}
                            <div class="motion-card drawing" data-testid="card-draw">
                                {resolvedTurn?.askingSlot === mySlot &&
                                motion.drawnId &&
                                motion.drawnId !== 'replacement'
                                    ? dilemmaPrompt(motion.drawnId)
                                    : 'New Dilemma'}
                            </div>
                            <p class="motion-caption">Drawing a replacement card</p>
                        {/if}
                    </div>
                {/if}
                <p class="asked-by">
                    {playerName(active?.askingSlot ?? resolvedTurn?.askingSlot ?? -1)} asked
                    {playerName(active?.answeringSlot ?? resolvedTurn?.answeringSlot ?? -1)}
                </p>
            </section>
        {/if}

        {#if phase === 'ANSWER' && active?.answeringSlot === mySlot}
            <section class="panel action-panel" data-testid="action-panel">
                <p class="action-label">Your action</p>
                <h2>Your answer</h2>
                <p class="hint">
                    Answer Yes, No, or Depends. Depends needs a short written reason.
                    {#if isWouldYouRatherPrompt(active?.promptText)}
                        {WOULD_YOU_RATHER_HINT}.
                    {/if}
                </p>
                <div class="row">
                    {#each ['YES', 'NO'] as ans}
                        <Button
                            variant="secondary"
                            size="lg"
                            disabled={busy}
                            onclick={() => run(() => api.answer(mySlot, ans as Reply))}
                        >
                            {ans === 'YES' ? 'Yes' : 'No'}
                        </Button>
                    {/each}
                    <Button
                        variant={wantsDepends ? 'primary' : 'secondary'}
                        size="lg"
                        disabled={busy}
                        onclick={() => (wantsDepends = true)}
                    >
                        Depends
                    </Button>
                </div>
                {#if wantsDepends}
                    <label>
                        Why does it depend?
                        <textarea bind:value={dependsReason} rows="3" maxlength="500"></textarea>
                    </label>
                    <Button
                        variant="primary"
                        size="lg"
                        disabled={!dependsReason.trim() || busy}
                        onclick={() => run(() => api.answer(mySlot, 'DEPENDS', dependsReason))}
                    >
                        Submit Depends
                    </Button>
                {/if}
            </section>
        {:else if phase === 'ANSWER'}
            <section class="panel">
                <p class="status">Waiting for {playerName(active?.answeringSlot ?? -1)} to answer.</p>
            </section>
        {/if}

        {#if phase === 'REVEAL' && !motionActive}
            <section
                class="panel"
                class:action-panel={playUi.actionKind === 'continue'}
                data-testid={playUi.actionKind === 'continue' ? 'action-panel' : undefined}
            >
                {#if playUi.actionKind === 'continue'}
                    <p class="action-label">Your action</p>
                {/if}
                <h2>{active?.matched ? 'Match' : 'Result'}</h2>
                {#if playUi.actionKind === 'continue'}
                    <p class="hint">Continue when you are ready for the next turn.</p>
                    <Button
                        variant="primary"
                        size="lg"
                        disabled={busy}
                        data-testid="continue-turn"
                        onclick={() => run(() => api.continueTurn(mySlot))}
                    >
                        Continue
                    </Button>
                {:else}
                    <p class="status">Waiting for {playerName(cs.askingSlot)} to continue.</p>
                {/if}
            </section>
        {/if}

        {#if phase === 'CHALLENGE_WINDOW' && !motionActive}
            <section
                class="panel"
                class:action-panel={myChallengeTurn}
                data-testid={myChallengeTurn ? 'action-panel' : undefined}
            >
                {#if myChallengeTurn}
                    <p class="action-label">Your action</p>
                {/if}
                {#if active?.askingSlot === mySlot && active.matched}
                    <h2>Match</h2>
                    <p class="status" data-testid="match-waiting">
                        {waitingChallengeStatus}.
                        {#if challengeTimerActive}
                            Last player auto-passes in {challengeSecondsLeft}s.
                        {/if}
                    </p>
                {:else}
                    <h2>Challenge?</h2>
                    {#if active?.answeringSlot === mySlot}
                        <p class="status" data-testid="answerer-waiting">
                            You answered. {waitingChallengeStatus}.
                            {#if challengeTimerActive}
                                Last player auto-passes in {challengeSecondsLeft}s.
                            {/if}
                        </p>
                    {:else}
                        {#if active?.askingSlot === mySlot && !active.askerPassedChallenge}
                            <p class="hint">
                                You asked this Dilemma, so you get the first chance to challenge or pass. Pass if you
                                are not challenging.
                            </p>
                        {:else if active?.askingSlot !== mySlot && !active?.askerPassedChallenge}
                            <p class="status">
                                Waiting for {playerName(active?.askingSlot ?? -1)} to challenge or pass.
                            </p>
                        {:else if passedChallenge}
                            <p class="hint" data-testid="passed-waiting">
                                You passed. {waitingChallengeStatus}.
                                {#if challengeTimerActive}
                                    Last player auto-passes in {challengeSecondsLeft}s.
                                {/if}
                            </p>
                        {:else if !canChallengeNow()}
                            <p class="status" data-testid="match-waiting">
                                {waitingChallengeStatus}.
                                {#if challengeTimerActive}
                                    Last player auto-passes in {challengeSecondsLeft}s.
                                {/if}
                            </p>
                        {/if}
                        {#if !canChallengeNow() && myHand.length === 1}
                            <p class="hint">Players with one Dilemma left cannot challenge.</p>
                        {:else if !canChallengeNow() && active?.answeringSlot != null && handCount(active.answeringSlot) === 1}
                            <p class="hint">A player with one Dilemma left cannot be challenged.</p>
                        {:else if myChallengeTurn}
                            <p class="hint">
                                Pass if you are not challenging. Challenge needs a short written reason.
                                {#if challengeTimerActive}
                                    Auto-pass in {challengeSecondsLeft}s if you do nothing.
                                {/if}
                            </p>
                            <div class="pass-row">
                                <Button
                                    variant="secondary"
                                    size="lg"
                                    disabled={busy}
                                    data-testid="pass-challenge"
                                    onclick={() => run(() => api.passChallenge(mySlot))}>Pass</Button
                                >
                            </div>
                            <label>
                                Why was that answer dishonest?
                                <textarea bind:value={challengeReason} rows="3" maxlength="500"></textarea>
                            </label>
                            <Button
                                variant="danger"
                                size="lg"
                                disabled={!challengeReason.trim() || busy}
                                onclick={() => run(() => api.challenge(mySlot, challengeReason))}
                            >
                                Challenge
                            </Button>
                        {/if}
                    {/if}
                {/if}
            </section>
        {/if}

        {#if phase === 'DEFENSE' && active?.answeringSlot === mySlot}
            <section class="panel action-panel" data-testid="action-panel">
                <p class="action-label">Your action</p>
                <h2>Defend yourself</h2>
                {#if active.challengeReason}
                    <p class="quote">Challenge: {active.challengeReason}</p>
                {/if}
                <textarea bind:value={defenseText} rows="4" maxlength="500"></textarea>
                <Button
                    variant="primary"
                    size="lg"
                    disabled={!defenseText.trim() || busy}
                    onclick={() => run(() => api.defense(mySlot, defenseText))}
                >
                    Submit defense
                </Button>
            </section>
        {:else if phase === 'DEFENSE'}
            <section class="panel">
                <p class="status">Waiting for {playerName(active?.answeringSlot ?? -1)} to defend the answer.</p>
                {#if active?.challengeReason}
                    <p class="quote">Challenge: {active.challengeReason}</p>
                {/if}
            </section>
        {/if}

        {#if phase === 'REBUTTAL' && active?.challengerSlot === mySlot}
            <section class="panel action-panel" data-testid="action-panel">
                <p class="action-label">Your action</p>
                <h2>Final plea (optional)</h2>
                {#if active.defense}
                    <p class="quote">Defense: {active.defense}</p>
                {/if}
                <textarea bind:value={rebuttalText} rows="3" maxlength="500"></textarea>
                <Button
                    variant="primary"
                    size="lg"
                    disabled={busy}
                    onclick={() => run(() => api.rebuttal(mySlot, rebuttalText))}>Submit rebuttal</Button
                >
            </section>
        {:else if phase === 'REBUTTAL'}
            <section class="panel">
                <p class="status">
                    Waiting for {playerName(active?.challengerSlot ?? -1)} to add an optional rebuttal.
                </p>
                {#if active?.defense}
                    <p class="quote">Defense: {active.defense}</p>
                {/if}
            </section>
        {/if}

        {#if phase === 'VOTE'}
            <section class="panel" class:action-panel={needsVote} data-testid={needsVote ? 'action-panel' : undefined}>
                {#if needsVote}
                    <p class="action-label">Your action</p>
                {/if}
                <h2>Was the answer sincere?</h2>
                {#if active?.challengeReason}
                    <p class="quote">Challenge: {active.challengeReason}</p>
                {/if}
                {#if active?.defense}
                    <p class="quote">Defense: {active.defense}</p>
                {/if}
                {#if active?.rebuttal}
                    <p class="quote">Rebuttal: {active.rebuttal}</p>
                {/if}
                {#if iAmAnswering}
                    <p class="status" data-testid="answerer-vote-waiting">The table is judging your answer.</p>
                {:else if myVote === 'SINCERE' || myVote === 'BLUFF'}
                    <p class="status">
                        You voted {myVote === 'SINCERE' ? 'Sincere' : 'Bluff'}. Waiting for the rest of the table.
                    </p>
                {:else}
                    <div class="row">
                        <Button
                            variant="success"
                            size="lg"
                            disabled={busy}
                            onclick={() => run(() => api.vote(mySlot, 'SINCERE' as VerdictVote))}>Sincere</Button
                        >
                        <Button
                            variant="danger"
                            size="lg"
                            disabled={busy}
                            onclick={() => run(() => api.vote(mySlot, 'BLUFF' as VerdictVote))}>Bluff</Button
                        >
                    </div>
                {/if}
            </section>
        {/if}

        {#if phase === 'JUDGE'}
            <section class="panel" data-testid="judge-panel">
                <h2>Judge reviewing</h2>
                {#if active?.challengeReason}
                    <p class="quote">Challenge: {active.challengeReason}</p>
                {/if}
                {#if active?.defense}
                    <p class="quote">Defense: {active.defense}</p>
                {/if}
                {#if active?.rebuttal}
                    <p class="quote">Rebuttal: {active.rebuttal}</p>
                {/if}
                <p class="hint">The AI judge is ruling on this Challenge. Humans do not vote in this game.</p>
            </section>
        {/if}

        {#if cs.judgeVerdict && phase === 'GIVE_CARD'}
            <section class="panel" data-testid="judge-verdict">
                <h2>
                    {#if judgeBrokeTie}
                        Table tied. Judge broke the tie: {cs.judgeVerdict === 'SINCERE' ? 'Sincere' : 'Bluff'}
                    {:else}
                        Judge ruled {cs.judgeVerdict === 'SINCERE' ? 'Sincere' : 'Bluff'}
                    {/if}
                </h2>
                {#if cs.judgeReason}
                    <p class="quote">{cs.judgeReason}</p>
                {/if}
            </section>
        {/if}

        {#if phase === 'GIVE_CARD' && active?.giveFromSlot === mySlot}
            <section class="panel action-panel" data-testid="action-panel">
                <p class="action-label">Your action</p>
                <h2>Give a Dilemma to {playerName(active.giveToSlot ?? -1)}</h2>
                <p class="hint">
                    {cs.judgeMode || judgeBrokeTie
                        ? 'The judge ruled against you.'
                        : 'The challenge vote went against you.'} Choose one card from Your Hand below.
                </p>
            </section>
        {:else if phase === 'GIVE_CARD'}
            <section class="panel">
                <p class="status">
                    Waiting for {playerName(active?.giveFromSlot ?? -1)} to give a Dilemma to
                    {playerName(active?.giveToSlot ?? -1)}.
                </p>
            </section>
        {/if}

        {#if showHand && !canAsk}
            {@render handPanel()}
        {/if}

        <div class="turn-log" data-testid="turn-log">
            <Accordion bind:value={turnLogOpen}>
                <AccordionItem id="turn-log" title={turnLogTitle}>
                    {#if cs.turnLog.length === 0}
                        <p class="muted">No turns yet.</p>
                    {:else}
                        <ol class="log-list">
                            {#each [...cs.turnLog].reverse() as entry}
                                <li>
                                    <strong>{playerName(entry.askingSlot)}</strong> asked
                                    <strong>{playerName(entry.answeringSlot)}</strong>:
                                    {entry.prompt}
                                    → {replyLabel(entry.answer)}
                                    {#if entry.dependsReason}({entry.dependsReason}){/if}
                                    · Desired Reply {replyLabel(entry.replyWas)}
                                    ({entry.matched ? 'match' : 'miss'})
                                    {#if entry.challenge}
                                        · Challenge by {playerName(entry.challenge.challengerSlot)}:
                                        {entry.challenge.outcome}
                                        {#if entry.challenge.sincereVotes + entry.challenge.bluffVotes > 0}
                                            ({entry.challenge.sincereVotes} sincere / {entry.challenge.bluffVotes} bluff)
                                        {/if}
                                        {#if entry.challenge.judgeReason}
                                            · Judge: {entry.challenge.judgeReason}
                                        {/if}
                                    {/if}
                                </li>
                            {/each}
                        </ol>
                    {/if}
                </AccordionItem>
            </Accordion>
        </div>

        {#if footer}
            <div class="game-footer">
                {@render footer()}
            </div>
        {/if}
    </div>
</div>

<style>
    .game {
        max-width: 960px;
        margin: 0 auto;
        width: 100%;
        height: 100%;
        min-height: 0;
        display: flex;
        flex-direction: column;
        box-sizing: border-box;
    }
    .action-banner {
        flex-shrink: 0;
        z-index: 20;
        padding: 0.85rem 1rem;
        background: color-mix(in srgb, var(--game-accent, #f59e0b) 22%, #18181b);
        border-bottom: 2px solid var(--game-accent, #f59e0b);
        color: #fef3c7;
        font-weight: 700;
        font-size: 1.05rem;
        text-align: center;
        box-shadow: 0 8px 20px rgb(0 0 0 / 0.35);
    }
    .game-body {
        flex: 1;
        min-height: 0;
        overflow: auto;
        overscroll-behavior: contain;
        display: flex;
        flex-direction: column;
        gap: 1rem;
        padding: 1rem;
        padding-bottom: calc(1rem + env(safe-area-inset-bottom, 0px));
        box-sizing: border-box;
        -webkit-overflow-scrolling: touch;
    }
    .game-footer {
        margin-top: 0.25rem;
    }
    .panel {
        background: #18181b;
        border: 1px solid #3f3f46;
        border-radius: 12px;
        padding: 1rem 1.1rem;
    }
    .panel h2 {
        margin: 0 0 0.55rem;
        font-size: 1.28rem;
        font-weight: 700;
        line-height: 1.25;
        letter-spacing: -0.015em;
        color: #fafafa;
    }
    .panel p {
        margin: 0 0 0.55rem;
    }
    .panel p:last-child {
        margin-bottom: 0;
    }
    .dilemma {
        padding: 1.15rem 1.2rem 1rem;
    }
    .dilemma h2 {
        margin-bottom: 0.7rem;
        font-size: 1.4rem;
        letter-spacing: -0.02em;
        color: var(--game-accent-soft, #fbbf24);
    }
    .action-panel {
        border-color: var(--game-accent, #f59e0b);
        box-shadow:
            0 0 0 1px color-mix(in srgb, var(--game-accent, #f59e0b) 45%, transparent),
            0 10px 28px rgb(0 0 0 / 0.28);
        background: color-mix(in srgb, var(--game-accent, #f59e0b) 8%, #18181b);
    }
    .action-panel h2 {
        color: #fef3c7;
    }
    .panel .action-label {
        margin: 0 0 0.35rem;
        font-size: 0.72rem;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--game-accent, #f59e0b);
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
        min-height: 44px;
        color: inherit;
        touch-action: manipulation;
        font-size: 1rem;
    }
    .hand button.selected,
    .targets button.selected {
        border-color: var(--game-accent, #f59e0b);
        background: color-mix(in srgb, var(--game-accent, #f59e0b) 18%, #27272a);
        box-shadow: 0 0 0 1px color-mix(in srgb, var(--game-accent, #f59e0b) 55%, transparent);
    }
    .targets {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin-bottom: 0.75rem;
    }
    .targets button {
        width: auto;
        min-width: 44px;
    }
    .row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin-bottom: 0.75rem;
    }
    .row :global(.btn-base) {
        flex: 1 1 auto;
        min-width: min(100%, 7.5rem);
    }
    .pass-row {
        margin-bottom: 0.75rem;
    }
    .pass-row :global(.btn-base) {
        width: auto;
        min-width: 8.5rem;
        max-width: 12rem;
        color: #f4f4f5;
        border-color: #71717a;
        background: #27272a;
    }
    .pass-row :global(.btn-base:hover:not(.btn-disabled):not(.btn-loading)) {
        border-color: var(--game-accent-soft, #fbbf24);
        background: #3f3f46;
        color: #fafafa;
    }
    .reply-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
    }
    .reply-bar h2,
    .reply-bar .hint,
    .panel .reply {
        margin: 0;
    }
    .reply {
        font-size: 1.5rem;
        font-weight: 700;
        letter-spacing: 0.05em;
        color: var(--game-accent, #f59e0b);
    }
    .hand button:disabled {
        opacity: 0.45;
        cursor: not-allowed;
        filter: grayscale(0.35);
    }
    .panel .prompt {
        margin: 0;
        font-size: 1.18rem;
        line-height: 1.55;
        color: #f4f4f5;
    }
    .panel .format-hint {
        margin: 0.45rem 0 0;
        font-size: 0.8rem;
        line-height: 1.4;
        color: #71717a;
        letter-spacing: 0.01em;
    }
    .panel .asked-by {
        margin: 0.9rem 0 0;
        padding-top: 0.65rem;
        border-top: 1px solid #27272a;
        font-size: 0.78rem;
        line-height: 1.4;
        color: #a1a1aa;
        letter-spacing: 0.01em;
    }
    .panel .result {
        margin: 0.75rem 0 0;
        font-size: 0.95rem;
        color: #d4d4d8;
    }
    .result strong {
        color: #fafafa;
        font-weight: 700;
    }
    .status {
        color: #d4d4d8;
        line-height: 1.45;
    }
    .panel .quote {
        margin: 0.65rem 0 0;
        background: #27272a;
        padding: 0.75rem;
        border-radius: 8px;
        border-left: 3px solid #a855f7;
        color: #e4e4e7;
        font-size: 0.95rem;
        line-height: 1.45;
    }
    .error {
        color: #f87171;
    }
    .panel .muted,
    .panel .hint {
        margin: 0 0 0.7rem;
        font-size: 0.88rem;
        line-height: 1.45;
        color: #a1a1aa;
    }
    label {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        margin: 0.5rem 0;
        font-size: 0.9rem;
    }
    textarea {
        background: #09090b;
        border: 1px solid #3f3f46;
        border-radius: 8px;
        color: inherit;
        padding: 0.5rem 0.75rem;
        font-size: 16px;
        line-height: 1.4;
        resize: vertical;
        width: 100%;
        box-sizing: border-box;
    }
    .turn-log {
        margin-top: 0.25rem;
    }
    .log-list {
        margin: 0;
        padding-left: 1.25rem;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        font-size: 0.9rem;
    }
    .win {
        border-color: #34d399;
        box-shadow: 0 0 0 1px rgb(52 211 153 / 0.35);
        background: color-mix(in srgb, #34d399 10%, #18181b);
    }
    .game-over-kicker {
        margin: 0 0 0.35rem;
        font-size: 0.72rem;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: #86efac;
    }
    .win h2 {
        color: #34d399;
        font-size: 1.7rem;
    }
    .win :global(.btn-base) {
        margin-top: 0.75rem;
    }
    .match-panel {
        border-color: #34d399;
        box-shadow: 0 0 0 1px rgb(52 211 153 / 0.35);
    }
    .match-result {
        color: #bbf7d0;
    }
    .miss-result {
        color: #fecaca;
    }
    .match-check,
    .miss-x {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 1.35rem;
        height: 1.35rem;
        margin-right: 0.35rem;
        border-radius: 999px;
        font-weight: 800;
        animation: check-pop 0.35s ease-out;
    }
    .match-check {
        background: #34d399;
        color: #052e16;
    }
    .miss-x {
        background: #f87171;
        color: #450a0a;
    }
    .motion-stage {
        margin-top: 0.85rem;
        display: flex;
        flex-direction: column;
        gap: 0.4rem;
    }
    .motion-card {
        background: #27272a;
        border: 1px solid #3f3f46;
        border-radius: 8px;
        padding: 0.75rem;
        color: #f4f4f5;
    }
    .motion-card.discarding {
        animation: discard-card 0.72s ease-in forwards;
    }
    .motion-card.drawing {
        animation: draw-card 0.64s ease-out;
        border-color: var(--game-accent, #f59e0b);
    }
    .motion-caption {
        margin: 0;
        font-size: 0.82rem;
        color: #a1a1aa;
    }
    .hand button.discarding {
        animation: discard-card 0.72s ease-in forwards;
        border-color: #34d399;
    }
    .hand button.drawing {
        animation: draw-card 0.64s ease-out;
        border-color: var(--game-accent, #f59e0b);
    }
    @keyframes check-pop {
        from {
            transform: scale(0.4);
            opacity: 0;
        }
        to {
            transform: scale(1);
            opacity: 1;
        }
    }
    @keyframes discard-card {
        to {
            transform: translateY(18px) scale(0.92);
            opacity: 0;
        }
    }
    @keyframes draw-card {
        from {
            transform: translateY(-16px) scale(0.94);
            opacity: 0;
        }
        to {
            transform: translateY(0) scale(1);
            opacity: 1;
        }
    }
    @media (prefers-reduced-motion: reduce) {
        .match-check,
        .miss-x,
        .motion-card.discarding,
        .motion-card.drawing,
        .hand button.discarding,
        .hand button.drawing {
            animation: none;
        }
    }

    @media (max-width: 1024px) {
        .action-banner {
            position: static;
            margin: 0;
        }
        .game-body {
            padding-left: calc(1rem + env(safe-area-inset-left, 0px));
            padding-right: calc(1rem + env(safe-area-inset-right, 0px));
        }
        .row :global(.btn-base) {
            flex: 1 1 100%;
        }
        .reply-bar {
            flex-wrap: wrap;
            align-items: flex-start;
        }
    }

    @media (min-width: 1025px) {
        .action-banner {
            position: sticky;
            top: 0;
            margin: 0;
        }
        .game {
            height: auto;
            min-height: 100%;
            max-height: none;
        }
        .game-body {
            /* Desktop: side panel main scrolls; body expands naturally */
            overflow: visible;
            flex: none;
        }
    }
</style>
