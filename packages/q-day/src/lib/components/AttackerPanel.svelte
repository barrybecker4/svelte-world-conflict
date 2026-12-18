<script lang="ts">
    import { onDestroy, untrack } from 'svelte';
    import {
        ATTACK_SCHEME_LABELS,
        DEFAULT_TOY_DIAL,
        buildSchemeAttack,
        idleAttackVisual,
        type AttackBotId,
        type SchemeAttackTrace,
        type SchemeId,
        type ToyDial
    } from '#lib/core/index.js';
    import { audioSystem, playComputeTick, playSoundSafe, SOUNDS } from '#lib/client/audio/index.js';
    import AttackTraceView from './AttackTraceView.svelte';
    import ToyBadge from './lab/ToyBadge.svelte';

    type BotId = AttackBotId;

    interface Props {
        initialBot?: BotId;
        dial?: ToyDial;
        schemeId?: SchemeId;
        oncomplete?: () => void;
    }

    let { initialBot = 'shor', dial, schemeId = 'schnorr', oncomplete }: Props = $props();

    const activeDial = $derived<ToyDial>(dial ?? DEFAULT_TOY_DIAL);
    const hasCustomDial = $derived(dial !== undefined);

    const bots: Array<{ id: BotId; label: string; blurb: string; tip: string }> = [
        {
            id: 'shor',
            label: 'Shor',
            blurb: 'Recovers Schnorr secrets in the tiny group.',
            tip: 'Toy Shor: recovers the Schnorr secret s from the public point g^s by searching the tiny group. With s, the attacker can forge. Real Shor needs a large quantum computer — this demo is deliberately breakable.'
        },
        {
            id: 'grover',
            label: 'Grover',
            blurb: 'Square-root search over hashBits.',
            tip: 'Toy Grover: quantum search that needs roughly √N tries instead of N. Hash-based schemes fight this with longer hashes.'
        },
        {
            id: 'reuse',
            label: 'Reuse',
            blurb: 'Forges from overlapping WOTS reveals.',
            tip: 'Reuse attack: if a one-time hash ladder (WOTS) is signed twice, revealed rungs overlap and the attacker can forge other messages. Never reuse a one-time key.'
        },
        {
            id: 'lattice',
            label: 'Lattice',
            blurb: 'Instant in 2D; cost grows with dimension.',
            tip: 'Toy lattice reduction: easy in 2D (recovers a short basis), but estimated cost explodes as dimension grows. Real ML-DSA (Dilithium) and Falcon (FN-DSA) use high dimension so this stays hard.'
        },
        {
            id: 'brute',
            label: 'Brute force',
            blurb: 'Tries every toy hash value.',
            tip: 'Classical brute force: tries every candidate until one matches (~2^hashBits). Good for seeing why tiny toy hashes are unsafe.'
        },
        {
            id: 'averaging',
            label: 'Averaging',
            blurb: 'Averages ML-DSA (Dilithium) responses when rejection is off.',
            tip: 'Averaging attack on toy ML-DSA (Dilithium): if rejection sampling is off, responses leak the secret vector and averaging many signatures recovers it.'
        }
    ];

    const schemeChoices: SchemeId[] = ['schnorr', 'slh-dsa', 'shrincs', 'ml-dsa', 'falcon'];

    const startBot = untrack(() => initialBot);
    const startScheme = untrack(() => schemeId);
    let selected = $state<BotId>(startBot);
    let targetScheme = $state<SchemeId>(startScheme);
    let rejectionEnabled = $state(false);
    let frameIndex = $state(-1);
    let playing = $state(false);
    let finished = $state(false);
    let playToken = 0;
    onDestroy(() => {
        playToken += 1;
    });

    const trace = $derived<SchemeAttackTrace>(
        buildSchemeAttack({
            bot: selected,
            schemeId: targetScheme,
            dial: activeDial,
            rejectionEnabled
        })
    );

    const currentFrame = $derived(frameIndex >= 0 ? trace.frames[frameIndex] : undefined);
    const visual = $derived(currentFrame?.visual ?? idleAttackVisual(targetScheme));
    const detail = $derived(
        currentFrame?.detail ?? bots.find(bot => bot.id === selected)?.blurb ?? 'Pick a bot and press Step.'
    );
    const progress = $derived(currentFrame?.progress ?? 0);
    const done = $derived(finished);
    const forged = $derived(finished && trace.forged);
    const cost = $derived(trace.cost);
    const progressPct = $derived(Math.round(progress * 100));
    const outcome = $derived(forged ? 'forged!' : done ? 'blocked' : progress > 0 || playing ? 'running' : 'ready');
    const activeBotMeta = $derived(bots.find(bot => bot.id === selected)!);
    const logLines = $derived(
        frameIndex < 0 ? [] : trace.frames.slice(Math.max(0, frameIndex - 4), frameIndex + 1).map(frame => frame.detail)
    );

    let lastDialKey = `${untrack(() => activeDial.hashBits)}:${untrack(() => activeDial.lattice.dimension)}`;
    let lastSchemeProp = startScheme;

    $effect(() => {
        const nextScheme = schemeId;
        if (nextScheme === lastSchemeProp) return;
        lastSchemeProp = nextScheme;
        targetScheme = nextScheme;
        resetPlayback();
    });

    $effect(() => {
        const key = `${activeDial.hashBits}:${activeDial.lattice.dimension}`;
        if (key === lastDialKey) return;
        lastDialKey = key;
        resetPlayback();
    });

    function resetPlayback() {
        playToken += 1;
        playing = false;
        finished = false;
        frameIndex = -1;
    }

    function selectBot(id: BotId) {
        selected = id;
        resetPlayback();
    }

    function selectScheme(next: SchemeId) {
        targetScheme = next;
        resetPlayback();
    }

    function toggleRejection() {
        rejectionEnabled = !rejectionEnabled;
        resetPlayback();
    }

    function prefersReducedMotion(): boolean {
        return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    function finishIfDone() {
        if (frameIndex >= trace.frames.length - 1) {
            finished = true;
            playing = false;
            playSoundSafe(audioSystem, trace.forged ? SOUNDS.FORGED : SOUNDS.BLOCKED);
            oncomplete?.();
        }
    }

    function stepOnce() {
        if (playing || finished) return;
        playComputeTick();
        frameIndex = Math.min(trace.frames.length - 1, frameIndex + 1);
        finishIfDone();
    }

    async function runToFinish() {
        if (playing || finished) return;
        const token = ++playToken;
        playing = true;
        playComputeTick();
        const delayMs = prefersReducedMotion() ? 0 : 70;
        while (frameIndex < trace.frames.length - 1) {
            if (token !== playToken) return;
            frameIndex += 1;
            playComputeTick();
            if (delayMs > 0) {
                await new Promise(resolve => setTimeout(resolve, delayMs));
            }
        }
        if (token !== playToken) return;
        finishIfDone();
    }
</script>

<div class="panel" data-testid="attacker-panel">
    <header class="head">
        <ToyBadge />
        <h3>Attacker panel</h3>
        <span class="sub">Pick a toy attacker and watch it try to forge the target scheme.</span>
        {#if hasCustomDial}
            <span class="dial-chip" data-testid="attacker-dial-chip">
                Live dials: hashBits={activeDial.hashBits} · dim={activeDial.lattice.dimension}
            </span>
        {/if}
    </header>

    <div class="target-row">
        <label class="scheme-pick">
            Target scheme
            <select
                data-testid="attacker-scheme"
                value={targetScheme}
                onchange={event => selectScheme(event.currentTarget.value as SchemeId)}
            >
                {#each schemeChoices as choice}
                    <option value={choice}>{ATTACK_SCHEME_LABELS[choice]}</option>
                {/each}
            </select>
        </label>
        <span class="target-chip" data-testid="attacker-target-scheme">
            Attacking {ATTACK_SCHEME_LABELS[targetScheme]}
        </span>
        {#if targetScheme === 'ml-dsa'}
            <label class="reject-toggle">
                <input
                    type="checkbox"
                    data-testid="attacker-rejection"
                    checked={rejectionEnabled}
                    onchange={toggleRejection}
                />
                Rejection sampling
            </label>
        {/if}
    </div>

    <div class="bots" role="tablist" aria-label="Attacker bots">
        {#each bots as bot}
            <button
                type="button"
                role="tab"
                aria-selected={selected === bot.id}
                class:active={selected === bot.id}
                data-testid={`attacker-bot-${bot.id}`}
                title={bot.tip}
                onclick={() => selectBot(bot.id)}
            >
                <span class="avatar" aria-hidden="true">{bot.label.slice(0, 1)}</span>
                {bot.label}
            </button>
        {/each}
    </div>

    <p class="bot-tip">{activeBotMeta.tip}</p>

    <AttackTraceView {visual} running={playing || (frameIndex >= 0 && !finished)} />

    {#if logLines.length > 0}
        <ol class="calc-log" data-testid="attacker-calc-log">
            {#each logLines as line, index}
                <li class:latest={index === logLines.length - 1}>{line}</li>
            {/each}
        </ol>
    {/if}

    <div class="meter">
        <div class="meter-row">
            <span title="Toy work units at current dials (not a real hardware or qubit quote).">
                Cost estimate: <strong>{cost.toLocaleString()}</strong>
            </span>
            <span>Attack progress: <strong>{progressPct}%</strong></span>
        </div>
        <div
            class="bar"
            role="progressbar"
            aria-label="Attack progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPct}
            data-testid="attacker-progress-bar"
        >
            <div class="fill" class:forged style="width: {progressPct}%"></div>
        </div>
    </div>

    <div class="actions">
        <button type="button" data-testid="attacker-step" onclick={stepOnce} disabled={done || playing}>Step</button>
        <button
            type="button"
            class="secondary"
            data-testid="attacker-run-all"
            onclick={() => void runToFinish()}
            disabled={done || playing}
        >
            Run to finish
        </button>
        {#if progress > 0 || done || playing}
            <button type="button" class="ghost" data-testid="attacker-reset" onclick={() => selectBot(selected)}>
                Reset
            </button>
        {/if}
        <span class="outcome" class:forged class:blocked={done && !forged} data-testid="attacker-outcome">
            {outcome}
        </span>
    </div>

    <p class="status" data-testid="attacker-status" aria-live="polite">{detail}</p>
</div>

<style>
    .panel {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }
    .head {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        flex-wrap: wrap;
    }
    .head h3 {
        margin: 0;
        font-size: 1.05rem;
    }
    .sub {
        font-size: 0.8rem;
        color: #94a3b8;
    }
    .dial-chip,
    .target-chip {
        margin-left: auto;
        font-size: 0.72rem;
        font-weight: 700;
        padding: 0.18rem 0.5rem;
        border-radius: 999px;
        border: 1px solid color-mix(in srgb, var(--game-accent-400) 55%, #334155);
        background: color-mix(in srgb, var(--game-accent-900) 40%, #0f172a);
        color: var(--game-accent-200);
        font-variant-numeric: tabular-nums;
    }
    .target-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.65rem;
    }
    .scheme-pick,
    .reject-toggle {
        display: inline-flex;
        align-items: center;
        gap: 0.4rem;
        min-height: 44px;
        color: #e2e8f0;
        font-size: 0.84rem;
        font-weight: 600;
    }
    .scheme-pick select {
        min-height: 40px;
        border-radius: 0.35rem;
        border: 1px solid #475569;
        background: #1e293b;
        color: #e2e8f0;
        padding: 0.25rem 0.5rem;
    }
    .scheme-pick select:focus-visible,
    .reject-toggle input:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .bots {
        display: flex;
        flex-wrap: wrap;
        gap: 0.4rem;
        align-items: center;
    }
    .bots button {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
        min-height: 42px;
        padding: 0.3rem 0.65rem;
        border-radius: 0.35rem;
        border: 1px solid #475569;
        background: #1e293b;
        color: #e2e8f0;
        cursor: pointer;
        touch-action: manipulation;
    }
    .bots button.active {
        border-color: var(--game-accent-400);
        background: var(--game-accent-800);
    }
    .bots button:focus-visible,
    .actions button:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .avatar {
        width: 1.4rem;
        height: 1.4rem;
        border-radius: 999px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: var(--game-accent-600);
        font-weight: 700;
        font-size: 0.72rem;
    }
    .bot-tip {
        margin: 0;
        padding: 0.55rem 0.75rem;
        border-radius: 0.4rem;
        border: 1px solid #334155;
        background: #0f172a;
        font-size: 0.82rem;
        color: #cbd5e1;
        line-height: 1.4;
    }
    .calc-log {
        margin: 0;
        padding: 0.45rem 0.7rem 0.45rem 1.4rem;
        border-radius: 0.4rem;
        background: #0f172a;
        border: 1px solid #1e293b;
        color: #64748b;
        font-size: 0.76rem;
        font-variant-numeric: tabular-nums;
    }
    .calc-log li.latest {
        color: #e2e8f0;
    }
    .meter-row {
        display: flex;
        justify-content: space-between;
        gap: 0.75rem;
        flex-wrap: wrap;
        font-size: 0.84rem;
        color: #cbd5e1;
        margin-bottom: 0.35rem;
    }
    .meter-row strong {
        color: #f8fafc;
        font-variant-numeric: tabular-nums;
    }
    .bar {
        height: 0.65rem;
        border-radius: 999px;
        background: #0f172a;
        border: 1px solid #334155;
        overflow: hidden;
    }
    .fill {
        height: 100%;
        background: var(--game-accent-400);
        transition: width 0.2s ease;
    }
    .fill.forged {
        background: #ef4444;
    }
    .actions {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 0.5rem;
    }
    .actions button {
        min-height: 44px;
        padding: 0.4rem 0.85rem;
        border-radius: 0.35rem;
        border: 1px solid var(--game-accent-500);
        background: var(--game-accent-800);
        color: #ecfeff;
        font-weight: 600;
        cursor: pointer;
    }
    .actions button.secondary {
        border-color: #475569;
        background: #1e293b;
        color: #e2e8f0;
    }
    .actions button.ghost {
        border-color: #334155;
        background: transparent;
        color: #94a3b8;
    }
    .actions button:disabled {
        opacity: 0.45;
        cursor: not-allowed;
    }
    .outcome {
        display: inline-flex;
        align-items: center;
        margin-left: 0.25rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #94a3b8;
    }
    .outcome.forged {
        color: #f87171;
    }
    .outcome.blocked {
        color: #5eead4;
    }
    .status {
        margin: 0;
        font-size: 0.85rem;
        color: #94a3b8;
    }
</style>
