import type { ID, MilestoneShape } from '../domain/model';

export type Handle = 'move-x' | 'move-y' | 'resize-start' | 'resize-end';

export type Shape =
  | { kind: 'lane'; id: string; y: number; h: number; label: string; groupId: ID | null; depth: number; isGroup: boolean }
  | { kind: 'bar'; id: ID; x: number; y: number; w: number; h: number; label: string; color: string; estimated: boolean; summary: boolean; warning: string | null; handles: Handle[] }
  | { kind: 'milestone'; id: ID; x: number; y: number; size: number; label: string; color: string; shape: MilestoneShape; estimated: boolean; rangeX?: [number, number]; warning: string | null; handles: Handle[]; icon?: string }
  | { kind: 'gridLine'; x: number; major: boolean }
  | { kind: 'nonWorking'; x: number; w: number; label: string | null }
  | { kind: 'todayLine'; x: number }
  | { kind: 'dependencyArrow'; id: ID; points: [number, number][]; violated: boolean }
  | { kind: 'header'; x: number; y: number; w: number; label: string; level: 0 | 1 };

export interface Scene {
  width: number;
  height: number;
  headerHeight: number;
  shapes: Shape[];
}
