# Black Swan event images

Images in this directory are shown in the Black Swan event dialog. Each catalog event uses **`static/events/<event-id>.jpg`**. Prefer **bespoke artwork** per id; when a new event is added, you may **temporarily copy** a thematically related existing `.jpg` under a new filename so dialogs always resolve (see Vitest below), then replace with final art.

**Size:** keep files as real JPEG (not PNG-in-`.jpg`), max ~1600px wide, ~200–500 KB typical. Re-compress with `npm run compress:images -w into-the-singularity`.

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
- `btc_transition_strategic_commitment.jpg`, `btc_transition_hybrid_dual_anchor.jpg`, `btc_transition_dual_legal_tender.jpg`, `btc_transition_dollar_sunset.jpg`, `btc_transition_final_approach.jpg` – staged gradual path and permanent dual-tender anchor (custom wide banners; replace if you want a different art direction)
- `currency_reset_bitcoin.jpg` – fiat collapse forcing monetary reset toward Bitcoin

Dystopia cascade events (`dystopiaCascadeEvents.ts`; bespoke wide banners generated from each event’s theme — no on-image text; dialog shows title and description):

- `cbdc_social_credit_mesh.jpg` – programmable money fused with behavioral scoring
- `cbdc_expiring_wallets.jpg` – balances that decay on a timer
- `cbdc_merchant_category_locks.jpg` – purpose-tagged spending rails
- `china_leads_asi_race.jpg` – geopolitical ASI leadership shift
- `surveillance_total_state.jpg` – panopticon infrastructure
- `political_opposition_purge.jpg` – mass detention of opposition
- `genocide_unwanted_demographics.jpg` – extermination campaigns (respectful / non-exploitative art; avoid glorification)
- `lost_generation_dark_age.jpg` – post-collapse knowledge decay

Use images without text overlays; the dialog already shows title and description.

Policy narrative events (`policyNarrativeEvents.ts` and `extraordinaryEvents.ts` alien branches):

- `ai_world_government.jpg`, `benevolent_ai_utopia.jpg`, `hedonic_ai_dystopia.jpg`, `ai_managed_continuity.jpg`, `ai_constitutional_monarchy.jpg`
- `uploaded_legacy_energy_struggle.jpg`, `uploaded_worker_general_strike.jpg`, `uploaded_biohuman_war.jpg`, `uploaded_humans_extinguish_biologicals.jpg`, `biologicals_extinguish_uploads.jpg`, `substrate_peace_accord.jpg`
- `planetary_independence_war.jpg`, `mars_regional_ownership_war.jpg`, `mars_red_green_civil_war.jpg`, `asteroid_company_fiefdoms.jpg`
- `benign_aliens_share_knowledge.jpg`, `dangerous_aliens_destroy_humanity.jpg`, `preemptive_alien_strike.jpg`, `mistaken_alien_war.jpg`, `alien_cultural_contagion.jpg`
