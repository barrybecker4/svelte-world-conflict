# Bitcoin signature choices for Q-Day — 18 December 2026

## What changed in SHRINCS?

### Takeaway
Correct `realSizes.ts`’s stateful maximum from **4,619 to 4,615 bytes**. Rename “fallback” to “stateless”: it is a full signing option, including for wallets that never store state. [Draft BIP 363](https://github.com/SHRINCS/bips/blob/0e04c857ad30c1fd26f7875e1981f64cf35f0c91/bip-0363.md) · [Open submission, Dec 10](https://github.com/bitcoin/bips/pull/2407)

### Cited Findings
- Assigned Dec 15: one **48-byte public key** accepts either **548–4,615-byte stateful** or **5,777-byte stateless** signatures. Stateless uses SLH-DSA algorithms with **nonstandard** parameters, budgeting 2⁴⁰ signatures per key instead of 2⁶⁴. [Specification](https://github.com/SHRINCS/bips/blob/0e04c857ad30c1fd26f7875e1981f64cf35f0c91/bip-0363.md#overview)
- Never reuse a per-key counter. Persist its advance before signing. If state is uncertain after rollback or seed-only restoration, refuse stateful signing; stateless still works. [State rules](https://github.com/SHRINCS/bips/blob/0e04c857ad30c1fd26f7875e1981f64cf35f0c91/bip-0363.md#on-managing-state)

### Inferences
- Teach the tradeoff as smaller signatures versus reliable storage. Stateless recovery prevents guessing a counter; it cannot undo unsafe reuse. [Draft rationale](https://github.com/SHRINCS/bips/blob/0e04c857ad30c1fd26f7875e1981f64cf35f0c91/bip-0363.md#isnt-statefulness-unsafe)

### Gaps
- No final parameters. The [Dec 9 proposal for 5,131 bytes](https://delvingbitcoin.org/t/3454) explicitly leaves security analysis open; don’t substitute it.

## Which figures are standardized or live on Bitcoin?

### Takeaway
Keep the other **signature/public-key byte** figures. NIST publication and Bitcoin activation are separate decisions. [NIST](https://csrc.nist.gov/projects/post-quantum-cryptography) · [bitcoin-dev](https://groups.google.com/g/bitcoindev/c/5f2hUqD60ic)

### Cited Findings
- Deployed classical baseline: Schnorr **64/32**. [BIP 340, assigned Jan 19, 2020](https://github.com/bitcoin/bips/blob/master/bip-0340.mediawiki)
- Final Aug 13, 2024: ML-DSA-44 **2,420/1,312**; SLH-DSA-SHA2-128s and SHAKE-128s **7,856/32**. [FIPS 204, Table 2](https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.204.pdf) · [FIPS 205, Table 2](https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.205.pdf)
- [Padded Falcon-512](https://github.com/open-quantum-safe/liboqs/blob/main/docs/algorithms/sig/falcon.md) **666/897**, not final FN-DSA/FIPS 206 values. [NIST, Dec 14](https://csrc.nist.gov/projects/post-quantum-cryptography) lists standardization as ongoing.
- [Dec 17 Waystone](https://delvingbitcoin.org/t/waystone-bitcoin-cryptography-upgrade-proposal/3789) proposes classical P-521, SHA-256-based SHRINCS or hybrids. Authors hesitate to commit to lattice parameters; [a responder](https://delvingbitcoin.org/t/3789/4) questions stateless size. Mandatory backup branches and automatic disabling were dropped.

### Inferences
- Present these as competing proposals, not a Bitcoin selection. [Draft BIP 360](https://github.com/bitcoin/bips/blob/master/bip-0360.mediawiki) removes key-path exposure but activates no PQ signature.

### Gaps
- No activation date established. [Nine contributors, Dec 3](https://groups.google.com/g/bitcoindev/c/5f2hUqD60ic) targeted proposals by January 2027’s end, speaking individually.
