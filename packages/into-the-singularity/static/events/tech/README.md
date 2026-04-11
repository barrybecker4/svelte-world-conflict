# Tech milestone event images

Tech Unlock rows in the events log show **`static/events/tech/<milestone-id>.jpg`** on hover (resolved by `getTechMilestoneEventImagePath` in `src/lib/client/eventImages.ts`).

Each id must match a milestone in `src/lib/game/techTree/techTreeMilestonesData.ts` (definitions in `techTreeData/`). Current files are **per-milestone illustrative art** themed on each milestone’s name, category, and description (same editorial / cinematic tone as `static/events/`). Replace individual files when you want a different take; keep filenames stable.

Consistency check: `src/lib/game/techTree/__tests__/techMilestoneStaticImages.test.ts` asserts every milestone id has a matching `.jpg`.

Use images without text overlays; the events page already shows title and description.
