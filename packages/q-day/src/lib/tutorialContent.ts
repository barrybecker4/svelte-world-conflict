import type { TutorialCard } from 'shared-ui';
import { schemeDisplayName } from './core/displayNames.js';
import { SHRINCS_SIZE_NOTE } from './core/sizes/realSizes.js';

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
            '<strong>Campaign</strong> — eight short solo levels. <strong>Lab</strong> — free-play dials. <strong>Practice</strong> — solo offline Migrate Before Q-Day. <strong>Lobby co-op</strong> — the same mode with teammates (or AI) in a waiting room.'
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
            'You and your teammates protect a shared portfolio of wallets. Every wallet still on <strong>Schnorr</strong> (today’s signatures) is vulnerable once quantum level reaches Q-Day.',
            '<strong>Win</strong> by saving at least half the starting value. Moving all five wallets ends the run early, but you cannot recover lost value. Wins earn points for fit, speed and bytes.',
            'On <strong>Hard</strong>, one wallet starts losing value as soon as you advance. Can you save it now and still afford your preferred scheme for the next wallet?',
            'The four migration options are <strong>TOY</strong> choices, not active Bitcoin signature rules. A NIST standard does not change Bitcoin.'
        ]
    },
    {
        title: 'The quantum threat',
        icon: '⚛️',
        content: [
            'With a sufficiently powerful quantum computer, <strong>Shor’s algorithm</strong> could turn a visible public key into the ability to forge a spend. P2PK and Taproot (P2TR) publish a public key as soon as you receive payment.',
            'A fresh P2WPKH address shows only a hash. Receive twice and the key can still be hidden. Broadcast one spend and both payments share a visible key. Confirmation ends the race for the first, not the exposure of the second.',
            `Schnorr (BIP-340) is tiny: <strong>64 B</strong> signature / <strong>32 B</strong> public key. ${schemeDisplayName('slh-dsa')} signatures (set SLH-DSA-128s) are about <strong>123×</strong> larger — that size-vs-security trade-off is the core lesson.`,
            'Per-wallet “Exposed at Q≥n” badges are a <strong>toy model</strong> of when quantum pressure starts draining unmigrated value — not a calendar date.',
            'Draft BIP 360 proposes <strong>P2MR</strong> (Pay-to-Merkle-Root). Removing the key path can limit long exposure, but a spend can still reveal a classical key. P2MR does <strong>not</strong> add a post-quantum signature.'
        ]
    },
    {
        title: 'Who gets left behind?',
        icon: '⚖️',
        content: [
            'Adding a new way to pay and restricting old spends are separate decisions. <strong>Draft BIP 361</strong> proposes first restricting new vulnerable payments, then requiring extra proof for old spends. No deadline has been adopted.',
            'What about an owner with only the old key? A stricter rule could block a forgery but also lock out that owner. The <strong>Hourglass</strong> proposal would slow some old P2PK withdrawals without deciding who owns the coins.'
        ]
    },
    {
        title: 'Progress meters',
        icon: '📊',
        content: [
            '<strong>Difficulty</strong> — Easy has no migration cap; Standard and Hard allow one migration per epoch (Hard has leaner bytes and an earlier Q-Day). Leftover block bytes can carry over on Standard/Hard.',
            '<strong>Epoch</strong> — one planning round. When everyone is Ready, the epoch advances and events resolve.',
            '<strong>Migrations left</strong> — remaining wallet moves this epoch (Standard/Hard).',
            '<strong>Quantum</strong> — how close the toy adversary is to Q-Day. The bar fills as quantum level rises; hitting the threshold is catastrophic for unmigrated wallets.',
            '<strong>Warning signs</strong> — as the clock advances, illustrative scenarios appear (research milestones, infrastructure panic, on-chain footprints, protocol alarms). They teach what to watch for in the real world and do not change your portfolio math. Each card is labeled <strong>Illustrative scenario</strong>; reopen past signs from the filmstrip under the quantum meter.',
            '<strong>Block bytes</strong> — TOY migration budget, not Bitcoin transaction weight or a fee estimate. SHRINCS uses a midpoint between its smallest stateful signature and the stateless path.',
            '<strong>Migrated</strong> — portfolio value already moved to a post-quantum scheme versus total value.'
        ]
    },
    {
        title: 'Wallets',
        icon: '💼',
        content: [
            'Each card is a wallet with an <strong>archetype</strong> (cold vault, hardware wallet, exchange hot, lightning-style, multisig treasury) and a <strong>value</strong>.',
            'Archetypes prefer different schemes (size, state risk, implementation complexity). Select a wallet, then pick a scheme that fits.',
            'Choosing a scheme only <strong>plans</strong> a migration (shown as “Planned … — not yet migrated”). Plans reserve a migration slot and do <strong>not</strong> apply until someone clicks Migrate. They also do not resolve automatically when everyone marks Ready.',
            'Once migrated, the card shows the new scheme and a Migrated badge — that value is safer from the quantum clock in this toy.'
        ]
    },
    {
        title: 'Roles & planning',
        icon: '👥',
        content: [
            'Each seat has a real role ability: Hardware Lead (cheaper cold/hardware migrations), Node Operator (once/epoch byte boost), Security Researcher (only role that can Research), Wallet Owner (once/epoch Shor shield). In a 3-seat room the fourth role (Wallet Owner) appears when a fourth seat is open.',
            'Anyone can still plan schemes and <strong>Migrate</strong>. Plans reserve a slot and do not apply until Migrate. Claim a wallet for the epoch to avoid collisions, and send preset pings to coordinate. Mark <strong>Ready for next epoch</strong> when finished.',
            'Practice is solo. In co-op, AI teammates can fill empty seats. They leave slots reserved by human plans alone. Use <strong>Clear plan</strong> to free your slot without spending bytes.'
        ]
    },
    {
        title: 'Schemes & health',
        icon: '🔏',
        content: [
            '<strong>Schnorr</strong> — today’s 64 B / 32 B baseline (BIP-340); Shor-broken once the public key is exposed. Migrate away.',
            `<strong>${schemeDisplayName('slh-dsa')}</strong> — FIPS 205, set SLH-DSA-128s. Hash-based, conservative, 7,856 B signatures (good for cold vaults). SPHINCS+ is the earlier name.`,
            `<strong>SHRINCS</strong> — ${SHRINCS_SIZE_NOTE} If the counter is uncertain after a restore, use the stateless path.`,
            `<strong>${schemeDisplayName('ml-dsa')}</strong> — FIPS 204, set ML-DSA-44. Lattice standard path; 2,420 / 1,312 B; solid all-rounder. Dilithium is the earlier name.`,
            `<strong>${schemeDisplayName('falcon')}</strong> — FIPS 206 still unpublished, set Falcon-512. 666 / 897 B; smallest NIST lattice option here. Falcon is the common name.`,
            'The number under each scheme is <strong>scheme health</strong> (0–100). Only the Security Researcher spends the shared pool to raise health.'
        ]
    },
    {
        title: 'Actions each epoch',
        icon: '⚡',
        content: [
            '<strong>Migrate</strong> — spend block bytes to carry out the planned scheme on the selected wallet. Check the fit breakdown after you migrate.',
            '<strong>Claim / Ping</strong> — lock a wallet for yourself this epoch, or send a preset ping (focus, propose scheme, need research, need boost).',
            '<strong>Role ability</strong> — Research (researcher), Relay boost (node), or Shield (wallet owner) depending on your seat.',
            '<strong>Ready</strong> — lock in for this epoch (does not migrate planned wallets). When all humans are ready, AI acts and the epoch advances (events, quantum pressure, byte refill). Full migration ends the run without burning remaining epochs.'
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
            `Eight solo levels walk from <strong>Schnorr’s quantum problem</strong> through hash ladders, Merkle trees, SHRINCS tickets, ${schemeDisplayName('ml-dsa')} rejection, ${schemeDisplayName('falcon')} lattices, and choosing a fit.`,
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
            'The Lab is a free-play sandbox wired to the toy core. There is no timer and no score — explore every scheme, turn dials, run attackers, and test concept quizzes at your own pace.',
            'Every widget is labeled <strong>TOY</strong>. Real-size callouts appear next to toy figures when useful. No real keys are ever handled.'
        ]
    },
    {
        title: 'Baseline & hash family',
        icon: '🔗',
        content: [
            '<strong>Schnorr baseline</strong> — sign a message, run toy Shor to recover the secret scalar, and forge a payment.',
            '<strong>Hash ladder</strong> &amp; <strong>Merkle tree</strong> — one-time WOTS chains folded under a single public root.',
            `<strong>${schemeDisplayName('slh-dsa')} hypertree</strong> &amp; <strong>Ticket book</strong> — stateless leaf collisions vs SHRINCS stateful restore discipline.`
        ]
    },
    {
        title: 'Lattice family',
        icon: '📐',
        content: [
            `<strong>Lattice plot</strong> — ${schemeDisplayName('falcon')}-style good basis vs public basis and short signature vectors.`,
            `<strong>z-cloud</strong> — ${schemeDisplayName('ml-dsa')}-style responses; rejection sampling hides the secret (turn it off to see leakage).`
        ]
    },
    {
        title: 'Attack lab & compare',
        icon: '⚔️',
        content: [
            '<strong>Toy dials</strong> wire directly into the <strong>Attackers</strong> panel — raise lattice dimension or hash bits and run Grover, Brute force, or Lattice reduction to see costs and outcomes change live.',
            '<strong>Size bars</strong> (linear or log scale), <strong>scheme cards</strong>, and <strong>wallet scenarios</strong> compare real byte sizes and trade-offs across all five schemes.'
        ]
    },
    {
        title: 'Finding your way',
        icon: '🧭',
        content: [
            'Filter by topic tabs at the top or jump directly to any widget. Use the <strong>Quiz deck</strong> to test yourself across all concepts without campaign gating.',
            'When you are ready for a clock and teammates, try <strong>Practice</strong> or the lobby’s Migrate Before Q-Day co-op.'
        ]
    }
];
