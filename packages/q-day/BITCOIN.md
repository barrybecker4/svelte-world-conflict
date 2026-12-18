# Bitcoin hardening in Q-Day

Reviewed 18 December 2026. Recheck draft status and sizes when updating [the reference tests](src/lib/bitcoinConsistency.test.ts). These are offline checks against a snapshot, not a live feed of Bitcoin policy.

Keep Q-Day current by asking players three questions: **Who can see the public key? What does signing cost? Who can still spend after migration?** The threat is a forged spend, not a readable message. The 17 December 2026 Waystone discussion weighs classical, post-quantum and hybrid options; it does not establish a Bitcoin upgrade schedule ([proposal](https://delvingbitcoin.org/t/waystone-bitcoin-cryptography-upgrade-proposal/3789), [response](https://delvingbitcoin.org/t/3789/4)). Label each lesson **active rule**, **proposal** or **TOY**. Keep the quantum clock illustrative and use only fictional wallets.

## Spending one payment can expose another

Under active rules, P2PK publishes a public key and Taproot publishes a tweaked output key, even if the wallet intends only script spends ([BIP 381](https://github.com/bitcoin/bips/blob/master/bip-0381.mediawiki#specification), [BIP 341](https://github.com/bitcoin/bips/blob/master/bip-0341.mediawiki#design)). Test two payments to one fresh P2WPKH address. Both initially show only a hash. Broadcast a spend of A: its witness reveals the key **before confirmation**. A faces a short race; unspent B stays exposed even after A confirms. Fresh-key change does not inherit that exposure ([BIP 141](https://github.com/bitcoin/bips/blob/master/bip-0141.mediawiki#p2wpkh), [7 December 2026 discussion](https://delvingbitcoin.org/t/3197/7)).

Contrast draft P2MR: committing to a script-tree root removes Taproot’s visible output key. It limits long exposure if script keys stay hidden, but a conventional spend can still reveal them. **Hiding a key is not replacing its signature** ([BIP 360](https://github.com/bitcoin/bips/blob/c383715916d7c25d3840c9689b9c03eb00cfbfe4/bip-0360.mediawiki)).

## Check signature bytes separately from migration cost

Verify **signature/public-key bytes** across cards, bars and tutorials: deployed Schnorr **64/32** ([BIP 340](https://github.com/bitcoin/bips/blob/master/bip-0340.mediawiki)); ML-DSA-44 **2,420/1,312** and SLH-DSA-128s **7,856/32** ([FIPS 204](https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.204.pdf), [FIPS 205](https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.205.pdf)). NIST standardization does not activate Bitcoin rules. Attribute **666/897** to padded Falcon-512, not final FN-DSA parameters ([liboqs](https://github.com/open-quantum-safe/liboqs/blob/main/docs/algorithms/sig/falcon.md)).

Use [realSizes.ts](src/lib/core/sizes/realSizes.ts) for shared figures. Draft SHRINCS uses one 48-byte key for 548–4,615-byte stateful or 5,777-byte stateless signatures. After a rollback, if the counter is uncertain, refuse stateful signing. Stateless signing is also a normal choice ([draft BIP 363](https://github.com/SHRINCS/bips/blob/0e04c857ad30c1fd26f7875e1981f64cf35f0c91/bip-0363.md)). The [co-op base cost](src/lib/core/coop/fit.ts) of **3,163 bytes** is a TOY midpoint, not transaction weight or a fee estimate.

## A deadline can strand legitimate owners

Draft BIP 361’s clock starts at **hypothetical activation**: after 160,000 blocks, Phase A would bar new vulnerable destinations; two years later, Phase B would require evidence beyond an old signature. Compare an owner with a separate derivation secret against one with only the old key. Rescue coverage remains unresolved ([draft](https://github.com/bitcoin/bips/blob/da7cc678d522c7ff09d3d4e3b5de1a1ccc1e90c9/bip-0361.mediawiki), [13 December 2026 discussion](https://delvingbitcoin.org/t/3637/1)).

Hourglass V2 would instead limit P2PK withdrawals without identifying owners ([10 February 2026 proposal](https://delvingbitcoin.org/t/hourglass-v2-update/2246/1)). The tutorial and quiz discuss these ideas. The game does not simulate an actual freeze, rescue or withdrawal rule.

## Playtest prompt

Try `/practice?seed=42&difficulty=hard` twice. Rescue the wallet at Q=1 first, then replay and postpone it. Compare the value saved and the scheme fit. Could you have afforded a better match without losing value? The deadlines, fractional losses and cost discounts exist only in the game.

More discussion and version history: [exposure](research_notes/Bitcoin%20hardening%20for%20Q%20Day/exposure.md), [migration](research_notes/Bitcoin%20hardening%20for%20Q%20Day/migration.md), [signature choices](research_notes/Bitcoin%20hardening%20for%20Q%20Day/signatures.md).
