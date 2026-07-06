# SRD source text

Place the 5e System Reference Document (SRD) markdown export here for `npm run ingest:srd`.

## Files

| File         | Committed           | Purpose                                                      |
| ------------ | ------------------- | ------------------------------------------------------------ |
| `sample.md`  | Yes                 | Minimal dev stub (4 topics); updates committed `chunks.json` |
| `srd-5.2.md` | **No** (gitignored) | Full SRD 5.2 markdown for production ingest                  |
| `srd.md`     | **No** (gitignored) | Alternate full-export filename                               |

## Obtaining `srd-5.2.md`

1. Export or copy markdown from the official SRD: [dndbeyond.com/srd](https://www.dndbeyond.com/srd) or [dnd.wizards.com/resources/systems-reference-document](https://dnd.wizards.com/resources/systems-reference-document).
2. Save as `srd-5.2.md` in this directory. Preserve `#` / `##` heading structure.
3. Alternative: convert the CC PDF (`SRD_CC_v5.2.pdf`) with `pandoc`; fix broken tables in spell/monster sections manually.

**Version:** record the SRD version you ingested (e.g. `SRD 5.2` or `5.2.1` when errata ships).

## Ingest pipeline

```bash
# Full SRD (requires srd-5.2.md locally)
npm run ingest:srd -w depths-and-dragons
CLOUDFLARE_API_TOKEN=... npm run embed:srd -w depths-and-dragons
npm run upload:srd -w depths-and-dragons

# Dev stub only (sample.md → committed chunks.json)
npm run ingest:srd -w depths-and-dragons -- --dev
```

Full ingest writes gitignored `chunks.full.json` and `scripts/srd-vectorize.ndjson`. The committed `chunks.json` stub is unchanged.

Licensed under CC-BY 4.0. See `static/ATTRIBUTION.md`.
