# Q-Day — YouTube Intro (~4:45)

Host walkthrough of the live game: Home → Campaign Level 0 → Lab → Practice (Migrate Before Q-Day) → Lobby co-op.

Spoken copy uses **sign** / **forge** (never encrypt / hack). Every cryptography shot stays labeled **TOY**. Q-Day is a fictional teaching clock, not a predicted Bitcoin date.

Play: https://q-day.barrybecker4.org/

---

## Suggested title

**Q-Day in 5 Minutes — Learn Post-Quantum Signatures**

### Alternates

- Introducing Q-Day | A Toy Game for Post-Quantum Signatures
- Migrate Before Q-Day | Free Browser Teaching Game
- Why Bitcoin Signatures Need a Plan B | Q-Day Demo

Keep the final title under about 70 characters if you want the full line visible in search.

---

## YouTube description

Paste this into the description box. The first two lines are the hook; the rest is context, chapters, and links.

```
Q-Day is a free browser teaching game about post-quantum signatures. Sign a toy message, watch a toy Shor attack forge a spend, then migrate a shared portfolio before a fictional quantum clock runs out.

Play free: https://q-day.barrybecker4.org/

This is signatures, not encryption. The attacker’s goal is a forgery — spending coins they do not own. Every cryptography screen is labeled TOY: parameters are tiny and breakable on purpose. Real byte sizes sit next to the toys so you can see the actual trade-off. No real keys or secrets are used.

Four modes, same toy crypto:
• Campaign — eight solo levels from Schnorr’s quantum problem to choosing a fit
• Lab — free-play dials and attackers, no timer
• Practice — solo offline Migrate Before Q-Day, plus Watch AI demo
• Lobby co-op — the same migration race with teammates or AI

Schemes taught: Schnorr (today), SLH-DSA (SPHINCS+), SHRINCS, ML-DSA (Dilithium), and Falcon (FN-DSA). A NIST standard is not a Bitcoin upgrade. The quantum clock in this game is not a calendar date.

0:00 What Q-Day is
0:22 Signatures, forgeries, and the TOY rule
0:48 Four ways to play
1:10 Campaign: The Problem
2:02 Lab: dials, attackers, real sizes
2:42 Practice: Migrate Before Q-Day
3:42 Lobby co-op
4:22 Play free

More games: https://barrybecker4.org/multiplayer-games/
Source (AGPL-3.0): https://github.com/barrybecker4/svelte-world-conflict

#QDay #PostQuantum #Cryptography #Bitcoin #EducationalGame #BrowserGame
```

If GitHub is private or you prefer not to link source, drop the Source line. Keep the play URL.

---

## Tags

Paste into YouTube Studio → Tags (comma-separated):

```
Q-Day, post-quantum signatures, post-quantum cryptography, quantum computing, Shor's algorithm, Schnorr signature, Bitcoin Taproot, SPHINCS+, SLH-DSA, Dilithium, ML-DSA, Falcon, FN-DSA, SHRINCS, NIST FIPS 204, NIST FIPS 205, educational game, teaching game, cryptography game, browser game, free online game, multiplayer game, cooperative game, Bitcoin migration, digital signatures, barrybecker4
```

Hashtags for the description (YouTube shows up to three above the title; extra ones still help search):

```
#QDay #PostQuantum #Cryptography #Bitcoin #EducationalGame #BrowserGame #Multiplayer
```

Category: Science & Technology (or Education). Language: English.

---

## Filming notes

- Record at https://q-day.barrybecker4.org/ (or local `npm run dev:wrangler -w q-day` after the WebSocket worker is up).
- Keep the **TOY** badge in frame whenever a scheme, signature, or attacker is on screen.
- Campaign Level 0 is unlocked on a fresh browser. Later campaign levels stay locked until you finish the previous one — do not hunt for Level 4 on camera.
- Practice: set Difficulty **Standard**, Seed **42**, then **Start**. Optional: **Watch AI demo** for a few seconds if you want motion without playing a full run.
- Co-op: Configure → Lobby co-op → 2 players → Standard → Create waiting room → **Start with AI teammates**.
- Speak at a calm host pace (~140–145 words per minute). The tagged VO below is 633 words (~4:30 spoken). Keep click-through tight so the finished cut stays inside 5:00. If you run long, drop the scheme-alias sentence in the Lab beat and the Easy/Standard/Hard sentence in Practice.
- B-roll after the main take: campaign progress map, size bars, one warning-sign card labeled **Illustrative scenario**, end recap if you finish a short Practice run off-camera.

---

## Timed script

Word target 633 spoken (~4:30 at 140 wpm; ~4:45–5:00 with demo holds). Times are edit targets, not a teleprompter lock.

### 0:00–0:22 — Hook

**[ON SCREEN]** Home screen. Title **Q-Day**. Tagline: “Learn post-quantum signatures before the quantum clock runs out.” Hold on the TOY banner: “Teaching toy — signatures, not encryption. Breakable on purpose. No real keys or secrets.”

**[VO]** If a powerful enough quantum computer arrives, today’s signatures can be forged. Someone could spend coins they do not own. This is Q-Day, a free browser game that teaches how post-quantum signatures work, and what a migration race feels like before a fictional quantum clock runs out.

### 0:22–0:48 — What this is

**[ON SCREEN]** Open **How to Play**. Show the first two cards: “What this is” and “Toy, always honest.” Close the modal.

**[VO]** This game is about signatures. A signature proves you approved a message. The attacker wants a forgery. Every cryptography screen is labeled TOY. The parameters are tiny, and the demos break on purpose. When sizes matter, the game shows the real byte counts next to the toy ones. No real keys. No seed phrases. No secrets.

### 0:48–1:10 — Four modes

**[ON SCREEN]** Click **Configure new game**. Hold on the four cards: Campaign, Practice, Lab, Lobby co-op. Subtitle: “Same TOY crypto — pick a mode to continue.”

**[VO]** From Home, tap Configure new game. Four modes share the same toy crypto. Campaign is eight short solo levels. Lab is free-play dials, with no timer. Practice is solo Migrate Before Q-Day. Lobby co-op is that same race, with teammates or AI.

### 1:10–2:02 — Campaign: The Problem

**[ON SCREEN]** Open **Campaign**. Show the progress map (“Eight toy levels · progress stays in this browser”). Open Level 0, **The Problem**. Continue from the intro. Type or keep the message `pay-alice`. Click **Sign**. Then **Run Shor**. Hold on the recovered secret and the forged payment.

**[VO]** Start in Campaign, Level 0: The Problem. Sign a toy message with Schnorr, today’s compact baseline. A fresh Bitcoin Taproot payment already shows a public key. Then run toy Shor. The secret comes back, and a forged spend appears. That is the lesson: once the public key is visible, a strong enough quantum computer can recover it in principle. Finish the hands-on task for a star. Watch the attacker round for another. A correct quiz can unlock the third. Later levels cover hash ladders, Merkle trees, SLH-DSA, SHRINCS tickets, ML-DSA rejection sampling, Falcon lattices, and a final compare-and-choose. Stars live in this browser. No account required.

**[ON SCREEN — optional 4-second montage]** Flash Level 1 hash ladder and Level 2 Merkle tree only if those levels are already unlocked. Otherwise stay on Level 0 and the campaign map.

### 2:02–2:42 — Lab

**[ON SCREEN]** Back to Home → Configure → **Lab**. Click tabs: Baseline, Hash family, Lattice family, Attack lab, Compare & fit. Sign on the Schnorr baseline. Scroll to **Size bars** and toggle log scale if needed. Hold on Schnorr 64 B vs SLH-DSA-128s 7,856 B.

**[VO]** The Lab is the same widgets, unlocked, at your own pace. Filter by family. Sign, run attackers, turn the toy dials. Then look at size bars. Schnorr is 64 bytes. An SLH-DSA-128s signature is 7,856 bytes — about one hundred twenty-three times larger. ML-DSA and Falcon sit in between. Those figures are real reference sizes. The math inside the widgets is still a toy. Scheme cards name both labels you will hear in the wild: SLH-DSA and SPHINCS+, ML-DSA and Dilithium, Falcon and the pending FN-DSA name.

### 2:42–3:42 — Practice: Migrate Before Q-Day

**[ON SCREEN]** Home → Configure → **Practice**. Difficulty **Standard**, Seed **42**, **Start**. Show the five wallet cards: Cold vault, Hardware wallet, Exchange hot wallet, Lightning-style wallet, Multisig treasury. Select Cold vault → plan **SLH-DSA** → click **Migrate**. Point at the planned-vs-migrated copy if a plan is visible. Mark **Ready for next epoch**. If a warning card appears, hold on **Illustrative scenario**. Optional: after a cut, click **Watch AI demo** and step once.

**[VO]** Practice is Migrate Before Q-Day, solo and offline. Five fictional wallets start on Schnorr. Easy has no migration cap. Standard and Hard allow one migration per epoch. Hard starts one wallet losing value on the first tick. Pick a scheme that fits: SLH-DSA for a cold vault, SHRINCS when you can keep careful state, ML-DSA as the all-rounder, Falcon when bytes are tight. Choosing a scheme only plans the move. Click Migrate to spend the toy block-byte budget. Mark Ready, and the epoch advances. As the quantum meter fills, warning signs appear — research, infrastructure, on-chain footprints, protocol alarms. Each card is labeled Illustrative scenario. They teach what to watch for. They do not change your score. Save at least half the starting value to win. Prefer to watch first? Hit Watch AI demo and step through an all-AI run.

### 3:42–4:22 — Lobby co-op

**[ON SCREEN]** Home → Configure → **Lobby co-op**. Set 2 players, Standard. Create the waiting room. Show role labels: Hardware Lead, Node Operator. Click **Start with AI teammates**. On the board: Claim a wallet, send one preset ping, show the role ability button. Do not need to finish the match.

**[VO]** Lobby co-op is the same board, live. Create a waiting room, invite friends, or start with AI teammates. Each seat has a role. Hardware Lead cheapens cold and hardware migrations. Node Operator can boost the byte budget once per epoch. Security Researcher is the only seat that can Research. Wallet Owner can shield a wallet from Shor loss once per epoch. Anyone can still plan and migrate. Claim a wallet, send a preset ping, then mark Ready. When every human is ready, the clock moves. Fit scores are teaching aids for size and state trade-offs. They are not advice for a real wallet.

### 4:22–4:45 — Close and call to play

**[ON SCREEN]** End card: Q-Day title, TOY badge, URL `https://q-day.barrybecker4.org/`, tagline “Learn post-quantum signatures before the quantum clock runs out.” Optional lower-third: Campaign for the ideas · Practice for the clock · Lobby for a team.

**[VO]** Q-Day is a teaching toy. A NIST standard does not change Bitcoin, and the quantum clock in this game is not a calendar date. Play free at q-day.barrybecker4.org. Start with Campaign if you want the ideas. Jump to Practice if you want the clock. Bring a friend if you want the race.

---

## Teleprompter VO (spoken lines only)

If a powerful enough quantum computer arrives, today’s signatures can be forged. Someone could spend coins they do not own. This is Q-Day, a free browser game that teaches how post-quantum signatures work, and what a migration race feels like before a fictional quantum clock runs out.

This game is about signatures. A signature proves you approved a message. The attacker wants a forgery. Every cryptography screen is labeled TOY. The parameters are tiny, and the demos break on purpose. When sizes matter, the game shows the real byte counts next to the toy ones. No real keys. No seed phrases. No secrets.

From Home, tap Configure new game. Four modes share the same toy crypto. Campaign is eight short solo levels. Lab is free-play dials, with no timer. Practice is solo Migrate Before Q-Day. Lobby co-op is that same race, with teammates or AI.

Start in Campaign, Level 0: The Problem. Sign a toy message with Schnorr, today’s compact baseline. A fresh Bitcoin Taproot payment already shows a public key. Then run toy Shor. The secret comes back, and a forged spend appears. That is the lesson: once the public key is visible, a strong enough quantum computer can recover it in principle. Finish the hands-on task for a star. Watch the attacker round for another. A correct quiz can unlock the third. Later levels cover hash ladders, Merkle trees, SLH-DSA, SHRINCS tickets, ML-DSA rejection sampling, Falcon lattices, and a final compare-and-choose. Stars live in this browser. No account required.

The Lab is the same widgets, unlocked, at your own pace. Filter by family. Sign, run attackers, turn the toy dials. Then look at size bars. Schnorr is 64 bytes. An SLH-DSA-128s signature is 7,856 bytes — about one hundred twenty-three times larger. ML-DSA and Falcon sit in between. Those figures are real reference sizes. The math inside the widgets is still a toy. Scheme cards name both labels you will hear in the wild: SLH-DSA and SPHINCS+, ML-DSA and Dilithium, Falcon and the pending FN-DSA name.

Practice is Migrate Before Q-Day, solo and offline. Five fictional wallets start on Schnorr. Easy has no migration cap. Standard and Hard allow one migration per epoch. Hard starts one wallet losing value on the first tick. Pick a scheme that fits: SLH-DSA for a cold vault, SHRINCS when you can keep careful state, ML-DSA as the all-rounder, Falcon when bytes are tight. Choosing a scheme only plans the move. Click Migrate to spend the toy block-byte budget. Mark Ready, and the epoch advances. As the quantum meter fills, warning signs appear — research, infrastructure, on-chain footprints, protocol alarms. Each card is labeled Illustrative scenario. They teach what to watch for. They do not change your score. Save at least half the starting value to win. Prefer to watch first? Hit Watch AI demo and step through an all-AI run.

Lobby co-op is the same board, live. Create a waiting room, invite friends, or start with AI teammates. Each seat has a role. Hardware Lead cheapens cold and hardware migrations. Node Operator can boost the byte budget once per epoch. Security Researcher is the only seat that can Research. Wallet Owner can shield a wallet from Shor loss once per epoch. Anyone can still plan and migrate. Claim a wallet, send a preset ping, then mark Ready. When every human is ready, the clock moves. Fit scores are teaching aids for size and state trade-offs. They are not advice for a real wallet.

Q-Day is a teaching toy. A NIST standard does not change Bitcoin, and the quantum clock in this game is not a calendar date. Play free at q-day.barrybecker4.org. Start with Campaign if you want the ideas. Jump to Practice if you want the clock. Bring a friend if you want the race.

---

## Thumbnail text (optional)

- **Q-DAY**
- **TOY SIGNATURES**
- **MIGRATE BEFORE THE CLOCK**

Avoid “hack,” “unbreakable,” “secure,” or a real countdown date.
