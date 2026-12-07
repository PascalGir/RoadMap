import type { SaveState } from '../../persistence/autosave';

const SCALE_LABEL: Record<string, string> = { day: 'Jour', week: 'Semaine', month: 'Mois', quarter: 'Trimestre', semester: 'Semestre', year: 'Année' };

export interface StatusBarProps {
  saveState: SaveState;
  saveError: string | null;
  activities: number;
  milestones: number;
  warnings: number;
  scale: string;
  zoom: number;
  onRetry(): void;
  onRescue(): void;
  onReload(): void;
}

export function StatusBar(p: StatusBarProps) {
  const save = (() => {
    switch (p.saveState) {
      case 'saved': return <span className="st-ok">Enregistré</span>;
      case 'dirty': return <span>Modifications non enregistrées</span>;
      case 'saving': return <span>Enregistrement…</span>;
      case 'error':
        return (
          <span className="st-err" role="alert" title={p.saveError ?? undefined}>
            Erreur d'enregistrement <button onClick={p.onRetry}>Réessayer</button> <button onClick={p.onRescue}>Exporter une copie de secours</button>
          </span>
        );
      case 'conflict':
        return (
          <span className="st-err" role="alert">
            Modifié dans un autre onglet <button onClick={p.onReload}>Recharger</button> <button onClick={p.onRescue}>Exporter une copie de secours</button>
          </span>
        );
    }
  })();
  return (
    <footer className="statusbar" aria-live="polite">
      <span data-testid="save-state">{save}</span>
      <span>{p.activities} activité{p.activities > 1 ? 's' : ''} · {p.milestones} jalon{p.milestones > 1 ? 's' : ''}</span>
      {p.warnings > 0 && <span className="st-warn">⚠ {p.warnings} avertissement{p.warnings > 1 ? 's' : ''}</span>}
      <span className="st-right">{SCALE_LABEL[p.scale] ?? p.scale} · zoom {Math.round(p.zoom * 100)} %</span>
    </footer>
  );
}
