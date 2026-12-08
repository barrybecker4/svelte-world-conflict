# Q-Day honesty checklist

Release review for teaching-toy cryptography. Prefer fixing copy over claiming more security.

## Always

- [ ] Every screen that shows cryptography is labeled **TOY** (badge or explicit copy).
- [ ] Player copy says **sign** / **forge**, not encrypt / hack.
- [ ] No claim that toy schemes are “unbreakable,” “production-ready,” or “secure.”
- [ ] No real keys, seed phrases, or secrets are ever collected or stored.
- [ ] Where sizes matter, show **real** parameter sizes next to toy dials (lab / scheme cards).

## Scheme notes

- [ ] **SHRINCS**: state-loss / backup / fallback risks called out; toy tree is not SPHINCS+.
- [ ] **Falcon / ML-DSA**: 2D lattice toys are insecure by design; rejection / Gaussian dials teach intuition only.
- [ ] **Schnorr baseline**: quantum exposure is the co-op clock motivation, not a real break demo with production params.

## Co-op / fit scoring

- [ ] Archetype × scheme **fit** scores are teaching aids for size/state tradeoffs — not migration advice for real wallets.
- [ ] End recap prompts reflection (“what would you change”) without prescribing a “correct” production stack.

## External (optional, post-ship)

- Cryptographer skim of archetype/fit notes and attacker blurbs.
