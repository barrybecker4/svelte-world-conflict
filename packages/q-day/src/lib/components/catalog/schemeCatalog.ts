import {
    falconScheme,
    mlDsaScheme,
    schemeDisplayName,
    schnorrScheme,
    shrincsScheme,
    slhDsaScheme,
    type SchemeId,
    type ToySignatureScheme
} from '#lib/core/index.js';

export interface SchemeCardCopy {
    schemeId: SchemeId;
    title: string;
    /** Short alias line under the title (novice orientation). */
    aka: string;
    /** Header tip: acronym expansion + toy warning. */
    tip: string;
    /** One plain-English paragraph for the scheme card. */
    summary: string;
    /** Caption under the diagram. */
    pictureCaption: string;
    /** Three short “how signing works” steps for novices. */
    howItWorks: [string, string, string];
    strengths: [string, string, string];
    risks: [string, string, string];
    /** Player-facing “what we simplified” (prefer over raw core notes). */
    simplified: [string, string];
    scheme: ToySignatureScheme<unknown, unknown, unknown>;
}

const TOY_TIP_TAIL = 'Teaching summary only. Toy parameters are tiny on purpose and are not secure.';

export const SCHEME_CATALOG: SchemeCardCopy[] = [
    {
        schemeId: 'schnorr',
        title: 'Schnorr (today)',
        aka: 'What most wallets use now (ECDSA/Schnorr family)',
        tip: `Schnorr is named for Claus Schnorr (not an acronym). ECDSA = Elliptic Curve Digital Signature Algorithm. ${TOY_TIP_TAIL}`,
        summary:
            'You keep a secret number s and publish a public point g^s. Signing proves you know s without giving it away. Tiny and fast (BIP-340: 64 B sig / 32 B pk) — but once the public key is on-chain, a quantum computer running Shor can recover s and forge spends.',
        pictureCaption: 'Secret s → public point g^s. Verifiers check signatures with the public point only.',
        howItWorks: [
            'Pick a secret number s; publish g raised to s as your public key.',
            'Sign a message using s (plus a fresh random nonce in the real protocol).',
            'Anyone checks the math with the public point — they never need s.'
        ],
        strengths: ['Tiny signatures and keys (64 / 32 B)', 'Fast to verify', 'Already deployed everywhere'],
        risks: [
            'Shor breaks ECDLP once the public key is exposed',
            'One leaked s forges forever',
            'No post-quantum story alone'
        ],
        simplified: [
            'Toy uses a tiny prime field so Shor finishes in one demo step.',
            'Real Schnorr/ECDSA use ~256-bit groups — still quantum-broken in principle.'
        ],
        scheme: schnorrScheme as ToySignatureScheme<unknown, unknown, unknown>
    },
    {
        schemeId: 'slh-dsa',
        title: schemeDisplayName('slh-dsa'),
        aka: 'Same scheme. SPHINCS+ is the earlier name; standards say SLH-DSA (FIPS 205, set SLH-DSA-128s).',
        tip: `SLH-DSA = Stateless Hash-Based Digital Signature Algorithm, NIST’s name for SPHINCS+. FIPS 205 bytes are not a drop-in match for pre-standard SPHINCS+ code. ${TOY_TIP_TAIL}`,
        summary:
            'Think of a hash ladder: you start from a secret and hash upward one rung at a time. Signing a message reveals some rungs (never the secret at the bottom). A Merkle tree of many ladders gives you lots of one-time keys under one public root — that is the SLH-DSA idea. No lattices, no discrete logs: only hashes. SLH-DSA-128s costs 7,856 B signatures with a 32 B public key (FIPS 205) — about 123× a Schnorr signature.',
        pictureCaption:
            'Each leaf is a one-time hash ladder. The Merkle tree folds them into one public root you can verify against.',
        howItWorks: [
            'Turn the message into digits; for each digit, reveal the matching rung on a hash ladder (WOTS).',
            'Attach a Merkle authentication path that proves which leaf (ladder) you used.',
            'The verifier re-hashes up the path; if it reaches your public root, the signature checks.'
        ],
        strengths: [
            'Needs only a hash function — a conservative security story',
            'Stateless: nothing to remember between signatures',
            'No Shor-style discrete-log break like today’s Schnorr'
        ],
        risks: [
            'SLH-DSA-128s signatures are huge vs Schnorr (7,856 B)',
            'Signing is relatively slow',
            'Each ladder is one-time — reuse lets an attacker forge'
        ],
        simplified: [
            'Toy: a small Merkle tree of WOTS hash ladders (FORS omitted for teaching).',
            'Real SLH-DSA uses a huge hypertree (~2^64 leaves) so picking the same leaf twice practically never happens.'
        ],
        scheme: slhDsaScheme as ToySignatureScheme<unknown, unknown, unknown>
    },
    {
        schemeId: 'shrincs',
        title: 'SHRINCS',
        aka: 'Stateful hash signatures with a safety fallback (draft BIP)',
        tip: `SHRINCS = Shrunken SPHINCS — stateful hash signatures with a large stateless fallback. ${TOY_TIP_TAIL}`,
        summary:
            'Like a ticket book of one-time hash keys: each signature uses the next ticket. Draft sizes: stateful 548–4,619 B signatures, 48 B public key; if state is lost or restored badly, a ~5,777 B stateless fallback still works (figures may change).',
        pictureCaption: 'Ticket book for everyday signs; large fallback path if tickets cannot be trusted.',
        howItWorks: [
            'Keep a counter of which ticket (one-time key) comes next.',
            'Sign with that ticket and advance the counter — never reuse a used ticket.',
            'If state looks untrusted, switch to the large stateless fallback instead of risking reuse.'
        ],
        strengths: [
            'Stateful sigs can undercut Falcon-512’s 666 B',
            'Hash-based security story',
            'Fallback if state is lost'
        ],
        risks: [
            'Must track ticket state correctly',
            'Naive restore can enable reuse forgeries',
            'Fallback signatures are ~5,777 B (draft)'
        ],
        simplified: [
            'Toy ticket book + explicit naive vs careful restore paths.',
            'Real draft BIP figures may still change; cite the current SHRINCS.md table.'
        ],
        scheme: shrincsScheme as ToySignatureScheme<unknown, unknown, unknown>
    },
    {
        schemeId: 'ml-dsa',
        title: schemeDisplayName('ml-dsa'),
        aka: 'Same scheme. Dilithium is the earlier name; standards say ML-DSA (FIPS 204, set ML-DSA-44).',
        tip: `ML-DSA = Module-Lattice-Based Digital Signature Algorithm, NIST’s name for Dilithium (CRYSTALS-Dilithium). FIPS 204 bytes are not a drop-in match for pre-standard Dilithium code. ${TOY_TIP_TAIL}`,
        summary:
            'Signing hides a secret lattice vector behind noisy responses. Rejection sampling throws away responses that would leak the secret. ML-DSA-44 (FIPS 204, NIST Category 2): 2,420 B signature / 1,312 B public key — solid all-rounder with no ticket state.',
        pictureCaption: 'Secret vector + noise → response. Rejection drops leaky samples before they go out.',
        howItWorks: [
            'Sample a response that looks random but depends on your secret lattice vector.',
            'If the response would leak the secret, reject and try again (rejection sampling).',
            'Verifier checks a lattice equation using your public key — without learning the secret.'
        ],
        strengths: ['NIST standard (FIPS 204)', 'No state to lose between signatures', 'Rejection hides the secret'],
        risks: [
            'ML-DSA-44 is larger than Schnorr',
            'Turning rejection off leaks via averaging (shown in the toy)',
            'Toy lives in 2D on purpose'
        ],
        simplified: [
            'Toy lattice is 2D so averaging and rejection are visible on a plot.',
            'Real ML-DSA uses high dimension and careful sampling — not this classroom sketch.'
        ],
        scheme: mlDsaScheme as ToySignatureScheme<unknown, unknown, unknown>
    },
    {
        schemeId: 'falcon',
        title: schemeDisplayName('falcon'),
        aka: 'Same scheme. Falcon is the name people use; FN-DSA is the forthcoming FIPS 206 name (set Falcon-512, not published yet).',
        tip: `FN-DSA = FFT-over-NTRU-Lattice-Based Digital Signature Algorithm, NIST’s name for Falcon. FIPS 206 is not published yet, so final sizes may still change. ${TOY_TIP_TAIL}`,
        summary:
            'Uses a good lattice basis to produce short lattice signatures. Falcon-512 (padded): 666 B signature / 897 B public key — smallest of the NIST lattice options here, though SHRINCS stateful sigs can be smaller. FN-DSA / FIPS 206 is still unpublished; final sizes may change.',
        pictureCaption: 'Short vectors from a good secret basis; a weak public basis is forgeable.',
        howItWorks: [
            'Keep a secret “good” basis that can find short lattice vectors.',
            'Sign by producing a short vector tied to the message.',
            'Verifier checks shortness and the lattice relation with the public key.'
        ],
        strengths: [
            'Smallest NIST lattice signatures here (Falcon-512)',
            'Fast verify story',
            'Good basis keeps norms small'
        ],
        risks: [
            'Complex to implement safely',
            'FIPS 206 / FN-DSA still unpublished',
            'Public/weak basis fails in the toy'
        ],
        simplified: [
            'Toy exposes basis quality so you can see short vs forgeable vectors.',
            'Real Falcon needs careful floating-point / sampling engineering.'
        ],
        scheme: falconScheme as ToySignatureScheme<unknown, unknown, unknown>
    }
];
