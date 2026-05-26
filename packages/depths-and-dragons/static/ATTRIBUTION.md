# Attribution & legal notices

## Depths & Dragons

**Depths & Dragons** is unofficial fan content not approved or endorsed by Wizards of the Coast. Portions of the materials used are property of Wizards of the Coast. © Wizards of the Coast LLC.

Dungeons & Dragons, D&D, and related marks are trademarks of Wizards of the Coast LLC. Depths & Dragons is not affiliated with or endorsed by Wizards of the Coast or Hasbro.

## System Reference Document (SRD)

This game uses the **D&D 5e System Reference Document (SRD)** under the Creative Commons Attribution 4.0 International License (CC-BY 4.0).

This work includes material from the System Reference Document 5.2 ("SRD 5.2") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd.

- SRD content © Wizards of the Coast LLC
- https://dnd.wizards.com/resources/systems-reference-document

You are free to share and adapt the SRD with attribution.

## Map tileset

Exploration map tiles in `static/maps/parchment-tileset.webp` are **procedurally generated** in-repo (SVG composed via `scripts/generate-parchment-tileset.ts`). They are inspired by hand-drawn dungeon map aesthetics (e.g. Dyson Logos) but are not copies of any third-party artwork.

Regenerate after editing `scripts/lib/parchmentTileSvgs.ts`:

```bash
npm run generate:map-tileset -w depths-and-dragons
```

## Software

- Game software: GNU Affero General Public License v3.0 (AGPL-3.0-only) — see repository `LICENSE`
- [rot.js](https://ondras.github.io/rot.js/) — BSD license; used for exploration map pathfinding
