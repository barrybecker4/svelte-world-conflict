import type { BlackSwanEvent } from '../../types';
import { FINANCIAL_EVENTS } from './financial';
import { GEOPOLITICAL_EVENTS } from './geopoliticalEvents';
import { SOCIAL_EVENTS } from './socialEvents';
import { BITCOIN_EVENTS } from './bitcoinEvents';
import { NUCLEAR_EVENTS } from './nuclearEvents';
import { TECHNOLOGY_DISASTER_EVENTS } from './technologyDisasterEvents';
import { AI_SINGULARITY_CRISIS_EVENTS } from './aiSingularityCrisisEvents';
import { CATASTROPHIC_EVENTS } from './catastrophicEvents';
import { EXTRAORDINARY_EVENTS } from './extraordinaryEvents';
import { EMERGING_RISKS_EVENTS } from './emergingRisksEvents';
import { DYSTOPIA_CASCADE_EVENTS } from './dystopiaCascadeEvents';
import { POLICY_NARRATIVE_EVENTS } from './policyNarrativeEvents';

export const BLACK_SWAN_EVENTS: BlackSwanEvent[] = [
    ...FINANCIAL_EVENTS,
    ...GEOPOLITICAL_EVENTS,
    ...SOCIAL_EVENTS,
    ...BITCOIN_EVENTS,
    ...NUCLEAR_EVENTS,
    ...TECHNOLOGY_DISASTER_EVENTS,
    ...AI_SINGULARITY_CRISIS_EVENTS,
    ...CATASTROPHIC_EVENTS,
    ...EXTRAORDINARY_EVENTS,
    ...POLICY_NARRATIVE_EVENTS,
    ...EMERGING_RISKS_EVENTS,
    ...DYSTOPIA_CASCADE_EVENTS
];
