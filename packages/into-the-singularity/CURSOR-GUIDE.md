# Cursor Planning Prompt

Use this prompt when starting a planning session in Cursor. Copy/paste it into a new chat.

---

## The Prompt

```
I'm building "Into the Singularity" - a multiplayer grand strategy game where players are CEOs navigating from present day to the singularity.

Tech stack: Svelte 5 + Cloudflare Workers/Durable Objects + D1/KV/R2

Please read docs/00-ARCHITECTURE.md first for code layout and data flow, then the .cursorrules file and the rest of the docs/ folder for full specifications.

For this session, I want to focus on: [PHASE]

Help me create an implementation plan with:
1. File structure for this phase
2. Key interfaces/types needed
3. Implementation order (dependencies)
4. Specific code for each file

Start by confirming you've read the relevant docs, then propose the plan.
```

---

## Phase-Specific Focuses

### Phase 1: Core Foundation

```
Focus on: Project setup, basic game state, time system, company creation.
Key files: GameState type, Company type, TimeControl, basic Svelte layout.
Read: 01-OVERVIEW.md
```

### Phase 2: Economic Simulation

```
Focus on: Revenue/cost calculations, market simulation, valuation formulas.
Key files: GameLoop, CompanyUpdater, MarketUpdater, formulas.ts
Read: 02-ECONOMIC-MODEL.md
```

### Phase 3: Bitcoin Standard

```
Focus on: Dual currency system, monetary transition, deflationary mechanics.
Key files: MonetarySystem, currency display components, loan calculations
Read: 02-ECONOMIC-MODEL.md (section 6)
```

### Phase 4: Multiplayer

```
Focus on: WebSocket protocol, Durable Objects, proposals/negotiations.
Key files: GameRoom DO, websocket service, Proposal types
Read: 04-POLITICS-EVENTS.md, 05-VICTORY-UI-ARCH.md
```

### Phase 5: AI & Events

```
Focus on: AI decision engine, black swan events, cascading effects.
Key files: AIDecisionEngine, EventProcessor, event catalog
Read: 03-WORKFORCE-TECH.md, 04-POLITICS-EVENTS.md
```

---

## Tips for Cursor

1. **Use @docs** - Reference specific docs with `@docs/01-OVERVIEW.md`

2. **Work in chunks** - Don't ask for everything at once. Ask for one subsystem, review, then continue.

3. **Use Composer for multi-file** - Cursor's Composer mode is better for creating multiple related files.

4. **Reference existing files** - Use `@filename` to give Cursor context on what exists.

5. **Be specific** - "Implement the calculateDailyRevenue function from the spec" works better than "do the revenue stuff"
