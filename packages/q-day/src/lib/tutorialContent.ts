import type { TutorialCard } from 'shared-ui';

/** Short overview for home + lobby How to Play. */
export const HOME_OVERVIEW_CARDS: TutorialCard[] = [
    {
        title: 'What this is',
        icon: '🔐',
        content: [
            '<strong>Q-Day</strong> teaches how post-quantum <strong>signatures</strong> work — not encryption. A signature proves you approved a message so nobody else can spend coins they do not own.'
        ]
    },
    {
        title: 'Toy, always honest',
        icon: '🧪',
        content: [
            'Everything here is a <strong>TOY</strong>: tiny parameters, breakable on purpose. Screens show real sizes next to the toy ones when it helps.',
            'Never treat these demos as secure cryptography. No real keys or secrets are used.'
        ]
    },
    {
        title: 'Choose a mode',
        icon: '✋',
        content: [
            'From Home, open <strong>Configure new game</strong> to pick a mode.',
            '<strong>Campaign</strong> — eight short solo levels. <strong>Lab</strong> — free-play dials. <strong>Practice</strong> or <strong>Lobby co-op</strong> — Migrate Before Q-Day offline with AI, or with teammates in a waiting room.'
        ]
    }
];

/** @deprecated Use HOME_OVERVIEW_CARDS. Kept for any leftover imports. */
export const TUTORIAL_CARDS = HOME_OVERVIEW_CARDS;

/** Detailed Migrate Before Q-Day tutorial (practice + multiplayer). */
export const MIGRATE_TUTORIAL_CARDS: TutorialCard[] = [
    {
        title: 'Your mission',
        icon: '🚀',
        content: [
            'You and your teammates protect a shared portfolio of wallets. Every wallet still on <strong>schnorr</strong> (today’s signatures) is vulnerable once quantum level reaches Q-Day.',
            '<strong>Win</strong> by migrating enough value to post-quantum schemes before time or quantum pressure ends the run. Migrating every wallet (100%) finishes the run early. A win shows a graded score (fit / speed / bytes). <strong>Lose</strong> if unmigrated value decays too far or epochs run out with the portfolio exposed.',
            'Pick <strong>Easy / Standard / Hard</strong> on the Practice board or when creating Lobby co-op. Standard and Hard limit how many wallets you can migrate each epoch — a random first-epoch dump will not clear the board.',
            'Everything is TOY — sizes and “health” teach tradeoffs, not real security advice.'
        ]
    },
    {
        title: 'Progress meters',
        icon: '📊',
        content: [
            '<strong>Difficulty</strong> — Easy has no migration cap; Standard allows two migrations per epoch; Hard allows one. Leftover block bytes can carry over on Standard/Hard.',
            '<strong>Epoch</strong> — one planning round. When everyone is Ready, the epoch advances and events resolve.',
            '<strong>Migrations left</strong> — remaining wallet moves this epoch (Standard/Hard).',
            '<strong>Quantum</strong> — how close the toy adversary is to Q-Day. The bar fills as quantum level rises; hitting the threshold is catastrophic for unmigrated wallets.',
            '<strong>Block bytes</strong> — migration budget this epoch. Larger schemes cost more bytes; spend carefully.',
            '<strong>Migrated</strong> — portfolio value already moved to a post-quantum scheme versus total value.'
        ]
    },
    {
        title: 'Wallets',
        icon: '💼',
        content: [
            'Each card is a wallet with an <strong>archetype</strong> (cold vault, hardware wallet, exchange hot, lightning-style, multisig treasury) and a <strong>value</strong>.',
            'Archetypes prefer different schemes (size, state risk, implementation complexity). Select a wallet, then pick a scheme that fits.',
            'Once migrated, the card shows the new scheme and a Migrated badge — that value is safer from the quantum clock in this toy.'
        ]
    },
    {
        title: 'Roles & planning',
        icon: '👥',
        content: [
            'Each seat has a role (Hardware Lead, Node Operator, Security Researcher, Wallet Owner). Roles flavor the story; everyone can still choose schemes and migrate.',
            'During planning you select wallets, choose schemes, migrate, and optionally Research. Mark <strong>Ready for next epoch</strong> when finished.',
            'Empty seats (or Practice) are filled by AI teammates who act when you ready up.'
        ]
    },
    {
        title: 'Schemes & health',
        icon: '🔏',
        content: [
            '<strong>schnorr</strong> — today’s tiny signatures; quantum-broken in the toy. Migrate away.',
            '<strong>slh-dsa</strong> — hash-based, conservative, large signatures (good for cold vaults).',
            '<strong>shrincs</strong> — smaller stateful hash signatures; track ticket state carefully.',
            '<strong>ml-dsa</strong> — lattice standard path; solid all-rounder for hot wallets / treasury.',
            '<strong>falcon</strong> — compact lattice signatures; faster/smaller but harder to implement.',
            'The number under each scheme is <strong>scheme health</strong> (0–100). Research spends from the shared pool to raise health.'
        ]
    },
    {
        title: 'Actions each epoch',
        icon: '⚡',
        content: [
            '<strong>Migrate</strong> — spend block bytes to move the selected wallet to its chosen scheme. Check the fit breakdown after you migrate.',
            '<strong>Research</strong> — spend from the research pool to improve scheme health (helps future migrations and teaches that PQ work is ongoing).',
            '<strong>Ready</strong> — lock your plan. When all humans are ready, AI acts and the epoch advances (events, quantum pressure, byte refill). Full migration ends the run without burning remaining epochs.'
        ]
    },
    {
        title: 'Fit breakdown',
        icon: '📐',
        content: [
            'After a migration you see a TOY fit score: signature size, key size, state risk, implementation risk, and quantum safety.',
            'Higher is a better match for that wallet’s archetype. Schnorr always scores poorly on quantum safety — that is the point of migrating.'
        ]
    },
    {
        title: 'End review',
        icon: '🧾',
        content: [
            'When the run ends you get a <strong>credit ledger</strong>: where fit, speed, and byte efficiency earned or lost points, plus exposure and unmigrated value.',
            'The per-wallet table names the scheme you used, a better archetype match, fit gap, bytes, and a one-line verdict — so you can see exactly what to change next time.'
        ]
    }
];

/** Detailed Solo Campaign tutorial. */
export const CAMPAIGN_TUTORIAL_CARDS: TutorialCard[] = [
    {
        title: 'What the campaign is',
        icon: '🗺️',
        content: [
            'Eight solo levels walk from <strong>Schnorr’s quantum problem</strong> through hash ladders, Merkle trees, SHRINCS tickets, ML-DSA rejection, Falcon lattices, and choosing a fit.',
            'Progress and stars are stored in <strong>this browser only</strong> — no account required. Everything remains TOY.'
        ]
    },
    {
        title: 'Level flow',
        icon: '▶️',
        content: [
            'Each level: <strong>intro</strong> → interactive <strong>task</strong> → optional <strong>attacker</strong> demo → <strong>trade-off</strong> summary → short <strong>quiz</strong>.',
            'Follow the task hint. Some levels auto-complete when you hit the teaching moment; others ask you to mark the task done.'
        ]
    },
    {
        title: 'Stars & unlocks',
        icon: '⭐',
        content: [
            'Finish the task for 1 star. See the attacker round for a 2nd. Quiz correct or a level bonus unlocks a 3rd.',
            'Level N unlocks when you complete level N−1. Revisit any unlocked level anytime.'
        ]
    },
    {
        title: 'Theory & Lab',
        icon: '📚',
        content: [
            'Use <strong>Review theory</strong> on a level for that scheme’s one-page card (picture, sizes, strengths, risks).',
            'The <strong>Lab</strong> is the free-play companion: same visuals without campaign gating — open it from Home or the campaign hub when you want to experiment.'
        ]
    }
];

/** Detailed Lab tutorial. */
export const LAB_TUTORIAL_CARDS: TutorialCard[] = [
    {
        title: 'What the Lab is',
        icon: '🧪',
        content: [
            'The Lab is a catalog of live teaching widgets wired to the toy core. There is no timer and no score — turn dials, click leaves, and watch forgery demos.',
            'Every widget is labeled <strong>TOY</strong>. Real-size callouts appear next to toy sizes when useful. No real keys are ever handled.'
        ]
    },
    {
        title: 'Hash family',
        icon: '🔗',
        content: [
            '<strong>Hash ladder</strong> — one-time WOTS-style chains; reveal rungs by signing.',
            '<strong>Merkle tree</strong> — many one-time leaves under one public root; click a leaf for its auth path.',
            '<strong>Ticket book</strong> — SHRINCS state: compare naive vs careful restore after “losing” tickets.'
        ]
    },
    {
        title: 'Lattice family',
        icon: '📐',
        content: [
            '<strong>Lattice plot</strong> — Falcon-style good basis vs public basis and short vectors.',
            '<strong>z-cloud</strong> — ML-DSA-style responses; rejection sampling hides the secret (turn it off to see leakage).'
        ]
    },
    {
        title: 'Compare & attack',
        icon: '⚔️',
        content: [
            '<strong>Size bars</strong> and <strong>scheme cards</strong> compare signature/key sizes and tradeoffs across Schnorr, SLH-DSA, SHRINCS, ML-DSA, and Falcon.',
            '<strong>Attackers</strong> show toy Shor, Grover, reuse, lattice reduction, and averaging costs against default dials.',
            '<strong>Toy dials</strong> change difficulty (hash bits, tree height, lattice dimension) so you can feel how “security” scales in the toy.'
        ]
    },
    {
        title: 'Finding your way',
        icon: '🧭',
        content: [
            'Use the section links under the Lab title to jump to a widget. Progress map and quiz moments mirror campaign ideas without unlocking gates.',
            'When you are ready for a clock and teammates, try <strong>Practice</strong> or the lobby’s Migrate Before Q-Day co-op.'
        ]
    }
];
