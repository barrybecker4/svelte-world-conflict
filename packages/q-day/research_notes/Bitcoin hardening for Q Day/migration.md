# Bitcoin migration and old coins — checked 18 December 2026

## Has Bitcoin decided to freeze old coins?

### Takeaway
No. [BIP 361](https://github.com/bitcoin/bips/blob/master/bip-0361.mediawiki) is an **Informational Draft** describing potential soft forks. [Publication does not imply consensus or adoption](https://github.com/bitcoin/bips#readme).

### Cited Findings
- The [12 July 2025 bitcoin-dev proposal](https://groups.google.com/g/bitcoindev/c/uEaf4bj07rE) described a freeze followed by optional Phase C rescue. The [17 April 2026 draft](https://github.com/bitcoin/bips/blob/da7cc678d522c7ff09d3d4e3b5de1a1ccc1e90c9/bip-0361.mediawiki) instead puts rescue **in Phase B** and requires a separate post-quantum signature proposal, still unspecified.
- [BIP 361’s proposed clock](https://github.com/bitcoin/bips/blob/master/bip-0361.mediawiki#specification) starts at activation, not publication. After 160,000 blocks (about three years), Phase A would stop new payments to vulnerable addresses. Two years later, Phase B would require more than an old ECDSA or Schnorr signature to spend remaining funds.
- Some wallets might prove knowledge of a separate secret used to derive their keys. Early pay-to-public-key (P2PK) coins backed only by a standalone key may lack that evidence. Age alone cannot tell us what the owner kept. [BIP 361](https://github.com/bitcoin/bips/blob/master/bip-0361.mediawiki#rationale); [Delving Bitcoin, 13 Dec 2026](https://delvingbitcoin.org/t/3637/1).

### Inferences
- Game example: “Two owners missed the deadline. One has extra wallet evidence; the other has only the old key. Would your rescue rule help both?”

### Gaps
- No agreed activation date, final rescue rules or reliable estimate of coverage.

## What choices are still contested?

### Takeaway
Adding safer payment options and restricting old ones are separate decisions. [Bitcoin-dev debate, July 2025](https://groups.google.com/g/bitcoindev/c/uEaf4bj07rE).

### Cited Findings
- Deadlines encourage upgrades. Critics warn that a freeze could strand rightful owners; even blocking destinations could invalidate a pre-signed Lightning channel closure. [Bitcoin-dev](https://groups.google.com/g/bitcoindev/c/uEaf4bj07rE).
- [Hourglass V2, 10 Feb 2026](https://delvingbitcoin.org/t/hourglass-v2-update/2246/1) proposes one P2PK spend and at most 1 BTC net out per block. This slows withdrawals without identifying owners; critics anticipate queues and fee competition. [BIP 361’s authors](https://github.com/bitcoin/bips/blob/master/bip-0361.mediawiki#backward-compatibility) support a compatible P2PK exception, not an automatic one.
- [Heilman, 9 Feb 2026](https://groups.google.com/g/bitcoindev/c/7jkVS1K9WLo) suggests an optional emergency signature path: cheaper everyday spending, but larger emergency transactions, potentially higher fees and new wallet requirements.

### Inferences
- Let players compare leaving spends unchanged, requiring extra proof and limiting withdrawals. Score theft risk and legitimate access separately.

### Gaps
- Forum proposals do not establish a preferred policy, fee forecast or migration timetable.
