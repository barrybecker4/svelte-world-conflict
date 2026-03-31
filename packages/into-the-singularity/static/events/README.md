# Black Swan event images

Images in this directory are shown in the Black Swan event dialog. Each catalog event uses **`static/events/<event-id>.jpg`**. Prefer **bespoke artwork** per id; when a new event is added, you may **temporarily copy** a thematically related existing `.jpg` under a new filename so dialogs always resolve (see Vitest below), then replace with final art.

Consistency check: **`src/lib/game/events/__tests__/eventStaticImages.test.ts`** (Vitest) asserts every `BLACK_SWAN_EVENT` id has a matching `.jpg`.

Required for singularity flow:

- `singularity_near.jpg` – "Approaching the Singularity" event (e.g. nearing/transition theme)
- `singularity.jpg` – "The Singularity" game-ending event (e.g. futuristic/abstract theme)

Other events:

- `bitcoin_standard.jpg` – "Bitcoin Standard" monetary transition (hard money, global standard)
- `hyperinflation.jpg`, `austerity.jpg`, `societal_collapse.jpg` – financial/catastrophic events
- `alien_war.jpg` – "Alien War" (full-scale conflict with aliens; space battle / invasion theme)
- `defeat_aliens.jpg` – "Defeat the Aliens" (humanity wins, gains alien technology; victory / hopeful sci-fi theme)
- `global_cbdc_launch.jpg` – "Global CBDC Launch" (central banks, digital currency, global finance theme)
- `ai_safety_treaty.jpg` – "AI Safety Treaty" (diplomacy, treaty, AI governance theme)
- `bioweapon_accident.jpg` – "Bioweapon Accident" (biolab, containment, hazard; avoid graphic content)
- `refugee_crisis.jpg` – "Refugee Crisis" (displacement, borders, humanitarian; respectful tone)
- `energy_blackout.jpg` – "Energy Blackout" (darkened city, grid failure, energy crisis theme)

Emerging-risk and related transition events (dedicated art keyed to event descriptions; refine or replace as you like):

- `supply_chain_collapse.jpg` – port and logistics strain, stalled trade
- `kessler_syndrome.jpg` – LEO debris cascade, shattered satellites over Earth
- `quantum_security_accord.jpg` – international coordination on post-quantum migration, hopeful tone
- `fiscal_cliff_standoff.jpg` – borrowing authority deadlock, sovereign stress
- `solar_superstorm.jpg` – aurora and grid infrastructure under geomagnetic stress
- `stablecoin_depeg.jpg` – abstract digital run and broken peg (no brand marks)
- `bitcoin_standard_approaching.jpg` – horizon of global hard-money transition
- `currency_reset_bitcoin.jpg` – fiat collapse forcing monetary reset toward Bitcoin

Use images without text overlays; the dialog already shows title and description.
