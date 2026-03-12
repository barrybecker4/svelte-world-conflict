# Into the Singularity

## Game Design Document - v1.0

A multiplayer grand strategy economic simulation where players navigate their companies through the most transformative decades in human history, including a potential transition to a Bitcoin standard.

---

## Document Index

| Document                                            | Contents                                                 |
| --------------------------------------------------- | -------------------------------------------------------- |
| [01-OVERVIEW.md](docs/01-OVERVIEW.md)               | Game concept, configuration, time system, company setup  |
| [02-ECONOMIC-MODEL.md](docs/02-ECONOMIC-MODEL.md)   | Revenue, costs, valuation, Bitcoin standard economics    |
| [03-WORKFORCE-TECH.md](docs/03-WORKFORCE-TECH.md)   | Human employees, AI tiers, tech tree milestones          |
| [04-POLITICS-EVENTS.md](docs/04-POLITICS-EVENTS.md) | Political system, black swan events, player interactions |
| [05-VICTORY-UI-ARCH.md](docs/05-VICTORY-UI-ARCH.md) | Scoring, UI specs, technical architecture                |

---

## Quick Reference

### Core Game Loop

```
Weekly: Set budget allocations → Daily: Simulation ticks → Observe: Updates → Adapt
```

### Key Features

- **2-100 players** (humans + AI bots)
- **Real-time simulation** at 0-10 game-days per second (0.1 step)
- **~20-30 years** of gameplay (current date → singularity)
- **Bitcoin standard transition** mechanics
- **Tech tree** with AI, robotics, energy, biotech, quantum, space milestones
- **Black swan events** with cascading consequences
- **Humanity score** alongside wealth for victory

### Industries

`ai_ml` | `robotics` | `biotech` | `energy` | `finance` | `semiconductors` | `consumer_tech` | `defense`

### Locations

`san_francisco` | `austin` | `new_york` | `shenzhen` | `london` | `singapore` | `berlin` | `dubai`

### Tradeable Assets

`stock_index` | `bond_index` | `gold` | `bitcoin` | `real_estate` | `player_companies`

### AI Employee Tiers

| Tier      | Available | Cost (starting) | Replaces            |
| --------- | --------- | --------------- | ------------------- |
| Assistant | 2024      | $500/mo         | Augments human 0.5x |
| Worker    | 2027      | $2000/mo        | 1 human             |
| Manager   | 2035      | $8000/mo        | 3 humans            |
| Executive | 2037      | $30000/mo       | 10 humans           |

### Key Tech Milestones (Approximate Years)

- **2027**: AI Workers, Fusion Net Gain
- **2030**: Humanoid Robots 1:1000, Multimodal AI
- **2033**: Proto-AGI
- **2037**: AGI
- **2042**: ASI
- **2045-2055**: Singularity (game end)

### Monetary Standards

| Aspect     | Fiat          | Bitcoin                |
| ---------- | ------------- | ---------------------- |
| Inflation  | 2-8%          | -5 to -15% (deflation) |
| Borrowing  | Cheap, common | Expensive, rare        |
| Equity P/E | 20x+          | 3-5x                   |
| Saving     | Penalized     | Rewarded               |

---

## Tech Stack

- **Frontend**: Svelte + TypeScript
- **Backend**: Cloudflare Workers + Durable Objects
- **Storage**: D1 (SQLite), KV, R2
- **Real-time**: WebSockets

---

## Implementation Phases

### Phase 1: Core Foundation

- Project setup, game state, single-player mode, time system

### Phase 2: Economic Simulation

- Revenue/costs, markets, valuation, investments, tech tree

### Phase 3: Bitcoin Standard

- Dual currency, transition mechanics, deflationary economics

### Phase 4: Multiplayer

- WebSockets, proposals, negotiations, M&A

### Phase 5: AI & Events

- AI players, black swans, cascades, politics

### Phase 6: Polish

- Full UI, tutorial, save/resume, spectator mode

---

## Key Design Decisions

1. **Time Control**: Human players vote on speed (0-10); mean determines actual rate
2. **Budget Cycle**: Weekly allocations, daily simulation ticks
3. **Visibility**: Core stats public, cash/debt/allocations hidden
4. **Negotiations**: Binding proposal system with accept/decline/counter
5. **Scoring**: Weighted combination of wealth (logarithmic) and humanity score
6. **Black Swans**: Per-event annual probability × global multiplier (0-1)
7. **Starting Prices**: When creating a game, the server can fetch initial BTC and gold from external APIs (CoinGecko, Free Gold API) for the start date; set `FETCH_INITIAL_ASSET_PRICES=false` to disable and use built-in defaults (see root `.env.example`).
8. **Elimination**: Bankruptcy eliminates player; can spectate afterward
