import type { Project } from '../../domain/model';
import type { Command } from '../../state/commands';

export interface CalendarDialogProps { project: Project; run(c: Command): string | null; onClose(): void }

/** Implémenté à la Task 13. */
export function CalendarDialog(_props: CalendarDialogProps) {
  return null;
}
