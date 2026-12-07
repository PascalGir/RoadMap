import { useEffect } from 'react';
import type { WorkCalendar } from '../../domain/calendar';
import type { ISODate } from '../../domain/dates';
import type { Project, ViewSettings } from '../../domain/model';
import { SceneSvg } from '../../view/render/SceneSvg';
import { getTheme } from '../../view/themes';
import { layoutFor, type ViewName } from '../../view/viewLayout';
import { VIEW_LABELS } from './ViewTabs';

const THEMES: { id: 'corporate' | 'modern'; label: string }[] = [{ id: 'corporate', label: 'Corporate' }, { id: 'modern', label: 'Moderne' }];

export interface CompareViewsProps {
  project: Project;
  settings: ViewSettings;
  cal: WorkCalendar;
  today: ISODate;
  current: { view: ViewName; theme: 'corporate' | 'modern' };
  onPick(view: ViewName, theme: 'corporate' | 'modern'): void;
  onClose(): void;
}

/** Les 3 vues × 2 thèmes côte à côte, sur les mêmes données (spec §4). */
export function CompareViews({ project, settings, cal, today, current, onPick, onClose }: CompareViewsProps) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div className="modal compare" role="dialog" aria-modal="true" aria-label="Comparer les vues" onClick={e => e.stopPropagation()}>
        <h2>Comparer les vues</h2>
        <p className="hint">Mêmes données, six présentations. Cliquez sur celle qui vous convient ; vous pourrez en changer à tout moment.</p>
        <div className="compare-grid">
          {(Object.keys(VIEW_LABELS) as ViewName[]).flatMap(v => THEMES.map(t => {
            const theme = getTheme(t.id);
            const l = layoutFor(v, { project, settings: { ...settings, theme: t.id }, cal, theme, today, width: 1600 });
            const label = `${VIEW_LABELS[v]} · ${t.label}`;
            const isCurrent = current.view === v && current.theme === t.id;
            return (
              <button key={label} className={`thumb ${isCurrent ? 'is-current' : ''}`} aria-label={label} onClick={() => onPick(v, t.id)}>
                <span className="thumb-img">
                  {l.empty ? <span className="muted">Aucun élément daté</span> : <SceneSvg scene={l.scene} theme={theme} selection={[]} interactive={false} />}
                </span>
                <span className="thumb-label">{label}{isCurrent ? ' (actuelle)' : ''}</span>
              </button>
            );
          }))}
        </div>
        <div className="modal-actions"><button onClick={onClose}>Fermer</button></div>
      </div>
    </div>
  );
}
