<script lang="ts">
    import { SeededRandom, createShorAttacker, schnorrScheme, schnorrPublicFromSecret } from '#lib/core/index.js';
    import { DEMO_SEEDS } from './catalog/demoSeeds';
    import ExplainTip from './lab/ExplainTip.svelte';
    import ToyBadge from './lab/ToyBadge.svelte';

    interface Props {
        ontaskcomplete?: () => void;
        onattackerseen?: () => void;
    }

    let { ontaskcomplete, onattackerseen }: Props = $props();

    const keys = schnorrScheme.generateKeys(new SeededRandom(DEMO_SEEDS.attackerShor));
    let message = $state('pay-alice');
    let signed = $state(false);
    let shorSecret = $state<number | null>(null);
    let status = $state('Sign a message, then run Shor to recover the secret.');

    /** Educational tips for every control on this demo. */
    const TIPS = {
        publicPoint:
            'Your public key — anyone can see this number. It is g^s: the fixed generator raised to your secret. Verifiers use it to check signatures without learning s.',
        secret:
            'Your private key (the number s). You keep it hidden; it is what lets you sign. Anyone who learns s can forge messages as you.',
        checkGs:
            'g is a fixed public generator; s is your secret. Computing g^s is easy and yields the public point. Finding s from that point is the discrete-log problem — hard classically, but toy Shor solves it in this tiny group.',
        message:
            'The text you approve. Signing binds this message to your secret so others can check it was you — and not a different payment.',
        sign: 'Uses your secret to produce a toy Schnorr signature of the message, then verifies it with the public point. No encryption — only proof of approval.',
        runShor:
            'Simulates a quantum discrete-log attack on the public point. Toy Shor searches the tiny group for secret s; with s, an attacker can forge as you. Sign first so you see what is at stake.'
    } as const;

    function signMessage() {
        const result = schnorrScheme.sign(keys.secret, message, new SeededRandom(3));
        const ok = schnorrScheme.verify(keys.publicKey, message, result.signature);
        signed = ok;
        status = ok
            ? `Signed. Public point ${keys.publicKey.point}; commitment ${result.signature.commitment}.`
            : 'Verify failed — unexpected.';
        if (ok) ontaskcomplete?.();
    }

    function runShor() {
        const attacker = createShorAttacker(keys.publicKey.point);
        const result = attacker.step();
        const match = /secret=(\d+)/.exec(result.detail);
        shorSecret = match ? Number(match[1]) : null;
        status = `Shor ${result.forged ? 'forged' : 'failed'}: ${result.detail}`;
        onattackerseen?.();
    }
</script>

<div class="demo" data-testid="schnorr-demo">
    <header class="head">
        <ToyBadge />
        <h3>Schnorr toy</h3>
        <ExplainTip
            text="Schnorr keys are a secret number s and a public point g^s. Sign with s; anyone can verify with the public point. Toy Shor recovers s from that point."
            testid="schnorr-demo-tip"
        />
    </header>

    <dl class="facts">
        <div>
            <dt>
                <span>Public point</span>
                <ExplainTip text={TIPS.publicPoint} testid="schnorr-public-tip" />
            </dt>
            <dd data-testid="schnorr-public">{keys.publicKey.point}</dd>
        </div>
        <div>
            <dt>
                <span>Secret (hidden from attacker)</span>
                <ExplainTip text={TIPS.secret} testid="schnorr-secret-tip" />
            </dt>
            <dd data-testid="schnorr-secret-hidden">••••</dd>
        </div>
        <div>
            <dt>
                <span>Check g^s</span>
                <ExplainTip text={TIPS.checkGs} testid="schnorr-gs-tip" />
            </dt>
            <dd data-testid="schnorr-check-gs">{schnorrPublicFromSecret(keys.secret.scalar)}</dd>
        </div>
    </dl>

    <label class="msg">
        <span class="msg-label">
            <span>Message</span>
            <ExplainTip text={TIPS.message} testid="schnorr-message-tip" />
        </span>
        <input data-testid="schnorr-message" bind:value={message} />
    </label>

    <div class="actions">
        <span class="action-with-tip">
            <button type="button" data-testid="schnorr-sign" onclick={signMessage}>Sign</button>
            <ExplainTip text={TIPS.sign} testid="schnorr-sign-tip" />
        </span>
        <span class="action-with-tip">
            <button type="button" data-testid="schnorr-shor" onclick={runShor} disabled={!signed}>Run Shor</button>
            <ExplainTip text={TIPS.runShor} testid="schnorr-shor-tip" />
        </span>
    </div>

    {#if shorSecret !== null}
        <p class="leak" data-testid="schnorr-shor-secret">
            Recovered secret {shorSecret} (matches {keys.secret.scalar === shorSecret ? 'yes' : 'no'})
        </p>
    {/if}

    <p class="status" data-testid="schnorr-status" aria-live="polite">{status}</p>
</div>

<style>
    .demo {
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
    .facts {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
        gap: 0.5rem;
        margin: 0;
    }
    .facts div {
        padding: 0.5rem;
        border-radius: 0.35rem;
        background: #0f172a;
        border: 1px solid #334155;
    }
    dt {
        display: flex;
        align-items: center;
        gap: 0.2rem;
        font-size: 0.75rem;
        color: #94a3b8;
    }
    dd {
        margin: 0.2rem 0 0;
        font-weight: 700;
        color: var(--game-accent-300);
    }
    .msg {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        font-size: 0.85rem;
        color: #cbd5e1;
    }
    .msg-label {
        display: inline-flex;
        align-items: center;
        gap: 0.25rem;
    }
    .msg input {
        min-height: 44px;
        padding: 0.4rem 0.6rem;
        border-radius: 0.35rem;
        border: 1px solid #475569;
        background: #0f172a;
        color: #f8fafc;
    }
    .actions {
        display: flex;
        gap: 0.5rem;
        flex-wrap: wrap;
        align-items: center;
    }
    .action-with-tip {
        display: inline-flex;
        align-items: center;
        gap: 0.25rem;
    }
    button {
        min-height: 44px;
        padding: 0.4rem 0.85rem;
        border-radius: 0.35rem;
        border: 1px solid var(--game-accent-500);
        background: var(--game-accent-800);
        color: #ecfeff;
        font-weight: 600;
        cursor: pointer;
    }
    button:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }
    button:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .leak {
        margin: 0;
        color: #fca5a5;
        font-weight: 600;
    }
    .status {
        margin: 0;
        font-size: 0.85rem;
        color: #94a3b8;
    }
</style>
