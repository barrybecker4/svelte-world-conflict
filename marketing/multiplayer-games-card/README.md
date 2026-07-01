# Multiplayer Games Marketing Card

Print-ready marketing card assets for **Barry Becker's Multiplayer Games** (horizontal 3.5" × 2" trim, 3.6" × 2.1" bleed, 350 DPI, CMYK).

## Quick start

```bash
pip3 install -r requirements.txt
python3 build_card.py
python3 verify_print.py   # confirms dimensions + QR URL
```

Outputs land in `output/` and `output/previews/`.

## Files

| File | Purpose |
|------|---------|
| `assets/hero-constellation-source.png` | AI-generated constellation hero (source) |
| `assets/hero-constellation-1260x735.png` | Full-bleed hero at print size |
| `assets/hero-front-crop.png` | Left 65% crop for front layout |
| `assets/qr-code.png` | QR code at 350 DPI |
| `output/card-front.pdf` | Front — CMYK PDF |
| `output/card-back.pdf` | Back — CMYK PDF |
| `output/card-both-sides.pdf` | Both sides merged |
| `output/card-front.svg` | Illustrator-compatible front starter |
| `output/card-back.svg` | Illustrator-compatible back starter |
| `output/previews/*.png` | RGB screen previews |
| `ADOBE-LAYOUT-SPEC.md` | Full Illustrator / Photoshop spec |
| `colors.py` | CMYK swatch definitions |
| `build_card.py` | Regenerate all outputs |

## Print handoff

1. Send `card-front.pdf` and `card-back.pdf` (or `card-both-sides.pdf`) to your printer.
2. Specify **matte** or **soft-touch matte** stock.
3. Trim size: **3.5" × 2"** landscape; bleed **0.05"** per edge.
4. Proof the QR code on the physical sample before a large run.

## Adobe workflow

Open `output/card-front.svg` or `output/card-back.svg` in **Illustrator** (linked images resolve from `assets/`). See [ADOBE-LAYOUT-SPEC.md](./ADOBE-LAYOUT-SPEC.md) for guides, swatches, and layer names.

For **Photoshop**, create a 1260 × 735 px CMYK document at 350 ppi and place the preview PNGs or PDFs as reference.

## Regenerating the hero

Replace `assets/hero-constellation-source.png` and rerun `python3 build_card.py`.
