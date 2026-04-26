import type { BlackSwanEvent } from '../../../../types';
import { AUSTERITY_EVENT } from './austerity';
import { DEPRESSION_EVENT } from './depression';
import { FINANCIAL_CRISIS_EVENT } from './financialCrisis';
import { FLASH_CRASH_CRYPTO_EVENT, FLASH_CRASH_STOCKS_EVENT } from './flashCrash';
import { GLOBAL_CBDC_LAUNCH_EVENT } from './globalCbdcLaunch';
import { SOVEREIGN_DEBT_CRISIS_EVENT } from './sovereignDebtCrisis';

export const FINANCIAL_BASE_EVENTS: BlackSwanEvent[] = [
    FLASH_CRASH_STOCKS_EVENT,
    FLASH_CRASH_CRYPTO_EVENT,
    FINANCIAL_CRISIS_EVENT,
    SOVEREIGN_DEBT_CRISIS_EVENT,
    GLOBAL_CBDC_LAUNCH_EVENT,
    AUSTERITY_EVENT,
    DEPRESSION_EVENT
];
