/** Public product name and legal copy (not Lakeside / Blockade trademarks). */
export const GAME_TITLE = 'Barricade';
export const GAME_TAGLINE =
    'Move a pawn toward the opponent\'s home. Then drop a wall.';
export const GAME_HOME_TAGLINE = GAME_TAGLINE;
export const GAME_INSTRUCTIONS_SUBTITLE = 'Pawns, walls, and home bases';

/** Host-app static asset; must not use shared-ui Home default `/images/home-bg.png`. */
export const HOME_BACKGROUND_IMAGE = '/images/barricade-home-bg.png';
export const HOME_BACKGROUND_GRADIENT =
    'linear-gradient(135deg, rgba(15, 23, 42, 0.72), rgba(15, 23, 42, 0.42))';

/** Internal lobby/KV slug (WebSocket lobby channel id). */
export const GAME_IDENTIFIER = 'barricade';

export const INSPIRED_BY_NOTICE =
    'Barricade is an unofficial online fan game inspired by Philip Slater\'s Blockade board game (1975), published in the United States by Lakeside as Blockade and in several other markets as Cul-de-sac.';

export const TRADEMARK_NOTICE =
    'Blockade and Cul-de-sac refer to the classic board game. Lakeside Industries is defunct. Barricade is not affiliated with, sponsored by, or endorsed by any publisher or rights holder of that game.';

export const UNOFFICIAL_DISCLAIMER = `${INSPIRED_BY_NOTICE} ${TRADEMARK_NOTICE}`;

/** Shorter copy for home and name screens. */
export const HOME_FOOTER_NOTICE = TRADEMARK_NOTICE;
