import type { ViewName } from '../../view/viewLayout';

export const VIEW_LABELS: Record<ViewName, string> = { gantt: 'Gantt', timeline: 'Chronologie', executive: 'Exécutive' };

export function ViewTabs({ view, onChange }: { view: ViewName; onChange(v: ViewName): void }) {
  return (
    <div className="view-tabs" role="tablist" aria-label="Vues">
      {(Object.keys(VIEW_LABELS) as ViewName[]).map(v => (
        <button key={v} role="tab" aria-selected={v === view} className={v === view ? 'active' : ''} onClick={() => onChange(v)}>
          {VIEW_LABELS[v]}
        </button>
      ))}
    </div>
  );
}
