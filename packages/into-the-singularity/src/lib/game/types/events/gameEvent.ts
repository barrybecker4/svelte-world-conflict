export type GameEventType =
    | 'monetary_standard_change'
    | 'world_event'
    | 'macro_change'
    | 'tech_unlock'
    | 'patent_discovered'
    | 'black_swan'
    | 'policy_resolved'
    | 'share_price_warning'
    | 'company_bankrupt'
    | 'player_deal'
    | 'game_end'
    | 'recurring_buy_year_summary'
    | 'recurring_buy_month_summary'
    | 'recurring_buys_cancelled_bitcoin_standard'
    | 'dividend_paid'
    | 'ai_safety_incident';

export interface GameEvent {
    id: string;
    type: GameEventType;
    timestamp: Date;
    title: string;
    description: string;
    severity?: 1 | 2 | 3 | 4 | 5;
    companyId?: string;
    companyName?: string;
    isGood?: boolean;
    data?: Record<string, unknown>;
}

export type SerializedGameEvent = Omit<GameEvent, 'timestamp'> & { timestamp: string };
