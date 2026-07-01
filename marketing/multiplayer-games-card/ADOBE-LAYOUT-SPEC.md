# Adobe Illustrator / Photoshop Layout Spec

Marketing card: **Barry Becker's Multiplayer Games**  
Trim **3.5" × 2"** landscape · Bleed artboard **3.6" × 2.1"** · **350 DPI** · **CMYK**

---

## Document setup

### Illustrator

| Setting | Value |
|---------|--------|
| Width | 3.6 in |
| Height | 2.1 in |
| Color Mode | CMYK |
| Raster Effects | 350 ppi |
| Bleed | 0.05 in all sides |

### Photoshop

| Setting | Value |
|---------|--------|
| Width | 1260 px |
| Height | 735 px |
| Resolution | 350 pixels/inch |
| Color Mode | CMYK Color 8 bit |
| Background | BG-Page (see swatches) |

---

## Guides (inches from artboard top-left)

| Guide | Position |
|-------|----------|
| Trim left | 0.05" |
| Trim right | 3.55" |
| Trim top | 0.05" |
| Trim bottom | 2.05" |
| Safe left | 0.175" |
| Safe right | 3.425" |
| Safe top | 0.175" |
| Safe bottom | 1.925" |

### Photoshop guide pixels

| Guide | px @ 350 DPI |
|-------|----------------|
| Trim vertical | 17.5, 1227.5 |
| Trim horizontal | 17.5, 717.5 |
| Safe vertical | 61.25, 1198.75 |
| Safe horizontal | 61.25, 673.75 |

---

## CMYK swatches

Import as global swatches in Illustrator or Swatches panel in Photoshop.

| Name | CMYK | Hex ref |
|------|------|---------|
| BG-Page | C95 M85 Y45 K62 | #0f172a |
| BG-Deep | C75 M68 Y67 K90 | #09090b |
| BG-Panel | C73 M67 Y66 K83 | #18181b |
| BG-Elevated | C78 M65 Y50 K55 | #1f2937 |
| Text-Primary | C2 M0 Y0 K2 | #f8fafc |
| Text-Secondary | C15 M6 Y5 K0 | #cbd5e1 |
| Text-Tertiary | C35 M20 Y15 K5 | #94a3b8 |
| Accent-Blue | C76 M48 Y0 K0 | #3b82f6 |
| Accent-BlueStrong | C84 M62 Y0 K0 | #2563eb |
| Accent-Purple | C35 M67 Y0 K0 | #a855f7 |
| Accent-Cyan | C50 M0 Y15 K0 | #22d3ee |
| Accent-Amber | C0 M20 Y95 K0 | #fbbf24 |
| QR-White | C0 M0 Y0 K0 | #ffffff |

**Headline gradient** on word **Multiplayer** only (linear, left→right):

1. 0% — Accent-Blue  
2. 40% — Accent-BlueStrong  
3. 70% — Accent-Purple  
4. 100% — Accent-Cyan  

---

## Artboard 1 — Front (`Card-Front`)

### Layer stack (top → bottom)

```
TEXT
  subhead
  headline
HERO-ART
BG
```

### Copy

- **Headline:** Barry Becker's / **Multiplayer** / Games  
- **Subhead:** Play in your browser · No install *(line 1)* / Real-time with friends *(line 2)*  

### Element positions (inches)

| Element | X | Y | W | H |
|---------|---|---|---|---|
| BG fill | 0 | 0 | 3.6 | 2.1 |
| Hero art | 0 | 0 | 2.34 | 2.1 |
| Headline block | 2.42 | 0.55 | 1.08 | 0.85 |
| Subhead | 2.42 | 1.42 / 1.52 | 1.08 | 0.35 |

### Typography

| Element | Font | Weight | Size | Leading | Color |
|---------|------|--------|------|---------|-------|
| Headline | Helvetica Neue / Inter | Bold | 11 pt | 12.5 pt | Text-Primary; gradient on Multiplayer |
| Subhead | Helvetica Neue / Inter | Regular | 6.5 pt | 8 pt | Text-Secondary |

### Linked asset

`assets/hero-front-crop.png` — 819 × 735 px

---

## Artboard 2 — Back (`Card-Back`)

### Layer stack

```
TEXT
  footer-url
  qr-label
  game-list-R
  game-list-L
  header
QR-CODE
ICONS
BG-PANEL-QR
BG
```

### Copy

- **Header:** 10 free games · barrybecker4.org  
- **QR label:** Scan to play · Free in browser  
- **URL:** barrybecker4.org/programming-projects/multiplayer-games.html  
- **Footer:** Made by Barry Becker · Open source (AGPL)  

### Game list (two columns)

**Left**

1. Galactic Conflict — Real-time space strategy  
2. World Conflict — Turn-based Risk-like conquest  
3. Galactopoly — Galaxy-themed property tycoon  
4. Into the Singularity — Grand strategy · AI & the future  
5. Quantum Tic-tac-toe — Mind-bending superposition marks  

**Right**

6. Fermi Showdown — Estimation battles  
7. Word Shake — Multiplayer word search  
8. Capablanca Shogi Chess — Shogi drops on 10×8 board  
9. Tank Battle — Neon arena · up to 6 players  
10. Depths & Dragons — AI game master · RPG*  

*Footnote 4.5 pt: Depths & Dragons requires account*

### Element positions (inches)

| Element | X | Y | W | H |
|---------|---|---|---|---|
| Header | 0.175 | 0.175 | 3.25 | 0.18 |
| Game list left | 0.175 | 0.38 | 1.45 | 1.15 |
| Game list right | 1.75 | 0.38 | 1.45 | 1.15 |
| QR panel | 2.55 | 1.55 | 0.95 | 0.95 |
| QR code | 2.6 | 1.6 | 0.85 | 0.85 |
| QR label | 0.175 | 1.72 | 2.2 | 0.12 |
| URL | 0.175 | 1.88 | 3.25 | 0.10 |

### Typography — game list

| Element | Weight | Size | Leading | Color |
|---------|--------|------|---------|-------|
| Game name | Semibold | 6 pt | 7.5 pt | Text-Primary |
| Game hook | Regular | 5 pt | 6.5 pt | Text-Tertiary |

Icons: 0.12" × 0.12" vector glyphs, accent colors, 0.08" gap before name.

### QR code

- URL: https://barrybecker4.org/programming-projects/multiplayer-games.html  
- Error correction: Level M  
- Asset: `assets/qr-code.png` (297 × 297 px)  
- Solid BG-Panel behind code — no gradient  

---

## Export

### Illustrator → PDF/X-4

- Preset: PDF/X-4:2010  
- Color: Document CMYK  
- Bleed: 0.05 in, trim marks if requested  
- Fonts: outline or embed subset  
- Images: ≥ 350 ppi  

### Photoshop → PDF

- CMYK, 350 ppi  
- Extend BG 17.5 px past trim guides for bleed  
- Keep layered `.psd` master; flatten only for final handoff  

---

## Starter files in this repo

Pre-built outputs from `build_card.py`:

- `output/card-front.svg` — open in Illustrator  
- `output/card-back.svg` — open in Illustrator  
- `output/card-front.pdf` / `card-back.pdf` — print-ready CMYK  
- `output/previews/card-front-preview.png` — Photoshop reference  

## Print

- **Stock:** Matte or soft-touch matte  
- **Trim:** 3.5" × 2" landscape  
- Proof QR scan on physical sample before bulk order  
