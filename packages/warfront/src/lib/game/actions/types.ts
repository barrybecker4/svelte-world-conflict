import type { UnitTypeId } from '#lib/game/constants/unitTypes.js';
import type { StructureTypeId } from '#lib/game/constants/structureTypes.js';
import type { ResearchProjectId } from '#lib/game/constants/researchProjects.js';

export type CommandKind = 'move' | 'attackMove' | 'attack' | 'build' | 'assist';

export interface CommandOrder {
    kind: CommandKind;
    x: number;
    y: number;
    targetId?: string;
}

export type WarfrontAction =
    | { type: 'command'; slotIndex: number; unitIds: string[]; order: CommandOrder; queue: boolean }
    | { type: 'stop'; slotIndex: number; unitIds: string[] }
    | { type: 'demolish'; slotIndex: number; unitIds: string[]; structureIds: string[] }
    | {
          type: 'placeStructure';
          slotIndex: number;
          structureType: StructureTypeId;
          x: number;
          y: number;
          builderIds: string[];
          queue: boolean;
      }
    | { type: 'cancelStructure'; slotIndex: number; structureId: string }
    | { type: 'queueUnit'; slotIndex: number; structureId: string; unitType: UnitTypeId }
    | { type: 'clearQueue'; slotIndex: number; structureId: string }
    | { type: 'setAutoBuild'; slotIndex: number; structureId: string; unitType: UnitTypeId }
    | { type: 'setRally'; slotIndex: number; structureId: string; x: number; y: number }
    | { type: 'setResearchProject'; slotIndex: number; projectId: ResearchProjectId; active: boolean }
    | { type: 'setHoldFire'; slotIndex: number; structureIds: string[]; holdFire: boolean }
    | { type: 'setGameSpeed'; gameSpeed: number }
    | { type: 'tickFrame' }
    | { type: 'resign'; slotIndex: number }
    | { type: 'idleTimeout' };
