import type { Item, Project } from '../../domain/model';
import type { Command } from '../../state/commands';

export interface DependenciesSectionProps { project: Project; item: Item; run(c: Command): string | null }

/** Implémenté à la Task 13. */
export function DependenciesSection(_props: DependenciesSectionProps) {
  return null;
}
