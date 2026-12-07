/** Contrat d'analyse (spec §7.1) — identique pour le moteur local et un futur moteur IA. */
import type { ISODate } from '../domain/dates';
import type {
  Activity, DateValue, Dependency, Group, ID, Link, Milestone, Priority, SourceRef, Status,
} from '../domain/model';

/** sourceId provisoire, remplacé par applyAnalysis. */
export const PENDING_SOURCE = 'pending';

export interface Extracted<T> {
  value: T;
  confidence: 'high' | 'medium' | 'low';
  sourceRef: SourceRef;
  notes?: string[];
}

export type IssueKind =
  | 'missing_date' | 'imprecise_date' | 'inferred_year' | 'ambiguous'
  | 'contradiction' | 'unresolved_reference' | 'possible_duplicate';

export interface Issue {
  kind: IssueKind;
  message: string;
  sourceRef?: SourceRef;
  itemIndex?: number;
}

export interface AnalysisResult {
  projectName?: Extracted<string>;
  projectStart?: Extracted<DateValue>;
  projectEnd?: Extracted<DateValue>;
  groups: Extracted<Group>[];
  items: Extracted<Activity | Milestone>[];
  dependencies: Extracted<Dependency>[];
  issues: Issue[];
}

export interface AnalyzerContext { projectStart?: ISODate; projectEnd?: ISODate; today: ISODate }

export interface Analyzer {
  id: string;
  analyze(text: string, ctx: AnalyzerContext): Promise<AnalysisResult>;
}

export interface DraftRow {
  key: string;
  kind: 'activity' | 'milestone' | 'phase' | 'lot';
  name: string;
  start: DateValue | null;
  end: DateValue | null;
  date: DateValue | null;
  phaseKey: string | null;
  lotKey: string | null;
  owner?: string;
  status?: Status;
  priority?: Priority;
  links: Link[];
  major: boolean;
  notes: string[];
  durationHint?: number;
  issues: Issue[];
  sourceRef: SourceRef;
  confidence: 'high' | 'medium' | 'low';
  duplicateOf?: ID;
  mergeMode: 'add' | 'merge';
}

export interface DraftDependency { key: string; fromKey: string; toKey: string; type: 'FS'; sourceRef: SourceRef }

export interface AnalysisDraft {
  projectName: string;
  projectNameConfidence: 'high' | 'medium' | 'low' | null;
  projectStart: DateValue | null;
  projectEnd: DateValue | null;
  rows: DraftRow[];
  dependencies: DraftDependency[];
  issues: Issue[];
}
