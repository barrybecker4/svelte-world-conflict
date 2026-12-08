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
            text="The public point is generator^secret. Toy Shor searches the tiny group for that secret."
            testid="schnorr-demo-tip"
        />
    </header>

    <dl class="facts">
        <div>
            <dt>Public point</dt>
            <dd data-testid="schnorr-public">{keys.publicKey.point}</dd>
        </div>
        <div>
            <dt>Secret (hidden from attacker)</dt>
            <dd data-testid="schnorr-secret-hidden">••••</dd>
        </div>
        <div>
            <dt>Check g^s</dt>
            <dd>{schnorrPublicFromSecret(keys.secret.scalar)}</dd>
        </div>
    </dl>

    <label class="msg">
        Message
        <input data-testid="schnorr-message" bind:value={message} />
    </label>

    <div class="actions">
        <button type="button" data-testid="schnorr-sign" onclick={signMessage}>Sign</button>
        <button type="button" data-testid="schnorr-shor" onclick={runShor} disabled={!signed}> Run Shor </button>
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
