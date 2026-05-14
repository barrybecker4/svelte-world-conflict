// Core type definitions

export type Industry =
    | 'ai_ml'
    | 'robotics'
    | 'biotech'
    | 'energy'
    | 'finance'
    | 'semiconductors'
    | 'consumer_tech'
    | 'defense';

export type Location =
    | 'san_francisco'
    | 'austin'
    | 'new_york'
    | 'shenzhen'
    | 'london'
    | 'singapore'
    | 'berlin'
    | 'dubai'
    | 'tel_aviv'
    | 'bengaluru'
    | 'stockholm'
    | 'tokyo'
    | 'beijing'
    | 'seoul'
    | 'toronto'
    | 'paris'
    | 'zurich'
    | 'sao_paulo';

export type StartingTier = 'small' | 'medium' | 'large';

export type EndCondition =
    | { type: 'singularity' }
    | { type: 'lastPlayerStanding' }
    | { type: 'timeLimit'; years: number }
    | { type: 'endYear'; year: number }
    | { type: 'any' };

export type MonetaryStandard = 'fiat' | 'transitional' | 'bitcoin';

/** Set when the Bitcoin transition clock starts; drives conversion penalty and copy. */
export type BtcTransitionPath = 'crisis' | 'gradual';

/** Non-emergency path outcome once the transition clock starts: full schedule to BTC numeraire, or permanent dual tender. */
export type BtcGradualRegime = 'scheduled_full' | 'hybrid_permanent';

export type PlayerId = string;

/** Strategic investment/R&D skew for AI companies (independent of difficulty). */
export type AiStance = 'maximalist' | 'diversified' | 'rd_racer';

export type AiDifficulty = 'easy' | 'medium' | 'hard';

export type AiCompanyPreset = 'meta' | 'google' | 'amazon' | 'strategy' | 'nvidia' | 'tesla';
