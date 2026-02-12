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
    | 'dubai';

export type StartingTier = 'seed' | 'seriesA' | 'established';

export type EndCondition =
    | { type: 'singularity' }
    | { type: 'lastPlayerStanding' }
    | { type: 'timeLimit'; years: number }
    | { type: 'endYear'; year: number }
    | { type: 'any' };

export type MonetaryStandard = 'fiat' | 'transitional' | 'bitcoin';

export type PlayerId = string;
