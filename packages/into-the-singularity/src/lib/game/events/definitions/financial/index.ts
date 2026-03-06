import type { BlackSwanEvent } from '../../../types';
import { FINANCIAL_BASE_EVENTS } from './baseEvents';
import { FINANCIAL_CASCADE_EVENTS } from './cascadeEvents';

export const FINANCIAL_EVENTS: BlackSwanEvent[] = [
    ...FINANCIAL_BASE_EVENTS,
    ...FINANCIAL_CASCADE_EVENTS
];
