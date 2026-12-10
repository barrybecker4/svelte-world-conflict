<script lang="ts">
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
        type MlDsaSignature
    } from '#lib/core/index.js';
    import { DEMO_SEEDS } from './catalog/demoSeeds';
    import ExplainTip from './lab/ExplainTip.svelte';
    import ToyBadge from './lab/ToyBadge.svelte';

    type BotId = 'shor' | 'grover' | 'reuse' | 'lattice' | 'brute' | 'averaging';

    interface Props {
        initialBot?: BotId;
        oncomplete?: () => void;
    }

    let { initialBot = 'shor', oncomplete }: Props = $props();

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
            tip: 'Toy Grover: quantum search that needs roughly √N tries instead of N. Press Step repeatedly — the progress bar fills as tries accumulate. Hash-based schemes fight this with longer hashes.'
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
            tip: 'Classical brute force: try every candidate until one matches. Cost is about 2^hashBits. Progress advances one try per Step — good for seeing why tiny toy hashes are unsafe.'
        },
        {
            id: 'averaging',
            label: 'Averaging',
            blurb: 'Averages ML-DSA responses when rejection is off.',
            tip: 'Averaging attack on toy ML-DSA: if rejection sampling is off, responses leak the secret vector and averaging many signatures recovers it. Real Dilithium rejects leaky responses.'
        }
    ];

    let selected = $state<BotId>(initialBot);
    let attacker = $state<Attacker>(buildAttacker(initialBot));
    let detail = $state('Pick a bot and press Step.');
    let forged = $state(false);
    let done = $state(false);
    let progress = $state(0);

    function buildAttacker(id: BotId): Attacker {
        if (id === 'shor') {
            const keys = schnorrScheme.generateKeys(new SeededRandom(DEMO_SEEDS.attackerShor));
            return createShorAttacker(keys.publicKey.point);
        }
        if (id === 'grover') return createGroverAttacker(4);
        if (id === 'reuse') {
            const wots = generateWotsKeys(new SeededRandom(DEMO_SEEDS.attackerReuse), 4);
            return createReuseAttacker([signWots(wots.secret, 'a'), signWots(wots.secret, 'b')]);
        }
        if (id === 'lattice') return createLatticeReductionAttacker(2);
        if (id === 'averaging') {
            const dial = {
                ...DEFAULT_TOY_DIAL,
                lattice: { ...DEFAULT_TOY_DIAL.lattice, rejectionEnabled: false }
            };
            const keys = mlDsaScheme.generateKeys(new SeededRandom(DEMO_SEEDS.zCloud), dial);
            const samples: Array<{ challenge: number; response: MlDsaSignature['response'] }> = [];
            const random = new SeededRandom(100);
            for (let index = 0; index < 40; index++) {
                const signed = mlDsaScheme.sign(keys.secret, `a${index}`, random);
                const signature = signed.signature as MlDsaSignature;
                samples.push({ challenge: signature.challenge, response: signature.response });
            }
            return createAveragingAttacker(samples, keys.secret.secretVector);
        }
        return createBruteForceAttacker({
            hashBits: 4,
            target: 7,
            predicate: candidate => candidate === 7
        });
    }

    function selectBot(id: BotId) {
        selected = id;
        attacker = buildAttacker(id);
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

    const cost = $derived(attacker.estimatedCost(DEFAULT_TOY_DIAL));
    const progressPct = $derived(Math.round(progress * 100));
    const outcome = $derived(forged ? 'forged!' : done ? 'blocked' : progress > 0 ? 'running' : 'ready');
</script>

<div class="panel" data-testid="attacker-panel">
    <header class="head">
        <ToyBadge />
        <h3>Attacker panel</h3>
        <ExplainTip
            text="Pick a toy attacker, then press Step to advance it. Forged means it produced a usable forgery under toy parameters — not real crypto advice."
            testid="attacker-panel-tip"
        />
    </header>

    <div class="bots" role="tablist" aria-label="Attacker bots">
        {#each bots as bot}
            <span class="bot-with-tip">
                <button
                    type="button"
                    role="tab"
                    aria-selected={selected === bot.id}
                    class:active={selected === bot.id}
                    data-testid={`attacker-bot-${bot.id}`}
                    onclick={() => selectBot(bot.id)}
                >
                    <span class="avatar" aria-hidden="true">{bot.label.slice(0, 1)}</span>
                    {bot.label}
                </button>
                <ExplainTip text={bot.tip} testid={`attacker-bot-${bot.id}-tip`} />
            </span>
        {/each}
    </div>

    <div class="meter">
        <div class="meter-label">
            Cost estimate: {cost}
            <ExplainTip
                text="How many toy work units this attacker expects to need at default dials (hash bits, lattice dimension, …). Lower means cheaper for the attacker in this teaching model — not a real dollar or qubit quote."
                testid="attacker-cost-tip"
            />
        </div>
        <div class="meter-label">
            Attack progress: {progressPct}%
            <ExplainTip
                text="How far this bot has gotten through its attack. Starts at 0% until you press Step. Multi-step bots (Grover, brute force) fill gradually; one-shot bots (Shor, reuse, lattice, averaging) jump to 100% on a single Step."
                testid="attacker-progress-tip"
            />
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
            <div class="fill" style="width: {progressPct}%"></div>
        </div>
    </div>

    <div class="actions">
        <span class="action-with-tip">
            <button type="button" data-testid="attacker-step" onclick={stepOnce} disabled={done && forged}>
                Step
            </button>
            <ExplainTip
                text="Advance the selected attacker by one toy step. Watch the progress bar and status line — when it forges, the secret (or a forgery) is in play."
                testid="attacker-step-tip"
            />
        </span>
        <span class="outcome-row">
            <span class="outcome" class:forged class:blocked={done && !forged} data-testid="attacker-outcome">
                {outcome}
            </span>
            <ExplainTip
                text={forged
                    ? 'The bot found a forgery under toy parameters.'
                    : done
                      ? 'The attempt finished without a forgery under these toy settings.'
                      : 'Still running — press Step to continue the attack.'}
                testid="attacker-outcome-tip"
            />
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
    }
    .head h3 {
        margin: 0;
        font-size: 1.05rem;
    }
    .bots {
        display: flex;
        flex-wrap: wrap;
        gap: 0.4rem;
        align-items: center;
    }
    .bot-with-tip,
    .action-with-tip {
        display: inline-flex;
        align-items: center;
        gap: 0.15rem;
    }
    .bots button {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
        min-height: 44px;
        padding: 0.35rem 0.65rem;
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
        width: 1.5rem;
        height: 1.5rem;
        border-radius: 999px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: var(--game-accent-600);
        font-weight: 700;
        font-size: 0.75rem;
    }
    .meter-label {
        display: flex;
        align-items: center;
        gap: 0.25rem;
        font-size: 0.85rem;
        color: #cbd5e1;
        margin-bottom: 0.35rem;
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
    }
    .actions {
        display: flex;
        align-items: center;
        gap: 0.75rem;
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
    .outcome-row {
        display: inline-flex;
        align-items: center;
        gap: 0.15rem;
    }
    .outcome {
        display: inline-flex;
        align-items: center;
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
