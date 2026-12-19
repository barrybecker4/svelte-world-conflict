<script lang="ts">
    import { CollapsibleSidePanel, Panel } from 'shared-ui';
    import {
        AttackerPanel,
        HashLadder,
        HypertreeView,
        LatticePlot,
        MerkleTreeView,
        ProgressMap,
        QuizMoment,
        ScenarioCards,
        SchemeCard,
        SchnorrDemo,
        SizeBars,
        TicketBook,
        ToyBadge,
        ToyDialPanel,
        ZCloudPlot,
        SCHEME_CATALOG
    } from '#lib/components/index.js';
    import ModeChrome from '#lib/components/ModeChrome.svelte';
    import { DEFAULT_TOY_DIAL, type ToyDial } from '#lib/core/index.js';
    import { BITCOIN_QUIZZES, LEVEL_QUIZZES, type QuizQuestion } from '#lib/campaign/quizzes.js';
    import { LAB_TUTORIAL_CARDS } from '#lib/tutorialContent.js';

    type LabCategory = 'all' | 'baseline' | 'hash' | 'lattice' | 'attack' | 'compare' | 'quiz';

    const categories: Array<{ id: LabCategory; label: string }> = [
        { id: 'all', label: 'All' },
        { id: 'baseline', label: 'Baseline' },
        { id: 'hash', label: 'Hash family' },
        { id: 'lattice', label: 'Lattice family' },
        { id: 'attack', label: 'Attack lab' },
        { id: 'compare', label: 'Compare & fit' },
        { id: 'quiz', label: 'Quiz & campaign' }
    ];

    const sections: Array<{ id: string; title: string; category: Exclude<LabCategory, 'all'> }> = [
        { id: 'schnorr-demo', title: 'Schnorr baseline', category: 'baseline' },
        { id: 'hash-ladder', title: 'Hash ladder', category: 'hash' },
        { id: 'merkle-tree', title: 'Merkle tree', category: 'hash' },
        { id: 'hypertree', title: 'SLH-DSA (SPHINCS+) hypertree', category: 'hash' },
        { id: 'ticket-book', title: 'Ticket book', category: 'hash' },
        { id: 'lattice-plot', title: 'Lattice plot', category: 'lattice' },
        { id: 'z-cloud', title: 'z-cloud', category: 'lattice' },
        { id: 'toy-dials', title: 'Toy dials', category: 'attack' },
        { id: 'attacker-panel', title: 'Attackers', category: 'attack' },
        { id: 'size-bars', title: 'Size bars', category: 'compare' },
        { id: 'scheme-cards', title: 'Scheme cards', category: 'compare' },
        { id: 'scenarios', title: 'Wallet scenarios', category: 'compare' },
        { id: 'quiz-moment', title: 'Quiz deck', category: 'quiz' },
        { id: 'progress-map', title: 'Campaign map', category: 'quiz' }
    ];

    let activeCategory = $state<LabCategory>('all');
    let sidePanelOpen = $state(false);

    // Shared live dials wired into both ToyDialPanel and AttackerPanel.
    let labDial = $state<ToyDial>({
        ...DEFAULT_TOY_DIAL,
        lattice: { ...DEFAULT_TOY_DIAL.lattice }
    });

    const labQuizDeck: Array<{ topic: string; question: QuizQuestion }> = [
        {
            topic: 'Signatures vs encryption',
            question: {
                prompt: 'What does an attacker try to create against a signature scheme?',
                choices: [
                    { id: 'a', label: 'A decryption of the message', correct: false },
                    { id: 'b', label: 'A forgery that verifies without the secret', correct: true },
                    { id: 'c', label: 'A faster hash function', correct: false }
                ],
                explanation: 'Signatures prove approval. Attackers forge; they do not “decrypt” the message.'
            }
        },
        { topic: 'Schnorr & Shor', question: LEVEL_QUIZZES[0] },
        ...BITCOIN_QUIZZES.map(question => ({ topic: 'Bitcoin migration', question })),
        { topic: 'Hash ladders (WOTS)', question: LEVEL_QUIZZES[1] },
        { topic: 'Merkle trees', question: LEVEL_QUIZZES[2] },
        { topic: 'SLH-DSA (SPHINCS+) statelessness', question: LEVEL_QUIZZES[3] },
        { topic: 'SHRINCS backup state', question: LEVEL_QUIZZES[4] },
        { topic: 'ML-DSA (Dilithium) rejection sampling', question: LEVEL_QUIZZES[5] },
        { topic: 'Falcon (FN-DSA) good vs weak basis', question: LEVEL_QUIZZES[6] },
        { topic: 'Choosing a wallet fit', question: LEVEL_QUIZZES[7] }
    ];

    let quizIndex = $state(0);
    let solvedQuizzes = $state<number[]>([]);
    const deckComplete = $derived(solvedQuizzes.length === labQuizDeck.length);

    const visibleSections = $derived(
        activeCategory === 'all' ? sections : sections.filter(section => section.category === activeCategory)
    );

    function show(category: Exclude<LabCategory, 'all'>): boolean {
        return activeCategory === 'all' || activeCategory === category;
    }

    function markQuizSolved() {
        if (!solvedQuizzes.includes(quizIndex)) {
            solvedQuizzes = [...solvedQuizzes, quizIndex];
        }
        for (let step = 1; step < labQuizDeck.length; step++) {
            const next = (quizIndex + step) % labQuizDeck.length;
            if (!solvedQuizzes.includes(next)) {
                quizIndex = next;
                break;
            }
        }
    }

    function resetQuizDeck() {
        solvedQuizzes = [];
        quizIndex = 0;
    }
</script>

<div class="lab" data-testid="lab-page">
    <CollapsibleSidePanel bind:open={sidePanelOpen} mainClass="qday-lab-main">
        {#snippet panel()}
            <nav class="lab-nav" data-testid="lab-nav" aria-label="Lab">
                <div class="title-row">
                    <h1>Q-Day lab</h1>
                    <ToyBadge />
                </div>
                <p class="mode-label">Free-play teaching sandbox</p>
                <p class="nav-blurb">
                    Explore every scheme, twist parameters, run live attackers, and compare real-world sizes. Parameters
                    are tiny and breakable on purpose — this is not secure cryptography.
                </p>
                <div class="hero-links">
                    <a class="home-link" href="/" data-testid="lab-home-link">← Home</a>
                    <a class="mode-link" href="/campaign">Solo Campaign →</a>
                    <a class="mode-link" href="/practice">Practice Co-op →</a>
                </div>

                <div class="icon-buttons">
                    <ModeChrome gameTitle="Q-Day Lab" tutorialCards={LAB_TUTORIAL_CARDS} testid="lab-mode-chrome" />
                </div>

                <div class="categories" role="tablist" aria-label="Filter lab by topic">
                    {#each categories as cat (cat.id)}
                        <button
                            type="button"
                            role="tab"
                            class="cat-btn"
                            class:active={activeCategory === cat.id}
                            aria-selected={activeCategory === cat.id}
                            data-testid={`lab-cat-${cat.id}`}
                            onclick={() => (activeCategory = cat.id)}
                        >
                            {cat.label}
                        </button>
                    {/each}
                </div>
                <div class="nav" aria-label="Lab sections">
                    {#each visibleSections as section (section.id)}
                        <a
                            href={`#${section.id}`}
                            data-testid={`lab-nav-${section.id}`}
                            onclick={() => (sidePanelOpen = false)}
                        >
                            {section.title}
                        </a>
                    {/each}
                </div>
            </nav>
        {/snippet}
        {#snippet main()}
            <main class="sections">
                <div class="main-toy-label"><ToyBadge /></div>
                {#if show('baseline')}
                    <section id="schnorr-demo">
                        <Panel>
                            <p class="caption">
                                Today’s baseline (Schnorr): sign a message, run toy Shor to recover the secret scalar,
                                and forge a payment.
                            </p>
                            <SchnorrDemo />
                        </Panel>
                    </section>
                {/if}

                {#if show('hash')}
                    <section id="hash-ladder">
                        <Panel>
                            <p class="caption">
                                One-time hash chains: reveal rungs by signing; attackers only climb up.
                            </p>
                            <HashLadder />
                        </Panel>
                    </section>

                    <section id="merkle-tree">
                        <Panel>
                            <p class="caption">
                                Click a leaf to sign and trace its authentication path up to the public root.
                            </p>
                            <MerkleTreeView />
                        </Panel>
                    </section>

                    <section id="hypertree">
                        <Panel>
                            <p class="caption">
                                Stateless SLH-DSA (SPHINCS+) leaf selection: sign messages and watch birthday collisions
                                appear in a tiny toy tree.
                            </p>
                            <HypertreeView />
                        </Panel>
                    </section>

                    <section id="ticket-book">
                        <Panel>
                            <p class="caption">SHRINCS tickets: compare naive vs careful restore after state loss.</p>
                            <TicketBook />
                        </Panel>
                    </section>
                {/if}

                {#if show('lattice')}
                    <section id="lattice-plot">
                        <Panel>
                            <p class="caption">
                                Falcon (FN-DSA) toy: good basis vs public basis and short signature vectors.
                            </p>
                            <LatticePlot />
                        </Panel>
                    </section>

                    <section id="z-cloud">
                        <Panel>
                            <p class="caption">
                                ML-DSA (Dilithium) responses: toggle rejection and watch the averaging estimate.
                            </p>
                            <ZCloudPlot />
                        </Panel>
                    </section>
                {/if}

                {#if show('attack')}
                    <section id="toy-dials">
                        <Panel>
                            <p class="caption">
                                Twist toy parameters — changes flow live into Grover, Brute force, and Lattice attackers
                                below.
                            </p>
                            <ToyDialPanel bind:dial={labDial} />
                        </Panel>
                    </section>

                    <section id="attacker-panel">
                        <Panel>
                            <p class="caption">
                                Step deterministic attackers against a chosen scheme and your current toy dials.
                                Outcomes change with the target scheme; raise Lattice dimension ≥ 3 or Hash bits to 8 to
                                see cost change.
                            </p>
                            <AttackerPanel dial={labDial} schemeId="schnorr" />
                        </Panel>
                    </section>
                {/if}

                {#if show('compare')}
                    <section id="size-bars">
                        <Panel>
                            <p class="caption">
                                Compare signature and public-key sizes in real bytes (linear or log scale) or toy units.
                            </p>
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

                    <section id="scenarios">
                        <Panel>
                            <p class="caption">
                                Apply what you’ve seen: match real wallet workloads to the post-quantum scheme that fits
                                best.
                            </p>
                            <ScenarioCards />
                        </Panel>
                    </section>
                {/if}

                {#if show('quiz')}
                    <section id="quiz-moment">
                        <Panel>
                            <div class="quiz-deck-head">
                                <p class="caption" role="status">
                                    {#if deckComplete}
                                        Deck complete! Reset to try again.
                                    {:else}
                                        Concept check ({quizIndex + 1}/{labQuizDeck.length} · {labQuizDeck[quizIndex]!
                                            .topic})
                                    {/if}
                                </p>
                                <div class="quiz-deck-controls">
                                    <span class="quiz-score" data-testid="lab-quiz-score">
                                        {solvedQuizzes.length}/{labQuizDeck.length} mastered
                                    </span>
                                    <button
                                        type="button"
                                        class="deck-btn"
                                        data-testid="lab-quiz-prev"
                                        disabled={deckComplete || quizIndex <= 0}
                                        onclick={() => (quizIndex -= 1)}
                                    >
                                        ← Prev
                                    </button>
                                    <button
                                        type="button"
                                        class="deck-btn"
                                        data-testid="lab-quiz-next"
                                        disabled={deckComplete || quizIndex >= labQuizDeck.length - 1}
                                        onclick={() => (quizIndex += 1)}
                                    >
                                        Next →
                                    </button>
                                    {#if solvedQuizzes.length > 0}
                                        <button type="button" class="deck-btn" onclick={resetQuizDeck}>Reset</button>
                                    {/if}
                                </div>
                            </div>
                            {#if !deckComplete}
                                {#key `${quizIndex}:${solvedQuizzes.length}`}
                                    <QuizMoment
                                        question={labQuizDeck[quizIndex]!.question}
                                        onanswered={markQuizSolved}
                                    />
                                {/key}
                            {/if}
                        </Panel>
                    </section>

                    <section id="progress-map">
                        <Panel>
                            <p class="caption">
                                Your live Campaign progress (saved in this browser) — jump straight into any unlocked
                                level.
                            </p>
                            <ProgressMap />
                        </Panel>
                    </section>
                {/if}
            </main>
        {/snippet}
    </CollapsibleSidePanel>
</div>

<style>
    .lab {
        height: 100dvh;
        min-height: 100dvh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
    }
    .lab :global(.qday-lab-main) {
        overflow: auto;
        padding: 1rem 1.25rem 1.5rem;
    }
    @media (max-width: 1024px) {
        .lab :global(.qday-lab-main) {
            padding-top: calc(1rem + 44px + 0.5rem + env(safe-area-inset-top, 0px));
        }
    }
    .lab-nav {
        padding: 1rem;
        color: #e5e7eb;
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }
    .title-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        flex-wrap: wrap;
    }
    h1 {
        margin: 0;
        font-size: 1.35rem;
        font-weight: 700;
        background: linear-gradient(135deg, var(--game-accent-200, #5eead4), var(--game-accent-500, #14b8a6));
        background-clip: text;
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
    }
    .mode-label {
        margin: 0;
        font-size: 0.8rem;
        color: #94a3b8;
    }
    .nav-blurb {
        margin: 0;
        font-size: 0.84rem;
        color: #94a3b8;
        line-height: 1.45;
    }
    .icon-buttons {
        display: flex;
        gap: 0.5rem;
        padding-top: 0.75rem;
        border-top: 1px solid #374151;
        margin-top: 0.25rem;
        flex-wrap: wrap;
    }
    .hero-links {
        display: flex;
        align-items: center;
        gap: 1rem;
        flex-wrap: wrap;
    }
    .home-link,
    .mode-link {
        color: var(--game-accent-300);
        font-weight: 600;
        font-size: 0.9rem;
        width: fit-content;
        min-height: 40px;
        display: inline-flex;
        align-items: center;
        text-decoration: none;
    }
    .mode-link {
        color: #cbd5e1;
    }
    .mode-link:hover,
    .home-link:hover {
        color: var(--game-accent-200);
    }
    .home-link:focus-visible,
    .mode-link:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
        border-radius: 0.25rem;
    }
    .categories {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
    }
    .cat-btn {
        min-height: 34px;
        padding: 0.25rem 0.65rem;
        border-radius: 0.4rem;
        border: 1px solid #334155;
        background: #0b1220;
        color: #94a3b8;
        font-size: 0.78rem;
        font-weight: 700;
        cursor: pointer;
        touch-action: manipulation;
    }
    .cat-btn.active {
        border-color: var(--game-accent-400);
        background: color-mix(in srgb, var(--game-accent-800) 65%, #0f172a);
        color: #ecfeff;
    }
    .cat-btn:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .nav {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
    }
    .nav a {
        min-height: 32px;
        padding: 0.25rem 0.55rem;
        border-radius: 999px;
        border: 1px solid #334155;
        color: #cbd5e1;
        font-size: 0.76rem;
        font-weight: 600;
        text-decoration: none;
        display: inline-flex;
        align-items: center;
        touch-action: manipulation;
    }
    .nav a:hover {
        border-color: var(--game-accent-500);
        color: #ecfeff;
    }
    .nav a:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .main-toy-label {
        display: none;
    }
    @media (max-width: 1024px) {
        .main-toy-label {
            display: flex;
        }
    }
    .sections {
        display: flex;
        flex-direction: column;
        gap: 1.25rem;
        max-width: 960px;
    }
    .sections section {
        scroll-margin-top: 1rem;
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
    .quiz-deck-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.5rem;
        flex-wrap: wrap;
        margin-bottom: 0.75rem;
    }
    .quiz-deck-head .caption {
        margin: 0;
    }
    .quiz-deck-controls {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        flex-wrap: wrap;
    }
    .quiz-score {
        font-size: 0.78rem;
        font-weight: 700;
        color: var(--game-accent-300);
        font-variant-numeric: tabular-nums;
    }
    .deck-btn {
        min-height: 34px;
        padding: 0.2rem 0.55rem;
        border-radius: 0.35rem;
        border: 1px solid #475569;
        background: #0f172a;
        color: #cbd5e1;
        font-size: 0.76rem;
        font-weight: 600;
        cursor: pointer;
    }
    .deck-btn:disabled {
        opacity: 0.4;
        cursor: not-allowed;
    }
    .deck-btn:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
</style>
