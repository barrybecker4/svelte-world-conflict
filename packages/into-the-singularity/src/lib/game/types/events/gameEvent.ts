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
    | 'game_end';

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
