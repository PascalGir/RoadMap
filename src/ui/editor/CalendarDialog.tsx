import { useState } from 'react';
import { createWorkCalendar, holidaysFor, type CalendarConfig } from '../../domain/calendar';
import { formatFr, parseFr, parts, todayISO } from '../../domain/dates';
import { nonWorkingWarning } from '../../domain/edit';
import type { Project } from '../../domain/model';
import { cmd, type Command } from '../../state/commands';

export interface CalendarDialogProps { project: Project; run(c: Command): string | null; onClose(): void }

const DAYS: { v: number; l: string }[] = [
  { v: 1, l: 'Lundi' }, { v: 2, l: 'Mardi' }, { v: 3, l: 'Mercredi' }, { v: 4, l: 'Jeudi' },
  { v: 5, l: 'Vendredi' }, { v: 6, l: 'Samedi' }, { v: 0, l: 'Dimanche' },
];

export function CalendarDialog({ project, run, onClose }: CalendarDialogProps) {
  const [cfg, setCfg] = useState<CalendarConfig>(structuredClone(project.calendar));
  const [year, setYear] = useState(parts(project.startDate ?? todayISO()).y);
  const [newDate, setNewDate] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  const toggleDay = (d: number) =>
    setCfg(c => ({ ...c, weekendDays: (c.weekendDays.includes(d) ? c.weekendDays.filter(x => x !== d) : [...c.weekendDays, d]).sort((a, b) => a - b) }));

  const addDay = () => {
    const d = parseFr(newDate);
    if (!d) return setError('Date invalide (format jj.mm.aaaa).');
    if (cfg.extraNonWorkingDays.some(x => x.date === d)) return setError('Ce jour est déjà dans la liste.');
    setError(null);
    setCfg(c => ({
      ...c,
      extraNonWorkingDays: [...c.extraNonWorkingDays, { date: d, ...(newLabel.trim() ? { label: newLabel.trim() } : {}) }].sort((a, b) => (a.date < b.date ? -1 : 1)),
    }));
    setNewDate('');
    setNewLabel('');
  };

  const apply = () => {
    if (cfg.weekendDays.length >= 7) return setError('Au moins un jour de la semaine doit être ouvré.');
    const err = run(cmd.updateCalendar(cfg));
    if (err) return setError(err);
    const cal = createWorkCalendar(cfg);
    const touched = project.items.filter(i => nonWorkingWarning(i, cal)).length;
    setResult(touched
      ? `Calendrier appliqué. ${touched} élément${touched > 1 ? 's tombent' : ' tombe'} désormais sur un jour non ouvré.`
      : 'Calendrier appliqué. Les dates n’ont pas bougé ; les durées sont recalculées.');
  };

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div className="modal wide" role="dialog" aria-modal="true" aria-label="Calendrier du projet" onClick={e => e.stopPropagation()}>
        <h2>Calendrier du projet</h2>
        <p className="hint">Les durées se comptent en jours ouvrés. Changer le calendrier ne déplace aucune date.</p>
        <label className="field">Jours fériés
          <select value={cfg.holidaySet} onChange={e => setCfg(c => ({ ...c, holidaySet: e.target.value as CalendarConfig['holidaySet'] }))}>
            <option value="vd">Vaud</option>
            <option value="none">Aucun (week-ends seulement)</option>
          </select>
        </label>
        <fieldset className="days">
          <legend>Jours non travaillés chaque semaine</legend>
          {DAYS.map(d => (
            <label key={d.v} className="check">
              <input type="checkbox" checked={cfg.weekendDays.includes(d.v)} onChange={() => toggleDay(d.v)} /> {d.l}
            </label>
          ))}
        </fieldset>
        <div className="panel-section">
          <h4>Jours non ouvrés supplémentaires</h4>
          <ul className="plain">
            {cfg.extraNonWorkingDays.map(x => (
              <li key={x.date}>
                {formatFr(x.date)}{x.label ? ` — ${x.label}` : ''}{' '}
                <button className="link" aria-label={`Retirer le ${formatFr(x.date)}`}
                  onClick={() => setCfg(c => ({ ...c, extraNonWorkingDays: c.extraNonWorkingDays.filter(y => y.date !== x.date) }))}>✕</button>
              </li>
            ))}
          </ul>
          <form className="row" onSubmit={e => { e.preventDefault(); addDay(); }}>
            <input aria-label="Date du jour non ouvré" placeholder="jj.mm.aaaa" value={newDate} onChange={e => setNewDate(e.target.value)} />
            <input aria-label="Libellé du jour non ouvré" placeholder="ex. Gel des MEP" value={newLabel} onChange={e => setNewLabel(e.target.value)} />
            <button type="submit">Ajouter le jour</button>
          </form>
        </div>
        {cfg.holidaySet !== 'none' && (
          <div className="panel-section">
            <h4>
              Fériés {' '}
              <button className="link" aria-label="Année précédente" onClick={() => setYear(y => y - 1)}>‹</button>
              {year}
              <button className="link" aria-label="Année suivante" onClick={() => setYear(y => y + 1)}>›</button>
            </h4>
            <ul className="plain small">
              {holidaysFor(year, cfg.holidaySet).map(h => <li key={h.date}>{formatFr(h.date)} — {h.label}</li>)}
            </ul>
            <p className="hint">Liste du canton de Vaud, à vérifier auprès de la source officielle.</p>
          </div>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        {result && <p className="notice" role="status">{result}</p>}
        <div className="modal-actions">
          <button onClick={onClose}>Fermer</button>
          <button className="primary" onClick={apply}>Appliquer</button>
        </div>
      </div>
    </div>
  );
}
