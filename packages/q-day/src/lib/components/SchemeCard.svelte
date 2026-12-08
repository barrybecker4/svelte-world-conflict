<script lang="ts">
    import { Accordion, AccordionItem } from 'shared-ui';
    import { SCHEME_CATALOG, type SchemeCardCopy } from './catalog/schemeCatalog';
    import ExplainTip from './lab/ExplainTip.svelte';
    import ToyBadge from './lab/ToyBadge.svelte';

    interface Props {
        schemeId?: SchemeCardCopy['schemeId'];
    }

    let { schemeId = 'schnorr' }: Props = $props();

    const entry = $derived(SCHEME_CATALOG.find(item => item.schemeId === schemeId) ?? SCHEME_CATALOG[0]!);

    let openMath = $state<string | null>(null);
</script>

<article class="card" data-testid={`scheme-card-${entry.schemeId}`}>
    <header class="head">
        <ToyBadge />
        <h3>{entry.title}</h3>
        <ExplainTip
            text="Teaching summary only. Toy parameters are tiny on purpose and are not secure."
            testid={`scheme-card-tip-${entry.schemeId}`}
        />
    </header>

    <div class="picture" aria-hidden="true" data-testid={`scheme-card-picture-${entry.schemeId}`}>
        <svg viewBox="0 0 120 64" role="presentation">
            <rect x="8" y="12" width="104" height="40" rx="8" fill="#134e4a" stroke="#5eead4" />
            <text x="60" y="38" text-anchor="middle" fill="#ccfbf1" font-size="10" font-weight="700">
                {entry.pictureLabel}
            </text>
        </svg>
    </div>

    <div class="columns">
        <section>
            <h4>Strengths</h4>
            <ul>
                {#each entry.strengths as line}
                    <li>{line}</li>
                {/each}
            </ul>
        </section>
        <section>
            <h4>Risks</h4>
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
                {#each entry.scheme.simplifiedNotes as note}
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
        gap: 0.75rem;
        padding: 0.25rem;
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
    .picture {
        border-radius: 0.5rem;
        overflow: hidden;
        border: 1px solid #334155;
        background: #0f172a;
    }
    .picture svg {
        width: 100%;
        height: auto;
        display: block;
    }
    .columns {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 0.75rem;
    }
    h4 {
        margin: 0 0 0.35rem;
        font-size: 0.85rem;
        color: var(--game-accent-300);
    }
    ul {
        margin: 0;
        padding-left: 1.1rem;
        color: #cbd5e1;
        font-size: 0.85rem;
    }
    .notes {
        margin: 0;
        color: #94a3b8;
        font-size: 0.85rem;
    }
    @media (max-width: 640px) {
        .columns {
            grid-template-columns: 1fr;
        }
    }
</style>
