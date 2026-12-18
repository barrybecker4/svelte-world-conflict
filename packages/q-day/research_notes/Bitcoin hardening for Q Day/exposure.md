# Bitcoin public-key exposure and defensive address design — 18 Dec 2026

## When is a public key visible?

### Takeaway
Ask “Is the public key already known while these coins remain unspent?” Exposure describes visibility, not disclosure of the private key or proof of theft. — [BIP 360 glossary](https://github.com/bitcoin/bips/blob/master/bip-0360.mediawiki#glossary)

### Cited Findings
- **P2PK** puts the public key directly in the payment output. **P2TR (Taproot)** publishes a tweaked, 32-byte output public key even for a fresh address intended only for script spending. A script-path spend additionally reveals the internal key and selected script, not the whole tree. — [BIP 381](https://github.com/bitcoin/bips/blob/master/bip-0381.mediawiki#specification); [BIP 341](https://github.com/bitcoin/bips/blob/master/bip-0341.mediawiki#design)
- **Fresh P2WPKH** publishes a 20-byte public-key hash. Receiving twice still shows only the hash. Broadcasting a spend reveals the public key and signature in the witness, before confirmation. — [BIP 141](https://github.com/bitcoin/bips/blob/master/bip-0141.mediawiki#p2wpkh)
- **Short exposure** is the pending spend’s confirmation window. **Long exposure** can persist while funds remain unspent: P2PK and P2TR from publication, or other and future payments to a P2WPKH key already revealed. Confirmation spends that input; it doesn’t hide the key again. — [BIP 360](https://github.com/bitcoin/bips/blob/master/bip-0360.mediawiki#long-exposure-vs-short-exposure-attacks); [Delving Bitcoin, 5 Dec](https://delvingbitcoin.org/t/3197/4)

### Inferences
- Game example: receive A and B to one P2WPKH address. Spend A; mark B “key visible,” even if change goes to a fresh key. Model fresh receive and change keys separately. — [Wallet discussion, 7 Dec](https://delvingbitcoin.org/t/3197/7)

### Gaps
- Chain history cannot rule out off-chain disclosure, including shared extended public keys. — [BIP 360](https://github.com/bitcoin/bips/blob/master/bip-0360.mediawiki#long-exposure-vs-short-exposure-attacks)

## What would BIP 360 protect?

### Takeaway
Pay-to-Merkle-Root (P2MR) is a **draft soft fork**, not active protection or a post-quantum signature scheme. — [BIP 360 v0.13.0](https://github.com/bitcoin/bips/blob/c383715916d7c25d3840c9689b9c03eb00cfbfe4/bip-0360.mediawiki)

### Cited Findings
- Proposed SegWit v2 commits directly to a 32-byte script-tree root, removing Taproot’s internal key and key-path spend. This limits long exposure if script keys remain hidden. Spending can still reveal a conventional key; reuse can expose remaining funds. — [Design](https://github.com/bitcoin/bips/blob/master/bip-0360.mediawiki#design)
- **4 Dec 2026:** v0.13.0 restored single-leaf script execution, reversing June’s automatic success rule. Wallet or relay policy may still discourage it. **15 Dec:** witness-size clarification only. — [June privacy debate](https://groups.google.com/g/bitcoindev/c/p8AVEmAtWdA); [reversal](https://github.com/bitcoin/bips/commit/19fd0174b11aaaf31b724c9ba3e5d5a026d4c2ad); [clarification](https://github.com/bitcoin/bips/commit/c383715916d7c25d3840c9689b9c03eb00cfbfe4)

### Inferences
- Label P2MR “proposed: hides keys until use,” not “quantum-safe.” — [Abstract](https://github.com/bitcoin/bips/blob/master/bip-0360.mediawiki#abstract)

### Gaps
- No activation date or guaranteed short-exposure protection is specified. — [Draft](https://github.com/bitcoin/bips/blob/master/bip-0360.mediawiki)
