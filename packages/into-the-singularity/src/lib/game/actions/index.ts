export type {
    SingularityAction,
    SingularityPlayerAction,
    SingularityProposalAction,
    SingularitySimulationAction,
    SingularityWireAction,
    SingularityActionPresentation
} from './types';

export {
    reduceSingularity,
    toWireAction,
    makeMinimalGameRecord,
    type ReduceSingularityResult,
    type SingularityReducerServerContext,
    type AdvanceSimulationServerResult,
    type PlayerActionServerResult,
    type ProposalActionServerResult
} from './reduce';

export { stateForPersistence } from './stateForPersistence';
