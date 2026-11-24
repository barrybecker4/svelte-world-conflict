import type { ScoreCounts } from '#lib/game/types.js';

export type ScoreBadgePart =
    | { kind: 'none'; title: string }
    | {
          kind: 'badges';
          black: number | null;
          white: number | null;
          blackTitle: string;
          whiteTitle: string;
      };

const BLACK_TITLE = 'Correct color and position';
const WHITE_TITLE = 'Correct color, wrong position';
const NONE_TITLE = 'No colors correct';

/** Which score tiles to show; zeros are omitted. */
export function scoreBadgeDisplay(counts: ScoreCounts): ScoreBadgePart {
    if (counts.black === 0 && counts.white === 0) {
        return { kind: 'none', title: NONE_TITLE };
    }
    return {
        kind: 'badges',
        black: counts.black > 0 ? counts.black : null,
        white: counts.white > 0 ? counts.white : null,
        blackTitle: BLACK_TITLE,
        whiteTitle: WHITE_TITLE
    };
}
