import type { StructureTypeId } from '#lib/game/constants/structureTypes.js';
import type { WarfrontAction } from '#lib/game/actions/types.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import type { VisionGrid } from '#lib/game/simulation/map/vision.js';

export type ControllerMode =
    | { kind: 'normal' }
    | { kind: 'attackMove' }
    | { kind: 'placing'; structureType: StructureTypeId };

export interface ControllerHooks {
    getState: () => WarfrontState;
    getVision: () => VisionGrid | null;
    getLocalSlot: () => number | null;
    canCommand: () => boolean;
    submit: (action: WarfrontAction) => void;
    onSelectionChange: (ids: Set<string>) => void;
    /** Fired whenever controller mode changes (placement / attack-move / normal). */
    onModeChange?: (mode: ControllerMode) => void;
    onToggleTechTree?: () => void;
    onToggleControlsHelp?: () => void;
    /** Short player-facing feedback (e.g. why a placement failed, or that queued builds were replaced). */
    onNotice?: (message: string, kind: 'error' | 'info') => void;
    /** Sticky Queue / Chain toggles for touch HUD sync. */
    onTouchModifiersChange?: (queueOrders: boolean, chainPlace: boolean) => void;
}
