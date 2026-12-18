# Q-Day honesty checklist

Release review for teaching-toy cryptography. Prefer fixing copy over claiming more security.

## Always

- [ ] Every screen that shows cryptography is labeled **TOY** (badge or explicit copy).
- [ ] Player copy says **sign** / **forge**, not encrypt / hack.
- [ ] No claim that toy schemes are “unbreakable,” “production-ready,” or “secure.”
- [ ] No real keys, seed phrases, or secrets are ever collected or stored.
- [ ] Where sizes matter, show **real** parameter sizes next to toy dials (lab / scheme cards).

## Scheme notes

- [ ] **SHRINCS**: stateless signing is a full option, including after a restore. Check the current draft against [BITCOIN.md](./BITCOIN.md) before updating the shared size figures and tests.
- [ ] **Falcon / ML-DSA**: name parameter sets (Falcon-512, ML-DSA-44); label FN-DSA as FIPS 206 pending; 2D lattice toys are insecure by design.
- [ ] **Both names**: SLH-DSA and SPHINCS+, ML-DSA and Dilithium, Falcon and FN-DSA appear together. Note that FIPS bytes are not a drop-in match for pre-standard SPHINCS+ or Dilithium code.
- [ ] **Schnorr baseline**: Shor + exposed public keys explained; BIP-340 64/32 B shown for contrast; co-op exposure badges are a toy model.
- [ ] **Exposure**: fresh Taproot publishes an output key. Repeated P2WPKH deposits alone do not reveal the key. A broadcast spend can expose other payments to that key.
- [ ] **Proposals**: distinguish script commitments, signature upgrades and migration policy. Recheck drafts and forum sources before release; no TOY clock or NIST publication implies Bitcoin activation.

## Co-op / fit scoring

- [ ] Archetype × scheme **fit** scores are teaching aids for size/state tradeoffs — not migration advice for real wallets.
- [ ] End recap prompts reflection (“what would you change”) without prescribing a “correct” production stack.

## External (optional, post-ship)

- Cryptographer skim of archetype/fit notes and attacker blurbs.
