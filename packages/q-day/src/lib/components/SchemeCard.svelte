<script lang="ts">
    import { Accordion, AccordionItem } from 'shared-ui';
    import { REAL_SIZES, SHRINCS_FALLBACK_BYTES } from '#lib/core/sizes/realSizes.js';
    import { SCHEME_CATALOG, type SchemeCardCopy } from './catalog/schemeCatalog';
    import ExplainTip from './lab/ExplainTip.svelte';
    import SchemePicture from './lab/SchemePicture.svelte';
    import ToyBadge from './lab/ToyBadge.svelte';

    interface Props {
        schemeId?: SchemeCardCopy['schemeId'];
    }

    let { schemeId = 'schnorr' }: Props = $props();

    const entry = $derived(SCHEME_CATALOG.find(item => item.schemeId === schemeId) ?? SCHEME_CATALOG[0]!);
    const size = $derived(REAL_SIZES.find(item => item.schemeId === entry.schemeId));
    const sizeLine = $derived.by(() => {
        if (!size) return null;
        if (size.schemeId === 'shrincs' && size.signatureBytesMax) {
            return `${size.label}: sig ${size.signatureBytes.toLocaleString()}–${size.signatureBytesMax.toLocaleString()} B · fallback ${SHRINCS_FALLBACK_BYTES.toLocaleString()} B · pk ${size.publicKeyBytes} B`;
        }
        return `${size.label}: sig ${size.signatureBytes.toLocaleString()} B · pk ${size.publicKeyBytes.toLocaleString()} B`;
    });

    let openMath = $state<string | null>(null);
</script>

<article class="card" data-testid={`scheme-card-${entry.schemeId}`}>
    <header class="head">
        <ToyBadge />
        <div class="titles">
            <h3>{entry.title}</h3>
            <p class="aka">{entry.aka}</p>
        </div>
        <ExplainTip text={entry.tip} testid={`scheme-card-tip-${entry.schemeId}`} />
    </header>

    <p class="summary" data-testid={`scheme-card-summary-${entry.schemeId}`}>{entry.summary}</p>
    {#if sizeLine}
        <p class="sizes" data-testid={`scheme-card-sizes-${entry.schemeId}`}>
            {sizeLine}
            <span class="size-note"> · {size?.note}</span>
        </p>
    {/if}

    <SchemePicture schemeId={entry.schemeId} caption={entry.pictureCaption} />

    <section class="how" aria-labelledby={`how-${entry.schemeId}`}>
        <h4 id={`how-${entry.schemeId}`}>
            How signing works
            <ExplainTip
                text="Three toy steps — enough intuition for the campaign. Real specs have more machinery."
                testid={`scheme-card-how-tip-${entry.schemeId}`}
            />
        </h4>
        <ol>
            {#each entry.howItWorks as step, index}
                <li data-testid={`scheme-card-how-${entry.schemeId}-${index}`}>{step}</li>
            {/each}
        </ol>
    </section>

    <div class="columns">
        <section>
            <h4>
                Strengths
                <ExplainTip
                    text="Why someone might choose this scheme in the game’s migration story."
                    testid={`scheme-card-strengths-tip-${entry.schemeId}`}
                />
            </h4>
            <ul>
                {#each entry.strengths as line}
                    <li>{line}</li>
                {/each}
            </ul>
        </section>
        <section>
            <h4>
                Risks
                <ExplainTip
                    text="Trade-offs and failure modes the campaign wants you to notice."
                    testid={`scheme-card-risks-tip-${entry.schemeId}`}
                />
            </h4>
            <ul>
                {#each entry.risks as line}
                    <li>{line}</li>
                {/each}
            </ul>
        </section>
    </div>

    <Accordion bind:value={openMath}>
        <AccordionItem id={`simplified-${entry.schemeId}`} title="What we simplified">
            <ul class="notes">
                {#each entry.simplified as note}
                    <li>{note}</li>
                {/each}
            </ul>
        </AccordionItem>
    </Accordion>
</article>

<style>
    .card {
        display: flex;
        flex-direction: column;
        gap: 0.85rem;
        padding: 0.25rem;
        max-width: 36rem;
    }
    .head {
        display: flex;
        align-items: flex-start;
        gap: 0.5rem;
    }
    .titles {
        flex: 1;
        min-width: 0;
    }
    .head h3 {
        margin: 0;
        font-size: 1.15rem;
        line-height: 1.25;
    }
    .aka {
        margin: 0.2rem 0 0;
        font-size: 0.8rem;
        line-height: 1.35;
        color: #94a3b8;
    }
    .summary {
        margin: 0;
        font-size: 0.92rem;
        line-height: 1.5;
        color: #e2e8f0;
    }
    .sizes {
        margin: 0;
        font-size: 0.8rem;
        line-height: 1.4;
        color: var(--game-accent-200);
        font-variant-numeric: tabular-nums;
    }
    .size-note {
        color: #94a3b8;
        font-weight: 400;
    }
    .how h4,
    .columns h4 {
        display: flex;
        align-items: center;
        gap: 0.25rem;
        margin: 0 0 0.4rem;
        font-size: 0.85rem;
        color: var(--game-accent-300);
    }
    .how ol {
        margin: 0;
        padding-left: 1.25rem;
        color: #cbd5e1;
        font-size: 0.85rem;
        line-height: 1.45;
    }
    .how li + li {
        margin-top: 0.35rem;
    }
    .columns {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 0.75rem;
    }
    ul {
        margin: 0;
        padding-left: 1.1rem;
        color: #cbd5e1;
        font-size: 0.85rem;
        line-height: 1.4;
    }
    .notes {
        margin: 0;
        color: #94a3b8;
        font-size: 0.85rem;
        line-height: 1.45;
    }
    @media (max-width: 640px) {
        .columns {
            grid-template-columns: 1fr;
        }
    }
</style>
