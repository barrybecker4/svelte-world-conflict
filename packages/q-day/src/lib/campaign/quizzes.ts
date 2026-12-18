import { schemeDisplayName } from '../core/displayNames.js';
import type { LevelId } from './levels';

export interface QuizChoice {
    id: string;
    label: string;
    correct: boolean;
}

export interface QuizQuestion {
    prompt: string;
    choices: QuizChoice[];
    explanation: string;
}

/** Also used for the optional post-run question. Sources: packages/q-day/BITCOIN.md. */
export const BITCOIN_QUIZZES: QuizQuestion[] = [
    {
        prompt: 'Two payments arrive at one fresh P2WPKH address. You broadcast a spend of just one. When is the other payment’s public key visible?',
        choices: [
            { id: 'a', label: 'As soon as the second payment arrives', correct: false },
            { id: 'b', label: 'When the spend is broadcast, even before confirmation', correct: true },
            { id: 'c', label: 'Only when both payments are spent', correct: false }
        ],
        explanation:
            'Both payments showed only a hash. The spend reveals their shared public key. Confirmation does not hide it again.'
    },
    {
        prompt: 'Your team moves an old P2PK reward to a fresh Taproot address. What can an observer see right away?',
        choices: [
            { id: 'a', label: 'The new output public key', correct: true },
            { id: 'b', label: 'Only a hash until the owner spends', correct: false },
            { id: 'c', label: 'Every possible spending script', correct: false }
        ],
        explanation:
            'Taproot can hide scripts, but the output key is public from the start. Visible does not mean stolen.'
    },
    {
        prompt: 'A teammate says draft BIP 360 would finish the migration by itself. What would P2MR actually change?',
        choices: [
            { id: 'a', label: 'Automatically move existing coins', correct: false },
            { id: 'b', label: 'Replace Schnorr with ML-DSA', correct: false },
            { id: 'c', label: 'Commit to a script tree without a public key path', correct: true }
        ],
        explanation:
            'P2MR could limit long exposure. A spend can still reveal a classical key. A post-quantum signature would require separate rules.'
    },
    {
        prompt: 'Imagine draft BIP 361’s proposed restrictions are in force. An owner missed migration and has only the old key. What is the risk?',
        choices: [
            { id: 'a', label: 'An old signature always proves who originally owned the coins', correct: false },
            { id: 'b', label: 'The owner might lack the extra proof required to spend', correct: true },
            { id: 'c', label: 'The wallet automatically upgrades itself', correct: false }
        ],
        explanation:
            'Blocking forged spends could also strand legitimate owners. Rescue rules are debated; Bitcoin has no such migration deadline today.'
    }
];

export const LEVEL_QUIZZES: Record<LevelId, QuizQuestion> = {
    0: {
        prompt: 'What can a toy Shor attack recover from a Schnorr public point?',
        choices: [
            { id: 'a', label: 'The message plaintext', correct: false },
            { id: 'b', label: 'The secret scalar', correct: true },
            { id: 'c', label: 'A faster hash function', correct: false }
        ],
        explanation: 'Signatures are not encryption. Shor targets the discrete-log secret.'
    },
    1: {
        prompt: 'After one WOTS signature, which direction can an attacker climb the ladder?',
        choices: [
            { id: 'a', label: 'Only down (toward the secret)', correct: false },
            { id: 'b', label: 'Either direction freely', correct: false },
            { id: 'c', label: 'Only up (toward the public end)', correct: true }
        ],
        explanation: 'Hash steps are one-way. Revealed rungs let an attacker climb up, not recover the secret bottom.'
    },
    2: {
        prompt: 'What does a Merkle authentication path prove?',
        choices: [
            { id: 'a', label: 'That a leaf belongs under the public root', correct: true },
            { id: 'b', label: 'That the message is encrypted', correct: false },
            { id: 'c', label: 'That Shor cannot run', correct: false }
        ],
        explanation: 'Sibling hashes along the path recompute the root without revealing other leaves’ secrets.'
    },
    3: {
        prompt: `Why can toy ${schemeDisplayName('slh-dsa')} collide when you sign many messages?`,
        choices: [
            { id: 'a', label: 'It stores a ticket counter that wraps', correct: false },
            { id: 'b', label: 'Leaf index comes from a tiny hash of the message', correct: true },
            { id: 'c', label: 'Public keys grow with each signature', correct: false }
        ],
        explanation:
            'Stateless schemes pick leaves from the message. Toy capacity is tiny, so collisions appear quickly.'
    },
    4: {
        prompt: 'Which restore policy avoids ticket reuse after backup?',
        choices: [
            { id: 'a', label: 'Naive — reset the ticket counter to zero', correct: false },
            { id: 'b', label: 'Neither — reuse is unavoidable', correct: false },
            { id: 'c', label: 'Careful — distrust state and use fallback', correct: true }
        ],
        explanation: 'Naive restore makes used tickets look fresh. Careful restore refuses stateful tickets.'
    },
    5: {
        prompt: `When does averaging recover the ${schemeDisplayName('ml-dsa')} toy secret?`,
        choices: [
            { id: 'a', label: 'Only when hashBits are even', correct: false },
            { id: 'b', label: 'When rejection sampling is off', correct: true },
            { id: 'c', label: 'Never — lattices cannot leak', correct: false }
        ],
        explanation: 'Rejection aborts leaky responses so the accepted cloud no longer points at the secret.'
    },
    6: {
        prompt: `Why does ${schemeDisplayName('falcon')} prefer a good secret basis for signing?`,
        choices: [
            { id: 'a', label: 'It finds short signature vectors inside the bound', correct: true },
            { id: 'b', label: 'It encrypts the message with the basis', correct: false },
            { id: 'c', label: 'It disables Grover entirely', correct: false }
        ],
        explanation: 'Short vectors verify under the bound. A weak public basis produces long, failing signatures.'
    },
    7: {
        prompt: 'Is there one post-quantum signature that wins every wallet scenario?',
        choices: [
            { id: 'a', label: 'Yes — always pick the smallest signature', correct: false },
            { id: 'b', label: 'Yes — always pick the hash-only scheme', correct: false },
            { id: 'c', label: 'No — size, state, and security story trade off', correct: true }
        ],
        explanation: 'Compare sizes and operational risks. Different wallets need different fits.'
    }
};
