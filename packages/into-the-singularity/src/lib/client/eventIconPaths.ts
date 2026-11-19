import type { GameEvent } from '#lib/game/types.js';
import { getStaticImagePath } from '#lib/game/utils/imagePaths.js';

const EVENT_ICONS_DIR = 'event-icons';
const EVENT_ICON_EXT = '.svg';

export type ToastType = 'patent' | 'world' | 'tech' | 'macro' | 'deal' | 'policy';

export function getToastIconPath(toastType: ToastType): string {
    return getStaticImagePath(EVENT_ICONS_DIR, toastType, EVENT_ICON_EXT);
}

const EVENT_TYPE_TO_ICON_KEY: Record<string, string> = {
    tech_unlock: 'tech',
    patent_discovered: 'patent',
    world_event: 'world',
    macro_change: 'macro',
    monetary_standard_change: 'macro',
    policy_resolved: 'policy',
    player_deal: 'deal',
    share_price_warning: 'share_price_warning',
    company_bankrupt: 'company_bankrupt',
    game_end: 'game_end',
    black_swan: 'black_swan',
    recurring_buy_year_summary: 'macro',
    recurring_buy_month_summary: 'macro',
    recurring_buys_cancelled_bitcoin_standard: 'macro'
};

export function getEventLogIconPath(event: GameEvent): string {
    const key = EVENT_TYPE_TO_ICON_KEY[event.type] ?? 'world';
    return getStaticImagePath(EVENT_ICONS_DIR, key, EVENT_ICON_EXT);
}
