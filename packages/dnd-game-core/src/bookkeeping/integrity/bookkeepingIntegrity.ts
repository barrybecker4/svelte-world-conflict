export type {
    BookkeepingIntegrityContext,
    BookkeepingValidationContext,
    BookkeepingValidationWarning,
    BuildBookkeepingIntegrityContextInput
} from './types';
export {
    buildBookkeepingIntegrityContext,
    validationContextFromIntegrity
} from './bookkeepingIntegrityContext';
export {
    softValidateBookkeepingDiff,
    validateBookkeepingDiff,
    type SoftValidateBookkeepingOpts
} from './softValidateBookkeepingDiff';
export {
    applyBookkeepingIntegrity,
    type ApplyBookkeepingIntegrityInput,
    type BookkeepingIntegrityResult
} from './applyBookkeepingIntegrity';
export { defeatRecordedInDiff } from './validateDefeats';
