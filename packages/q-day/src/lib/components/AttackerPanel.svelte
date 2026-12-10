<script lang="ts">
    import { untrack } from 'svelte';
    import {
        DEFAULT_TOY_DIAL,
        SeededRandom,
        createShorAttacker,
        createGroverAttacker,
        createReuseAttacker,
        createLatticeReductionAttacker,
        createBruteForceAttacker,
        createAveragingAttacker,
        generateWotsKeys,
        mlDsaScheme,
        schnorrScheme,
        signWots,
        type Attacker,
        type MlDsaSignature,
        type ToyDial
    } from '#lib/core/index.js';
    import { DEMO_SEEDS } from './catalog/demoSeeds';
    import ToyBadge from './lab/ToyBadge.svelte';

    type BotId = 'shor' | 'grover' | 'reuse' | 'lattice' | 'brute' | 'averaging';

    interface Props {
        initialBot?: BotId;
        dial?: ToyDial;
        oncomplete?: () => void;
    }

    let { initialBot = 'shor', dial, oncomplete }: Props = $props();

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
            tip: 'Toy lattice reduction: easy in 2D (recovers a short basis), but estimated cost explodes as dimension grows. Real ML-DSA/Falcon use high dimension so this stays hard.'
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
            blurb: 'Averages ML-DSA responses when rejection is off.',
            tip: 'Averaging attack on toy ML-DSA: if rejection sampling is off, responses leak the secret vector and averaging many signatures recovers it.'
        }
    ];

    function buildAttacker(id: BotId, currentDial: ToyDial): Attacker {
        if (id === 'shor') {
            const keys = schnorrScheme.generateKeys(new SeededRandom(DEMO_SEEDS.attackerShor));
            return createShorAttacker(keys.publicKey.point);
        }
        if (id === 'grover') return createGroverAttacker(currentDial.hashBits);
        if (id === 'reuse') {
            const wots = generateWotsKeys(new SeededRandom(DEMO_SEEDS.attackerReuse), 4);
            return createReuseAttacker([signWots(wots.secret, 'a'), signWots(wots.secret, 'b')]);
        }
        if (id === 'lattice') return createLatticeReductionAttacker(currentDial.lattice.dimension);
        if (id === 'averaging') {
            const noRejectDial = {
                ...DEFAULT_TOY_DIAL,
                lattice: { ...DEFAULT_TOY_DIAL.lattice, rejectionEnabled: false }
            };
            const keys = mlDsaScheme.generateKeys(new SeededRandom(DEMO_SEEDS.zCloud), noRejectDial);
            const samples: Array<{ challenge: number; response: MlDsaSignature['response'] }> = [];
            const random = new SeededRandom(100);
            for (let index = 0; index < 40; index++) {
                const signed = mlDsaScheme.sign(keys.secret, `a${index}`, random);
                const signature = signed.signature as MlDsaSignature;
                samples.push({ challenge: signature.challenge, response: signature.response });
            }
            return createAveragingAttacker(samples, keys.secret.secretVector);
        }
        const bits = currentDial.hashBits;
        const space = 1 << bits;
        const target = bits === 4 ? 7 : Math.max(1, Math.min(space - 1, Math.floor(space * 0.65)));
        return createBruteForceAttacker({
            hashBits: bits,
            target,
            predicate: candidate => candidate === target
        });
    }

    const startBot = untrack(() => initialBot);
    const startDial = untrack(() => activeDial);
    let selected = $state<BotId>(startBot);
    let attacker = $state<Attacker>(buildAttacker(startBot, startDial));
    let detail = $state(bots.find(bot => bot.id === startBot)?.blurb ?? 'Pick a bot and press Step.');
    let forged = $state(false);
    let done = $state(false);
    let progress = $state(0);

    let lastDialKey = `${startDial.hashBits}:${startDial.lattice.dimension}`;

    $effect(() => {
        const key = `${activeDial.hashBits}:${activeDial.lattice.dimension}`;
        if (key === lastDialKey) return;
        lastDialKey = key;
        if (selected === 'grover' || selected === 'brute' || selected === 'lattice') {
            attacker = buildAttacker(selected, activeDial);
            detail = bots.find(bot => bot.id === selected)?.blurb ?? '';
            forged = false;
            done = false;
            progress = 0;
        }
    });

    function selectBot(id: BotId) {
        selected = id;
        attacker = buildAttacker(id, activeDial);
        detail = bots.find(bot => bot.id === id)?.blurb ?? '';
        forged = false;
        done = false;
        progress = 0;
    }

    function stepOnce() {
        const result = attacker.step();
        detail = result.detail;
        forged = result.forged;
        done = result.done;
        progress = result.progress;
        if (result.done) oncomplete?.();
    }

    function runToFinish() {
        let guard = 0;
        let result = attacker.step();
        while (!result.done && guard < 300) {
            result = attacker.step();
            guard += 1;
        }
        detail = result.detail;
        forged = result.forged;
        done = result.done;
        progress = result.progress;
        if (result.done) oncomplete?.();
    }

    const activeBotMeta = $derived(bots.find(bot => bot.id === selected)!);
    const cost = $derived(attacker.estimatedCost(activeDial));
    const progressPct = $derived(Math.round(progress * 100));
    const outcome = $derived(forged ? 'forged!' : done ? 'blocked' : progress > 0 ? 'running' : 'ready');
</script>

<div class="panel" data-testid="attacker-panel">
    <header class="head">
        <ToyBadge />
        <h3>Attacker panel</h3>
        <span class="sub">Pick a toy attacker and step or run it to see if it forges.</span>
        {#if hasCustomDial}
            <span class="dial-chip" data-testid="attacker-dial-chip">
                Live dials: hashBits={activeDial.hashBits} · dim={activeDial.lattice.dimension}
            </span>
        {/if}
    </header>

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
        <button type="button" data-testid="attacker-step" onclick={stepOnce} disabled={done}>Step</button>
        <button type="button" class="secondary" data-testid="attacker-run-all" onclick={runToFinish} disabled={done}>
            Run to finish
        </button>
        {#if progress > 0 || done}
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
    .dial-chip {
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
