# Q-Day

Interactive toy-scale game that teaches beginners how four post-quantum **signature** schemes work and what trade-offs they make: SLH-DSA (SPHINCS+), SHRINCS, ML-DSA (Dilithium), and Falcon (FN-DSA). Today's Schnorr/ECDSA is the baseline everyone is trying to replace.

Signatures, not encryption: the attacker's goal is a **forgery** (spending coins they do not own), not reading a message.

## Glossary

- **Vault**: a thing locked by a public key; opens only with a valid **Signature**.
- **Signature**: proof the owner approved a **Message**. Not encryption.
- **Forgery**: a valid-looking signature produced without the secret key.
- **Signer**: the player or AI that owns a vault. **Adversary**: whoever tries to forge.
- **Toy dial**: a difficulty setting (`hashBits`, lattice dimension, tree height) that changes how hard the toy is to break.
- **Ticket**: one one-time key (hash-based schemes). Using a ticket twice is a **Reuse**.
- **Fallback**: the TOY switches to stateless SHRINCS signing when tickets run out or the counter is untrusted. The draft also allows stateless signing from the outset.
- **Q-Day**: a fictional deadline, not a prediction or an agreed Bitcoin upgrade date.
- **Exposure**: a public key is visible. Long exposure can affect unspent outputs; short exposure can occur while a spend awaits confirmation. In the game, Q thresholds instead mark when the TOY starts draining value.
- **Warning sign**: illustrative road-to-Q-Day scenario (research, infrastructure, on-chain, or protocol) dealt as the quantum clock advances in Practice / co-op; teaching copy only — does not change wallets, bytes, or score. Labeled **Illustrative scenario**.
- **Epoch**: one round of co-op play. **Migration**: moving a wallet to a hypothetical post-quantum scheme. Save at least half the starting value to win, even if all wallets move.
- **Planned (staged) migration**: choosing a scheme on a wallet reserves a migration slot but does **not** migrate until someone clicks Migrate. Plans persist across Ready. The planner can use **Clear plan** to release a slot.
- **Difficulty**: Easy / Standard / Hard preset for Migrate Before Q-Day (migration cap, block bytes, exposure pressure). Hard deals one immediate deadline and staggered later risks.
- **Role ability**: per-seat co-op power (Hardware Lead discount, Node Operator relay boost, Security Researcher research exclusive, Wallet Owner Shor shield).
- **Claim / Ping**: epoch claim lock on a wallet, and preset coordination signals (no free-text chat).
- **Run review**: end-of-run credit ledger and per-wallet verdicts showing where the team kept or lost score.
- **Scheme card**: the one-page summary of a scheme (picture, sizes, strengths, risks).
- **Scheme names**: SLH-DSA and SPHINCS+ are two names for one scheme (FIPS 205 vs the earlier competition name). ML-DSA and Dilithium likewise (FIPS 204). Falcon is the common name; FN-DSA is the forthcoming FIPS 206 name. Pre-standard SPHINCS+ and Dilithium bytes are not a drop-in match for the FIPS versions. Player-facing copy leads with the name newer specs use, except Falcon.

## Player copy

Avoid in player-facing text: "encrypt" (use "sign"), "hack" (use "forge").

Every screen that shows cryptography must label it **TOY**. Never present toy crypto as secure. No real keys or secrets may ever be handled.

## Modes

1. **Solo Campaign** — client-only levels; progress in `localStorage` (anonymous; no account required).
2. **Lab** — free-play visuals and dials for every toy scheme (`/lab`).
3. **Practice** — offline Migrate Before Q-Day played solo; same pure reducer as multiplayer (`/practice`). Watch AI demo is a separate all-AI playback.
4. **Co-op "Migrate Before Q-Day"** — team protects a shared portfolio before a quantum clock runs out; multiplayer via the shared WebSocket worker (no dedicated session/room worker). Lobby co-op uses join mode **slots** so a player joins by clicking a **Role ability** seat. The waiting room is the shared `WaitingRoomShell`. Friends join with the 4-character **Room code**.

Honesty checklist for release copy: [HONESTY.md](./HONESTY.md). Bitcoin rules vs proposals and forum sources: [BITCOIN.md](./BITCOIN.md).
