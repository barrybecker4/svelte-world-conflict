<script lang="ts">
    import { Panel } from 'shared-ui';
    import {
        AttackerPanel,
        HashLadder,
        LatticePlot,
        MerkleTreeView,
        ProgressMap,
        QuizMoment,
        SchemeCard,
        SizeBars,
        TicketBook,
        ToyBadge,
        ToyDialPanel,
        ZCloudPlot,
        SCHEME_CATALOG
    } from '#lib/components/index.js';
    import ModeChrome from '#lib/components/ModeChrome.svelte';
    import { LAB_TUTORIAL_CARDS } from '#lib/tutorialContent.js';

    const sections = [
        { id: 'hash-ladder', title: 'Hash ladder' },
        { id: 'merkle-tree', title: 'Merkle tree' },
        { id: 'ticket-book', title: 'Ticket book' },
        { id: 'lattice-plot', title: 'Lattice plot' },
        { id: 'z-cloud', title: 'z-cloud' },
        { id: 'size-bars', title: 'Size bars' },
        { id: 'scheme-cards', title: 'Scheme cards' },
        { id: 'attacker-panel', title: 'Attackers' },
        { id: 'toy-dials', title: 'Toy dials' },
        { id: 'progress-map', title: 'Progress map' },
        { id: 'quiz-moment', title: 'Quiz' }
    ];
</script>

<div class="lab" data-testid="lab-page">
    <header class="hero">
        <div class="title-row">
            <ToyBadge />
            <h1>Q-Day lab</h1>
            <ModeChrome gameTitle="Q-Day Lab" tutorialCards={LAB_TUTORIAL_CARDS} testid="lab-mode-chrome" />
        </div>
        <p class="lede">
            Live teaching visuals wired to the toy core. Everything here is labeled TOY — not secure cryptography.
        </p>
        <a class="home-link" href="/" data-testid="lab-home-link">← Home</a>
    </header>

    <nav class="nav" aria-label="Lab sections">
        {#each sections as section}
            <a href={`#${section.id}`} data-testid={`lab-nav-${section.id}`}>{section.title}</a>
        {/each}
    </nav>

    <main class="sections">
        <section id="hash-ladder">
            <Panel>
                <p class="caption">One-time hash chains: reveal rungs by signing; attackers only climb up.</p>
                <HashLadder />
            </Panel>
        </section>

        <section id="merkle-tree">
            <Panel>
                <p class="caption">Click a leaf to sign and highlight its authentication path to the root.</p>
                <MerkleTreeView />
            </Panel>
        </section>

        <section id="ticket-book">
            <Panel>
                <p class="caption">SHRINCS tickets: compare naive vs careful restore after state loss.</p>
                <TicketBook />
            </Panel>
        </section>

        <section id="lattice-plot">
            <Panel>
                <p class="caption">Falcon toy: good basis vs public basis and short signature vectors.</p>
                <LatticePlot />
            </Panel>
        </section>

        <section id="z-cloud">
            <Panel>
                <p class="caption">ML-DSA responses: toggle rejection and watch the averaging estimate.</p>
                <ZCloudPlot />
            </Panel>
        </section>

        <section id="size-bars">
            <Panel>
                <p class="caption">Compare signature and public-key sizes in toy units or real bytes.</p>
                <SizeBars />
            </Panel>
        </section>

        <section id="scheme-cards">
            <Panel>
                <p class="caption">One-page summaries with strengths, risks, and what we simplified.</p>
                <div class="cards">
                    {#each SCHEME_CATALOG as entry}
                        <SchemeCard schemeId={entry.schemeId} />
                    {/each}
                </div>
            </Panel>
        </section>

        <section id="attacker-panel">
            <Panel>
                <p class="caption">Step deterministic attackers and read forged vs blocked outcomes.</p>
                <AttackerPanel />
            </Panel>
        </section>

        <section id="toy-dials">
            <Panel>
                <p class="caption">Twist toy parameters and watch estimated attack costs change.</p>
                <ToyDialPanel />
            </Panel>
        </section>

        <section id="progress-map">
            <Panel>
                <p class="caption">Campaign map preview with fake stars (progress saving comes later).</p>
                <ProgressMap />
            </Panel>
        </section>

        <section id="quiz-moment">
            <Panel>
                <p class="caption">A one-question check: forge, don’t “decrypt”.</p>
                <QuizMoment />
            </Panel>
        </section>
    </main>
</div>

<style>
    .lab {
        min-height: 100vh;
        padding: 1rem 1rem 3rem;
        max-width: 960px;
        margin: 0 auto;
    }
    .hero {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        margin-bottom: 1rem;
    }
    .title-row {
        display: flex;
        align-items: center;
        gap: 0.65rem;
    }
    h1 {
        margin: 0;
        font-size: 1.75rem;
        color: #ecfeff;
    }
    .lede {
        margin: 0;
        color: #94a3b8;
        max-width: 40rem;
    }
    .home-link {
        color: var(--game-accent-300);
        font-weight: 600;
        width: fit-content;
        min-height: 44px;
        display: inline-flex;
        align-items: center;
    }
    .home-link:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .nav {
        position: sticky;
        top: 0;
        z-index: 10;
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
        padding: 0.65rem 0;
        margin-bottom: 1rem;
        background: color-mix(in srgb, #0f172a 92%, transparent);
        backdrop-filter: blur(6px);
        border-bottom: 1px solid #334155;
    }
    .nav a {
        min-height: 36px;
        padding: 0.35rem 0.6rem;
        border-radius: 999px;
        border: 1px solid #334155;
        color: #cbd5e1;
        font-size: 0.8rem;
        font-weight: 600;
        text-decoration: none;
        display: inline-flex;
        align-items: center;
        touch-action: manipulation;
    }
    .nav a:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .sections {
        display: flex;
        flex-direction: column;
        gap: 1.25rem;
    }
    .caption {
        margin: 0 0 0.85rem;
        color: #94a3b8;
        font-size: 0.9rem;
    }
    .cards {
        display: grid;
        gap: 1rem;
    }
    @media (min-width: 720px) {
        .cards {
            grid-template-columns: 1fr 1fr;
        }
    }
</style>
